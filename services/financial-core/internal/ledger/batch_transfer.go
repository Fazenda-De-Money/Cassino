package ledger

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/core-zero/financial-core/internal/db"
	"github.com/core-zero/financial-core/internal/domain"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"go.opentelemetry.io/otel/trace"
)

type preparedTransferItem struct {
	idx       int
	req       TransferRequest
	actor     Actor
	currency  string
	refID     string
	desc      string
	meta      map[string]any
	metaBytes []byte
	idemKey   string
	reqHash   string
	txID      uuid.UUID
	now       time.Time
	debit     entryBuild
	credit    entryBuild
	before    map[uuid.UUID]WalletDTO
	dto       TransactionDTO
}

type entryBuild struct {
	uid          uuid.UUID
	accountID    uuid.UUID
	walletID     uuid.UUID
	direction    string
	amount       int64
	currency     string
	balanceAfter int64
}

type storedIdemRow struct {
	reqHash string
	status  string
	body    []byte
}

func (s *Service) executeTransferBatch(ctx context.Context, reqs []TransferRequest) []BatchTransferOutcome {
	outcomes := make([]BatchTransferOutcome, len(reqs))
	candidates := make([]*preparedTransferItem, 0, len(reqs))
	firstIdxByKey := make(map[string]int, len(reqs))
	dupLinks := make(map[int]int)
	uniqueKeys := make([]string, 0, len(reqs))

	for i, raw := range reqs {
		item, err := prepareTransferItem(i, raw)
		if err != nil {
			outcomes[i] = BatchTransferOutcome{Err: err}
			continue
		}
		if firstIdx, seen := firstIdxByKey[item.idemKey]; seen {
			dupLinks[i] = firstIdx
			continue
		}
		firstIdxByKey[item.idemKey] = i
		uniqueKeys = append(uniqueKeys, item.idemKey)
		candidates = append(candidates, item)
	}

	if len(candidates) == 0 {
		resolveBatchDuplicates(outcomes, reqs, dupLinks, candidates)
		return outcomes
	}

	txOutcomes := make([]BatchTransferOutcome, len(reqs))
	batchCtx := WithDBActor(ctx, Actor{Type: "service", ID: "hot-batcher"})
	err := s.withRawTx(batchCtx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted}, isIdempotencyRace, func(ctx context.Context, tx pgx.Tx, q *db.Queries) error {
		for i := range txOutcomes {
			txOutcomes[i] = BatchTransferOutcome{}
		}
		existingIdem, qErr := loadExistingIdempotencyKeys(ctx, tx, uniqueKeys)
		if qErr != nil {
			return qErr
		}

		active := make([]*preparedTransferItem, 0, len(candidates))
		walletIDSet := make([]uuid.UUID, 0, len(candidates)*2)
		for _, item := range candidates {
			if stored, exists := existingIdem[item.idemKey]; exists {
				txOutcomes[item.idx] = resolveStoredIdempotency(stored, item.reqHash)
				continue
			}
			active = append(active, item)
			walletIDSet = append(walletIDSet, item.req.FromWalletID, item.req.ToWalletID)
		}

		if len(active) > 0 {
			if runErr := s.applyAndPersistActiveBatch(ctx, tx, q, active, walletIDSet, txOutcomes); runErr != nil {
				return runErr
			}
		}
		if hook := s.getPreCommitHook(); hook != nil {
			if hErr := hook(ctx, "transfer_batch"); hErr != nil {
				return hErr
			}
		}
		return nil
	})
	if err != nil {
		for _, item := range candidates {
			outcomes[item.idx] = BatchTransferOutcome{Err: err}
		}
		resolveBatchDuplicates(outcomes, reqs, dupLinks, candidates)
		s.tel.ObserveHotBatchTx(ctx, "error", int64(len(reqs)))
		return outcomes
	}

	for _, item := range candidates {
		outcomes[item.idx] = txOutcomes[item.idx]
	}
	resolveBatchDuplicates(outcomes, reqs, dupLinks, candidates)

	var okCount, errCount int64
	for _, out := range outcomes {
		if out.Err == nil {
			okCount++
		} else {
			errCount++
		}
	}
	s.tel.ObserveHotBatchTx(ctx, "ok", okCount)
	s.tel.ObserveHotBatchTx(ctx, "error", errCount)
	return outcomes
}

func prepareTransferItem(idx int, req TransferRequest) (*preparedTransferItem, error) {
	if req.FromWalletID == uuid.Nil || req.ToWalletID == uuid.Nil || strings.TrimSpace(req.ReferenceID) == "" {
		return nil, fmt.Errorf("%w: from_wallet_id, to_wallet_id and reference_id are required", domain.ErrInvalidInput)
	}
	if req.FromWalletID == req.ToWalletID {
		return nil, domain.ErrSameWallet
	}
	if req.Amount <= 0 {
		return nil, domain.ErrInvalidAmount
	}
	key, err := validateIdempotencyKey(req.IdempotencyKey)
	if err != nil {
		return nil, err
	}
	currency := normalizeCurrency(req.Currency)
	meta := normalizeMetadata(req.Metadata)
	refID := strings.TrimSpace(req.ReferenceID)
	desc := strings.TrimSpace(req.Description)
	canonical := struct {
		FromWalletID uuid.UUID      `json:"from_wallet_id"`
		ToWalletID   uuid.UUID      `json:"to_wallet_id"`
		Amount       int64          `json:"amount"`
		Currency     string         `json:"currency"`
		ReferenceID  string         `json:"reference_id"`
		Description  string         `json:"description"`
		Metadata     map[string]any `json:"metadata"`
	}{req.FromWalletID, req.ToWalletID, req.Amount, currency, refID, desc, meta}

	reqHash, err := domain.CanonicalRequestHash(canonical)
	if err != nil {
		return nil, err
	}
	metaBytes, err := marshalJSONStrict(meta)
	if err != nil {
		return nil, err
	}
	return &preparedTransferItem{
		idx:       idx,
		req:       req,
		actor:     normalizeActor(req.Actor),
		currency:  currency,
		refID:     refID,
		desc:      desc,
		meta:      meta,
		metaBytes: metaBytes,
		idemKey:   key,
		reqHash:   reqHash,
	}, nil
}

func loadExistingIdempotencyKeys(ctx context.Context, tx pgx.Tx, keys []string) (map[string]storedIdemRow, error) {
	rows, err := tx.Query(ctx, `
		SELECT key, request_hash, status, response_body
		FROM idempotency_keys
		WHERE operation = 'transfer' AND key = ANY($1::text[])
		ORDER BY key ASC
		FOR UPDATE
	`, keys)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	res := make(map[string]storedIdemRow, len(keys))
	for rows.Next() {
		var k string
		var r storedIdemRow
		if scanErr := rows.Scan(&k, &r.reqHash, &r.status, &r.body); scanErr != nil {
			return nil, scanErr
		}
		res[k] = r
	}
	return res, rows.Err()
}

func resolveStoredIdempotency(stored storedIdemRow, reqHash string) BatchTransferOutcome {
	if stored.reqHash != reqHash {
		return BatchTransferOutcome{Err: domain.ErrIdempotencyConflict}
	}
	if stored.status != "COMPLETED" {
		return BatchTransferOutcome{Err: domain.ErrIdempotencyInProgress}
	}
	var cached TransactionDTO
	if err := json.Unmarshal(stored.body, &cached); err != nil {
		return BatchTransferOutcome{Err: fmt.Errorf("unmarshal idempotent response: %w", err)}
	}
	return BatchTransferOutcome{Result: IdempotentResult[TransactionDTO]{Value: cached, Replayed: true}}
}

func (s *Service) applyAndPersistActiveBatch(
	ctx context.Context,
	tx pgx.Tx,
	q *db.Queries,
	active []*preparedTransferItem,
	walletIDSet []uuid.UUID,
	txOutcomes []BatchTransferOutcome,
) error {
	uniqueWallets := sortedUniqueUUIDs(walletIDSet)
	rows, err := q.LockWalletsByIDs(ctx, uniqueWallets)
	if err != nil {
		return err
	}
	wallets := make(map[uuid.UUID]db.LockWalletsByIDsRow, len(rows))
	for _, r := range rows {
		wallets[r.ID] = r
	}

	touchCounts := make(map[uuid.UUID]int64, len(wallets))
	succeeded := make([]*preparedTransferItem, 0, len(active))
	for _, item := range active {
		if applyErr := applyTransferInMemory(item, wallets, touchCounts); applyErr != nil {
			txOutcomes[item.idx] = BatchTransferOutcome{Err: applyErr}
			continue
		}
		succeeded = append(succeeded, item)
	}
	if len(succeeded) == 0 {
		return nil
	}

	return flushSucceededBatch(ctx, tx, uniqueWallets, wallets, touchCounts, succeeded, txOutcomes)
}

func applyTransferInMemory(item *preparedTransferItem, wallets map[uuid.UUID]db.LockWalletsByIDsRow, touchCounts map[uuid.UUID]int64) error {
	src, ok := wallets[item.req.FromWalletID]
	if !ok {
		return domain.ErrWalletNotFound
	}
	dst, ok := wallets[item.req.ToWalletID]
	if !ok {
		return domain.ErrWalletNotFound
	}
	if err := validateActiveWallet(src, item.currency); err != nil {
		return err
	}
	if err := validateActiveWallet(dst, item.currency); err != nil {
		return err
	}
	if src.OwnerID == SystemMintOwnerID || dst.OwnerID == SystemMintOwnerID {
		return domain.ErrSystemAccountForbidden
	}
	if item.actor.Type == "payout_service" {
		if src.OwnerID != SystemHouseOwnerID || dst.OwnerType != string(domain.OwnerPlayer) {
			return domain.ErrUnauthorizedOwnership
		}
	} else {
		if src.OwnerType == string(domain.OwnerSystem) && item.actor.Type != "admin" {
			return domain.ErrSystemAccountForbidden
		}
		if err := authorizeOwner(item.actor, src.OwnerID); err != nil {
			return err
		}
	}

	entries := []domain.EntrySpec{
		{AccountID: src.AccountID, AccountType: domain.AccountType(src.AccountType), WalletID: src.ID, Direction: domain.DirectionDebit, Amount: item.req.Amount, Currency: src.Currency},
		{AccountID: dst.AccountID, AccountType: domain.AccountType(dst.AccountType), WalletID: dst.ID, Direction: domain.DirectionCredit, Amount: item.req.Amount, Currency: dst.Currency},
	}
	if err := domain.ValidateBalancedEntries(entries); err != nil {
		return err
	}

	srcDelta, err := domain.SignedDelta(entries[0].AccountType, domain.DirectionDebit, item.req.Amount)
	if err != nil {
		return err
	}
	srcAvail, err := domain.SafeAdd(src.AvailableBalance, srcDelta)
	if err != nil {
		return err
	}
	if (src.OwnerType == string(domain.OwnerPlayer) || !src.AllowNegative) && srcAvail < 0 {
		return domain.ErrInsufficientFunds
	}
	srcPosted, err := domain.SafeAdd(srcAvail, src.ReservedBalance)
	if err != nil {
		return err
	}

	dstDelta, err := domain.SignedDelta(entries[1].AccountType, domain.DirectionCredit, item.req.Amount)
	if err != nil {
		return err
	}
	dstAvail, err := domain.SafeAdd(dst.AvailableBalance, dstDelta)
	if err != nil {
		return err
	}
	if (dst.OwnerType == string(domain.OwnerPlayer) || !dst.AllowNegative) && dstAvail < 0 {
		return domain.ErrInsufficientFunds
	}
	dstPosted, err := domain.SafeAdd(dstAvail, dst.ReservedBalance)
	if err != nil {
		return err
	}

	item.before = map[uuid.UUID]WalletDTO{
		src.ID: walletLockToDTO(src),
		dst.ID: walletLockToDTO(dst),
	}

	src.AvailableBalance, src.PostedBalance = srcAvail, srcPosted
	dst.AvailableBalance, dst.PostedBalance = dstAvail, dstPosted
	wallets[src.ID] = src
	wallets[dst.ID] = dst
	touchCounts[src.ID]++
	touchCounts[dst.ID]++

	item.txID = uuid.New()
	item.now = time.Now().UTC()
	item.debit = entryBuild{uid: uuid.New(), accountID: src.AccountID, walletID: src.ID, direction: string(domain.DirectionDebit), amount: item.req.Amount, currency: src.Currency, balanceAfter: srcPosted}
	item.credit = entryBuild{uid: uuid.New(), accountID: dst.AccountID, walletID: dst.ID, direction: string(domain.DirectionCredit), amount: item.req.Amount, currency: dst.Currency, balanceAfter: dstPosted}
	return nil
}

func flushSucceededBatch(
	ctx context.Context,
	tx pgx.Tx,
	orderedWallets []uuid.UUID,
	wallets map[uuid.UUID]db.LockWalletsByIDsRow,
	touchCounts map[uuid.UUID]int64,
	succeeded []*preparedTransferItem,
	txOutcomes []BatchTransferOutcome,
) error {
	batch1 := &pgx.Batch{}
	dirtyCount := 0
	for _, wid := range orderedWallets {
		cnt := touchCounts[wid]
		if cnt == 0 {
			continue
		}
		w := wallets[wid]
		batch1.Queue(`UPDATE wallets SET available_balance = $2, reserved_balance = $3, version = version + $4, updated_at = now() WHERE id = $1`, w.ID, w.AvailableBalance, w.ReservedBalance, cnt)
		dirtyCount++
	}
	for _, item := range succeeded {
		batch1.Queue(`INSERT INTO ledger_transactions (id, transaction_type, reference_id, idempotency_key, reversed_transaction_id, description, metadata, created_at) VALUES ($1, 'TRANSFER', $2, $3, NULL, $4, $5, $6)`,
			item.txID, item.refID, item.idemKey, item.desc, item.metaBytes, item.now)
		for _, eb := range []entryBuild{item.debit, item.credit} {
			batch1.Queue(`INSERT INTO ledger_entries (entry_uid, transaction_id, account_id, wallet_id, direction, amount, currency, balance_after, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
				eb.uid, item.txID, eb.accountID, eb.walletID, eb.direction, eb.amount, eb.currency, eb.balanceAfter, item.now)
		}
	}

	br1 := tx.SendBatch(ctx, batch1)
	for i := 0; i < dirtyCount; i++ {
		if _, err := br1.Exec(); err != nil {
			_ = br1.Close()
			return err
		}
	}
	for _, item := range succeeded {
		if _, err := br1.Exec(); err != nil {
			_ = br1.Close()
			return err
		}
		var dID, cID int64
		if err := br1.QueryRow().Scan(&dID); err != nil {
			_ = br1.Close()
			return err
		}
		if err := br1.QueryRow().Scan(&cID); err != nil {
			_ = br1.Close()
			return err
		}
		item.dto = TransactionDTO{
			ID: item.txID, TransactionType: "TRANSFER", ReferenceID: item.refID, IdempotencyKey: item.idemKey,
			Description: item.desc, Metadata: item.metaBytes, CreatedAt: item.now,
			Entries: []EntryDTO{
				{ID: dID, EntryUID: item.debit.uid, TransactionID: item.txID, AccountID: item.debit.accountID, WalletID: item.debit.walletID, Direction: item.debit.direction, Amount: item.debit.amount, Currency: item.debit.currency, BalanceAfter: item.debit.balanceAfter, CreatedAt: item.now},
				{ID: cID, EntryUID: item.credit.uid, TransactionID: item.txID, AccountID: item.credit.accountID, WalletID: item.credit.walletID, Direction: item.credit.direction, Amount: item.credit.amount, Currency: item.credit.currency, BalanceAfter: item.credit.balanceAfter, CreatedAt: item.now},
			},
		}
	}
	if err := br1.Close(); err != nil {
		return err
	}

	traceID := ""
	if sc := trace.SpanFromContext(ctx).SpanContext(); sc.IsValid() {
		traceID = sc.TraceID().String()
	}

	batch2 := &pgx.Batch{}
	for _, item := range succeeded {
		dtoBytes, err := json.Marshal(item.dto)
		if err != nil {
			return fmt.Errorf("marshal batch transfer dto: %w", err)
		}
		beforeBytes, err := marshalJSONStrict(item.before)
		if err != nil {
			return err
		}
		batch2.Queue(`INSERT INTO outbox_events (event_uid, aggregate_type, aggregate_id, event_type, payload, headers) VALUES ($1, 'ledger_transaction', $2, 'ledger.transaction.posted', $3, '{}'::jsonb)`,
			uuid.New(), item.txID, dtoBytes)
		batch2.Queue(`INSERT INTO audit_events (event_uid, actor_type, actor_id, action, entity_type, entity_id, idempotency_key, trace_id, before_state, after_state, metadata) VALUES ($1, $2, $3, 'ledger.transaction.transfer', 'ledger_transaction', $4, $5, $6, $7, $8, $9)`,
			uuid.New(), item.actor.Type, item.actor.ID, item.txID.String(), item.idemKey, traceID, beforeBytes, dtoBytes, item.metaBytes)
		batch2.Queue(`INSERT INTO idempotency_keys (operation, key, request_hash, status, response_status, response_body, resource_id) VALUES ('transfer', $1, $2, 'COMPLETED', 201, $3, $4)`,
			item.idemKey, item.reqHash, dtoBytes, item.txID)
		txOutcomes[item.idx] = BatchTransferOutcome{Result: IdempotentResult[TransactionDTO]{Value: item.dto}}
	}

	br2 := tx.SendBatch(ctx, batch2)
	for i := 0; i < len(succeeded)*3; i++ {
		if _, err := br2.Exec(); err != nil {
			_ = br2.Close()
			return err
		}
	}
	return br2.Close()
}

func resolveBatchDuplicates(outcomes []BatchTransferOutcome, reqs []TransferRequest, dupLinks map[int]int, candidates []*preparedTransferItem) {
	if len(dupLinks) == 0 {
		return
	}
	hashByIdx := make(map[int]string, len(candidates))
	for _, c := range candidates {
		hashByIdx[c.idx] = c.reqHash
	}
	for dupIdx, firstIdx := range dupLinks {
		dupItem, err := prepareTransferItem(dupIdx, reqs[dupIdx])
		if err != nil {
			outcomes[dupIdx] = BatchTransferOutcome{Err: err}
			continue
		}
		if dupItem.reqHash != hashByIdx[firstIdx] {
			outcomes[dupIdx] = BatchTransferOutcome{Err: domain.ErrIdempotencyConflict}
			continue
		}
		first := outcomes[firstIdx]
		if first.Err != nil {
			outcomes[dupIdx] = BatchTransferOutcome{Err: first.Err}
			continue
		}
		outcomes[dupIdx] = BatchTransferOutcome{Result: IdempotentResult[TransactionDTO]{Value: first.Result.Value, Replayed: true}}
	}
}

func isIdempotencyRace(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505" && pgErr.ConstraintName == "idempotency_keys_pkey"
}
