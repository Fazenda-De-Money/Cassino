package ledger

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/core-zero/financial-core/internal/cache"
	"github.com/core-zero/financial-core/internal/db"
	"github.com/core-zero/financial-core/internal/domain"
	"github.com/core-zero/financial-core/internal/telemetry"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"go.opentelemetry.io/otel/trace"
)

type PreCommitHook func(ctx context.Context, operation string) error

type Service struct {
	pool    *pgxpool.Pool
	queries *db.Queries
	cache   *cache.Client
	tel     *telemetry.Telemetry
	locks   *walletLockCoordinator

	mintMu         sync.RWMutex
	mintByCurrency map[string]uuid.UUID

	hookMu        sync.RWMutex
	preCommitHook PreCommitHook

	batchMu    sync.RWMutex
	hotBatcher *HotLaneBatcher

	ownerMu      sync.RWMutex
	walletOwners map[uuid.UUID]string
}

func NewService(pool *pgxpool.Pool, cacheClient *cache.Client, tel *telemetry.Telemetry) *Service {
	return &Service{
		pool:           pool,
		queries:        db.New(pool),
		cache:          cacheClient,
		tel:            tel,
		locks:          newWalletLockCoordinator(),
		mintByCurrency: make(map[string]uuid.UUID),
		walletOwners:   make(map[uuid.UUID]string),
	}
}

func (s *Service) cacheWalletOwner(walletID uuid.UUID, ownerID string) {
	if walletID == uuid.Nil || ownerID == "" {
		return
	}
	s.ownerMu.Lock()
	if len(s.walletOwners) >= 100000 {
		clear(s.walletOwners)
	}
	s.walletOwners[walletID] = ownerID
	s.ownerMu.Unlock()
}

func (s *Service) getCachedWalletOwner(walletID uuid.UUID) (string, bool) {
	s.ownerMu.RLock()
	owner, ok := s.walletOwners[walletID]
	s.ownerMu.RUnlock()
	return owner, ok
}

func (s *Service) authorizePlayerWallet(ctx context.Context, walletID uuid.UUID, actor Actor) (func(context.Context, *db.Queries) error, error) {
	if actor.Type != "player" {
		return nil, nil
	}
	if cached, ok := s.getCachedWalletOwner(walletID); ok {
		if cached != actor.ID {
			return nil, domain.ErrUnauthorizedOwnership
		}
		return nil, nil
	}
	return func(ctx context.Context, q *db.Queries) error {
		w, err := q.GetWalletWithAccountByID(ctx, walletID)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return domain.ErrWalletNotFound
			}
			return err
		}
		s.cacheWalletOwner(walletID, w.OwnerID)
		return authorizeOwner(actor, w.OwnerID)
	}, nil
}

// SetPreCommitHook permite injetar falhas determinísticas antes do commit em testes de rollback.
func (s *Service) SetPreCommitHook(hook PreCommitHook) {
	s.hookMu.Lock()
	defer s.hookMu.Unlock()
	s.preCommitHook = hook
}

func (s *Service) getPreCommitHook() PreCommitHook {
	s.hookMu.RLock()
	defer s.hookMu.RUnlock()
	return s.preCommitHook
}

// SetHotBatchConfig ativa ou reconfigura o agrupamento opt-in por lane de carteiras quentes.
func (s *Service) SetHotBatchConfig(cfg HotBatchConfig) {
	s.batchMu.Lock()
	prev := s.hotBatcher
	if cfg.Enabled {
		hooks := HotBatchHooks{
			OnBatchExecuted: func(batchSize int, queueWait time.Duration) {
				s.tel.ObserveHotBatch(context.Background(), batchSize, queueWait)
			},
			OnRejected: func(reason string) {
				s.tel.ObserveHotBatchRejected(context.Background(), reason)
			},
		}
		s.hotBatcher = NewHotLaneBatcher(cfg, s.executeTransferBatch, s.transferSingle, hooks)
	} else {
		s.hotBatcher = nil
	}
	s.batchMu.Unlock()

	if prev != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = prev.Close(ctx)
	}
}

func (s *Service) getHotBatcher() *HotLaneBatcher {
	s.batchMu.RLock()
	defer s.batchMu.RUnlock()
	return s.hotBatcher
}

// Close drena filas pendentes do HotLaneBatcher antes do encerramento do processo.
func (s *Service) Close(ctx context.Context) error {
	s.batchMu.Lock()
	batcher := s.hotBatcher
	s.hotBatcher = nil
	s.batchMu.Unlock()
	if batcher != nil {
		return batcher.Close(ctx)
	}
	return nil
}

func (s *Service) observe(ctx context.Context, op string) (context.Context, func(error)) {
	start := time.Now()
	var span trace.Span
	if s.tel != nil && s.tel.Tracer != nil {
		ctx, span = s.tel.Tracer.Start(ctx, "ledger."+op)
	}
	return ctx, func(err error) {
		if s.tel != nil {
			s.tel.Observe(ctx, op, start, err)
		}
		if span != nil {
			span.End()
		}
	}
}

var emptyJSONBytes = []byte("{}")

func (s *Service) cacheMintWallet(currency string, walletID uuid.UUID) {
	s.mintMu.Lock()
	defer s.mintMu.Unlock()
	s.mintByCurrency[currency] = walletID
}

func (s *Service) getMintWalletID(ctx context.Context, q *db.Queries, currency string) (uuid.UUID, error) {
	s.mintMu.RLock()
	id, ok := s.mintByCurrency[currency]
	s.mintMu.RUnlock()
	if ok {
		return id, nil
	}
	mint, err := q.GetWalletWithAccountByOwner(ctx, db.GetWalletWithAccountByOwnerParams{
		OwnerID:  SystemMintOwnerID,
		Currency: currency,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return uuid.Nil, domain.ErrSystemAccountMissing
		}
		return uuid.Nil, err
	}
	s.cacheMintWallet(currency, mint.ID)
	return mint.ID, nil
}

// SeedSystemAccounts garante idempotentemente as contas e carteiras de sistema obrigatórias.
func (s *Service) SeedSystemAccounts(ctx context.Context) error {
	specs := []struct {
		code          string
		name          string
		accountType   domain.AccountType
		allowNegative bool
		ownerID       string
	}{
		{SystemMintOwnerID, "System Credit Mint", domain.AccountAsset, true, SystemMintOwnerID},
		{SystemHouseOwnerID, "System House Bankroll", domain.AccountRevenue, true, SystemHouseOwnerID},
		{SystemFeesOwnerID, "System Platform Fees", domain.AccountRevenue, false, SystemFeesOwnerID},
	}

	return s.withTx(WithDBActor(ctx, Actor{Type: "system", ID: "seed-system-accounts"}), pgx.TxOptions{IsoLevel: pgx.ReadCommitted}, func(ctx context.Context, q *db.Queries) error {
		for _, sp := range specs {
			_, err := q.GetAccountByCode(ctx, sp.code)
			if err == nil {
				if sp.ownerID == SystemMintOwnerID {
					if w, wErr := q.GetWalletWithAccountByOwner(ctx, db.GetWalletWithAccountByOwnerParams{
						OwnerID:  SystemMintOwnerID,
						Currency: domain.DefaultCurrency,
					}); wErr == nil {
						s.cacheMintWallet(domain.DefaultCurrency, w.ID)
					}
				}
				continue
			}
			if !errors.Is(err, pgx.ErrNoRows) {
				return err
			}
			accID := uuid.New()
			acc, err := q.CreateAccount(ctx, db.CreateAccountParams{
				ID:            accID,
				Code:          sp.code,
				Name:          sp.name,
				AccountType:   string(sp.accountType),
				Currency:      domain.DefaultCurrency,
				AllowNegative: sp.allowNegative,
				Status:        "ACTIVE",
				Metadata:      []byte(`{"system":true}`),
			})
			if err != nil {
				return err
			}
			w, err := q.CreateWallet(ctx, db.CreateWalletParams{
				ID:        uuid.New(),
				AccountID: acc.ID,
				OwnerID:   sp.ownerID,
				OwnerType: string(domain.OwnerSystem),
				Currency:  domain.DefaultCurrency,
				Status:    "ACTIVE",
			})
			if err != nil {
				return err
			}
			if sp.ownerID == SystemMintOwnerID {
				s.cacheMintWallet(domain.DefaultCurrency, w.ID)
			}
		}
		return nil
	})
}

func (s *Service) CreateWallet(ctx context.Context, req CreateWalletRequest) (IdempotentResult[WalletDTO], error) {
	ctx, finish := s.observe(ctx, "create_wallet")
	var retErr error
	defer func() { finish(retErr) }()

	ownerID := strings.TrimSpace(req.OwnerID)
	if ownerID == "" || strings.HasPrefix(ownerID, "system:") {
		retErr = fmt.Errorf("%w: valid player owner_id required", domain.ErrInvalidInput)
		return IdempotentResult[WalletDTO]{}, retErr
	}
	currency := normalizeCurrency(req.Currency)
	meta := normalizeMetadata(req.Metadata)
	actor := normalizeActor(req.Actor)
	if err := authorizeOwner(actor, ownerID); err != nil {
		retErr = err
		return IdempotentResult[WalletDTO]{}, retErr
	}

	canonical := struct {
		OwnerID  string         `json:"owner_id"`
		Currency string         `json:"currency"`
		Metadata map[string]any `json:"metadata"`
	}{ownerID, currency, meta}

	writeActor, err := writeActorForLedgerMutation(actor, "create_wallet")
	if err != nil {
		retErr = err
		return IdempotentResult[WalletDTO]{}, retErr
	}

	res, err := executeIdempotent(WithDBActor(ctx, writeActor), s, "create_wallet", req.IdempotencyKey, canonical, 201, func(ctx context.Context, q *db.Queries) (WalletDTO, uuid.UUID, error) {
		metaBytes, err := marshalJSONStrict(meta)
		if err != nil {
			return WalletDTO{}, uuid.Nil, err
		}
		acc, err := q.CreateAccount(ctx, db.CreateAccountParams{
			ID:            uuid.New(),
			Code:          fmt.Sprintf("player:%s:%s", ownerID, currency),
			Name:          fmt.Sprintf("Player Wallet %s (%s)", ownerID, currency),
			AccountType:   string(domain.AccountLiability),
			Currency:      currency,
			AllowNegative: false,
			Status:        "ACTIVE",
			Metadata:      metaBytes,
		})
		if err != nil {
			var pgErr interface{ SQLState() string }
			if errors.As(err, &pgErr) && pgErr.SQLState() == "23505" {
				return WalletDTO{}, uuid.Nil, domain.ErrWalletAlreadyExists
			}
			return WalletDTO{}, uuid.Nil, err
		}

		w, err := q.CreateWallet(ctx, db.CreateWalletParams{
			ID:        uuid.New(),
			AccountID: acc.ID,
			OwnerID:   ownerID,
			OwnerType: string(domain.OwnerPlayer),
			Currency:  currency,
			Status:    "ACTIVE",
		})
		if err != nil {
			return WalletDTO{}, uuid.Nil, err
		}

		dto := walletToDTO(w)
		if err := insertOutboxAndAudit(ctx, q, outboxAuditInput{
			AggregateType:  "wallet",
			AggregateID:    dto.ID,
			EventType:      "wallet.created",
			Payload:        dto,
			Actor:          actor,
			Action:         "wallet.created",
			EntityType:     "wallet",
			EntityID:       dto.ID.String(),
			IdempotencyKey: req.IdempotencyKey,
			BeforeState:    nil,
			AfterState:     dto,
			Metadata:       meta,
		}); err != nil {
			return WalletDTO{}, uuid.Nil, err
		}

		return dto, dto.ID, nil
	})
	if err != nil {
		retErr = err
		return res, err
	}

	s.cacheWalletOwner(res.Value.ID, res.Value.OwnerID)
	if s.cache != nil {
		s.cache.SetWalletMetadata(ctx, cache.WalletMetadata{
			ID:          res.Value.ID,
			AccountID:   res.Value.AccountID,
			OwnerID:     res.Value.OwnerID,
			OwnerType:   res.Value.OwnerType,
			Currency:    res.Value.Currency,
			AccountType: string(domain.AccountLiability),
			Status:      res.Value.Status,
		})
	}
	return res, nil
}

func (s *Service) GrantCredits(ctx context.Context, req GrantCreditsRequest) (IdempotentResult[TransactionDTO], error) {
	ctx, finish := s.observe(ctx, "grant_credits")
	var retErr error
	defer func() { finish(retErr) }()

	if req.WalletID == uuid.Nil || strings.TrimSpace(req.ReferenceID) == "" {
		retErr = fmt.Errorf("%w: wallet_id and reference_id are required", domain.ErrInvalidInput)
		return IdempotentResult[TransactionDTO]{}, retErr
	}
	if req.Amount <= 0 {
		retErr = domain.ErrInvalidAmount
		return IdempotentResult[TransactionDTO]{}, retErr
	}

	meta := normalizeMetadata(req.Metadata)
	actor := normalizeActor(req.Actor)
	canonical := struct {
		WalletID    uuid.UUID      `json:"wallet_id"`
		Amount      int64          `json:"amount"`
		ReferenceID string         `json:"reference_id"`
		Description string         `json:"description"`
		Metadata    map[string]any `json:"metadata"`
	}{req.WalletID, req.Amount, strings.TrimSpace(req.ReferenceID), strings.TrimSpace(req.Description), meta}

	writeActor, err := writeActorForLedgerMutation(actor, "grant_credits")
	if err != nil {
		retErr = err
		return IdempotentResult[TransactionDTO]{}, retErr
	}

	releaseLock, lockErr := s.locks.Acquire(ctx, req.WalletID)
	if lockErr != nil {
		retErr = lockErr
		return IdempotentResult[TransactionDTO]{}, lockErr
	}
	defer releaseLock()

	res, err := executeIdempotent(WithDBActor(ctx, writeActor), s, "grant_credits", req.IdempotencyKey, canonical, 201, func(ctx context.Context, q *db.Queries) (TransactionDTO, uuid.UUID, error) {
		mintID, err := s.getMintWalletID(ctx, q, domain.DefaultCurrency)
		if err != nil {
			target, tErr := q.GetWalletWithAccountByID(ctx, req.WalletID)
			if tErr != nil {
				if errors.Is(tErr, pgx.ErrNoRows) {
					return TransactionDTO{}, uuid.Nil, domain.ErrWalletNotFound
				}
				return TransactionDTO{}, uuid.Nil, tErr
			}
			mintID, err = s.getMintWalletID(ctx, q, target.Currency)
			if err != nil {
				return TransactionDTO{}, uuid.Nil, err
			}
		}

		dto, err := postDoubleEntry(ctx, q, doubleEntryInput{
			TransactionType: "CREDIT_GRANT",
			ReferenceID:     canonical.ReferenceID,
			IdempotencyKey:  req.IdempotencyKey,
			Description:     canonical.Description,
			Metadata:        meta,
			Actor:           actor,
			Legs: []legSpec{
				{WalletID: mintID, Direction: domain.DirectionDebit, Amount: req.Amount},
				{WalletID: req.WalletID, Direction: domain.DirectionCredit, Amount: req.Amount},
			},
		})
		if err != nil {
			return TransactionDTO{}, uuid.Nil, err
		}
		return dto, dto.ID, nil
	})
	retErr = err
	return res, err
}

func (s *Service) Transfer(ctx context.Context, req TransferRequest) (IdempotentResult[TransactionDTO], error) {
	ctx, finish := s.observe(ctx, "transfer")
	var retErr error
	defer func() { finish(retErr) }()

	if req.FromWalletID == uuid.Nil || req.ToWalletID == uuid.Nil || strings.TrimSpace(req.ReferenceID) == "" {
		retErr = fmt.Errorf("%w: from_wallet_id, to_wallet_id and reference_id are required", domain.ErrInvalidInput)
		return IdempotentResult[TransactionDTO]{}, retErr
	}
	if req.FromWalletID == req.ToWalletID {
		retErr = domain.ErrSameWallet
		return IdempotentResult[TransactionDTO]{}, retErr
	}
	if req.Amount <= 0 {
		retErr = domain.ErrInvalidAmount
		return IdempotentResult[TransactionDTO]{}, retErr
	}

	currency := normalizeCurrency(req.Currency)
	meta := normalizeMetadata(req.Metadata)
	actor := normalizeActor(req.Actor)
	preCheck, authErr := s.authorizePlayerWallet(ctx, req.FromWalletID, actor)
	if authErr != nil {
		retErr = authErr
		return IdempotentResult[TransactionDTO]{}, retErr
	}
	if batcher := s.getHotBatcher(); batcher != nil && batcher.Enabled() {
		if preCheck != nil {
			if _, err := s.GetWalletForActor(ctx, req.FromWalletID, actor); err != nil {
				retErr = err
				return IdempotentResult[TransactionDTO]{}, retErr
			}
		}
		res, err := batcher.Submit(ctx, TransferRequest{
			FromWalletID:   req.FromWalletID,
			ToWalletID:     req.ToWalletID,
			Amount:         req.Amount,
			Currency:       currency,
			ReferenceID:    strings.TrimSpace(req.ReferenceID),
			IdempotencyKey: req.IdempotencyKey,
			Description:    strings.TrimSpace(req.Description),
			Metadata:       meta,
			Actor:          actor,
		})
		retErr = err
		return res, err
	}
	res, err := s.transferSingleWithCheck(ctx, req, preCheck)
	retErr = err
	return res, err
}

func (s *Service) transferSingle(ctx context.Context, req TransferRequest) (IdempotentResult[TransactionDTO], error) {
	return s.transferSingleWithCheck(ctx, req, nil)
}

func (s *Service) transferSingleWithCheck(ctx context.Context, req TransferRequest, preCheck func(context.Context, *db.Queries) error) (IdempotentResult[TransactionDTO], error) {
	currency := normalizeCurrency(req.Currency)
	meta := normalizeMetadata(req.Metadata)
	actor := normalizeActor(req.Actor)
	canonical := struct {
		FromWalletID uuid.UUID      `json:"from_wallet_id"`
		ToWalletID   uuid.UUID      `json:"to_wallet_id"`
		Amount       int64          `json:"amount"`
		Currency     string         `json:"currency"`
		ReferenceID  string         `json:"reference_id"`
		Description  string         `json:"description"`
		Metadata     map[string]any `json:"metadata"`
	}{req.FromWalletID, req.ToWalletID, req.Amount, currency, strings.TrimSpace(req.ReferenceID), strings.TrimSpace(req.Description), meta}

	writeActor, err := writeActorForLedgerMutation(actor, "transfer")
	if err != nil {
		return IdempotentResult[TransactionDTO]{}, err
	}

	releaseLock, lockErr := s.locks.Acquire(ctx, req.FromWalletID, req.ToWalletID)
	if lockErr != nil {
		return IdempotentResult[TransactionDTO]{}, lockErr
	}
	defer releaseLock()

	return executeIdempotentWithPreCheck(WithDBActor(ctx, writeActor), s, "transfer", req.IdempotencyKey, canonical, 201, preCheck, func(ctx context.Context, q *db.Queries) (TransactionDTO, uuid.UUID, error) {
		dto, err := postDoubleEntry(ctx, q, doubleEntryInput{
			TransactionType:  "TRANSFER",
			ExpectedCurrency: currency,
			ReferenceID:      canonical.ReferenceID,
			IdempotencyKey:   req.IdempotencyKey,
			Description:      canonical.Description,
			Metadata:         meta,
			Actor:            actor,
			Legs: []legSpec{
				{WalletID: req.FromWalletID, Direction: domain.DirectionDebit, Amount: req.Amount},
				{WalletID: req.ToWalletID, Direction: domain.DirectionCredit, Amount: req.Amount},
			},
		})
		if err != nil {
			return TransactionDTO{}, uuid.Nil, err
		}
		return dto, dto.ID, nil
	})
}

func (s *Service) Reserve(ctx context.Context, req ReserveRequest) (IdempotentResult[ReservationDTO], error) {
	ctx, finish := s.observe(ctx, "reserve")
	var retErr error
	defer func() { finish(retErr) }()

	if req.SourceWalletID == uuid.Nil || req.DestinationWalletID == uuid.Nil || strings.TrimSpace(req.ReferenceID) == "" {
		retErr = fmt.Errorf("%w: source_wallet_id, destination_wallet_id and reference_id are required", domain.ErrInvalidInput)
		return IdempotentResult[ReservationDTO]{}, retErr
	}
	if req.SourceWalletID == req.DestinationWalletID {
		retErr = domain.ErrSameWallet
		return IdempotentResult[ReservationDTO]{}, retErr
	}
	if req.Amount <= 0 {
		retErr = domain.ErrInvalidAmount
		return IdempotentResult[ReservationDTO]{}, retErr
	}

	if req.TTLSeconds < 0 || req.TTLSeconds > 86400 {
		retErr = fmt.Errorf("%w: ttl_seconds must be between 0 and 86400", domain.ErrInvalidInput)
		return IdempotentResult[ReservationDTO]{}, retErr
	}
	ttl := req.TTLSeconds
	if ttl == 0 {
		ttl = 300
	}
	currency := normalizeCurrency(req.Currency)
	meta := normalizeMetadata(req.Metadata)
	actor := normalizeActor(req.Actor)
	preCheck, authErr := s.authorizePlayerWallet(ctx, req.SourceWalletID, actor)
	if authErr != nil {
		retErr = authErr
		return IdempotentResult[ReservationDTO]{}, retErr
	}
	canonical := struct {
		SourceWalletID      uuid.UUID      `json:"source_wallet_id"`
		DestinationWalletID uuid.UUID      `json:"destination_wallet_id"`
		Amount              int64          `json:"amount"`
		Currency            string         `json:"currency"`
		ReferenceID         string         `json:"reference_id"`
		TTLSeconds          int64          `json:"ttl_seconds"`
		Metadata            map[string]any `json:"metadata"`
	}{req.SourceWalletID, req.DestinationWalletID, req.Amount, currency, strings.TrimSpace(req.ReferenceID), ttl, meta}

	writeActor, err := writeActorForLedgerMutation(actor, "reserve")
	if err != nil {
		retErr = err
		return IdempotentResult[ReservationDTO]{}, retErr
	}

	releaseLock, lockErr := s.locks.Acquire(ctx, req.SourceWalletID, req.DestinationWalletID)
	if lockErr != nil {
		retErr = lockErr
		return IdempotentResult[ReservationDTO]{}, lockErr
	}
	defer releaseLock()

	res, err := executeIdempotentWithPreCheck(WithDBActor(ctx, writeActor), s, "reserve", req.IdempotencyKey, canonical, 201, preCheck, func(ctx context.Context, q *db.Queries) (ReservationDTO, uuid.UUID, error) {
		wallets, err := lockWalletsMap(ctx, q, []uuid.UUID{req.SourceWalletID, req.DestinationWalletID})
		if err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}
		src := wallets[req.SourceWalletID]
		dst := wallets[req.DestinationWalletID]

		if err := validateActiveWallet(src, currency); err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}
		if err := validateActiveWallet(dst, currency); err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}
		if src.OwnerID == SystemMintOwnerID || dst.OwnerID == SystemMintOwnerID {
			return ReservationDTO{}, uuid.Nil, domain.ErrSystemAccountForbidden
		}
		if src.OwnerType == string(domain.OwnerSystem) && actor.Type != "admin" {
			return ReservationDTO{}, uuid.Nil, domain.ErrSystemAccountForbidden
		}
		if err := authorizeOwner(actor, src.OwnerID); err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}
		// Reservas só podem debitar contas credit-normal (LIABILITY, EQUITY, REVENUE) para manter consistência com posted_balance.
		srcDelta, err := domain.SignedDelta(domain.AccountType(src.AccountType), domain.DirectionDebit, req.Amount)
		if err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}
		if srcDelta != -req.Amount {
			return ReservationDTO{}, uuid.Nil, fmt.Errorf("%w: reservation source account must be credit-normal", domain.ErrInvalidInput)
		}

		if src.OwnerType == string(domain.OwnerPlayer) && src.AvailableBalance < req.Amount {
			return ReservationDTO{}, uuid.Nil, domain.ErrInsufficientFunds
		}

		newAvail, err := domain.SafeSub(src.AvailableBalance, req.Amount)
		if err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}
		newRes, err := domain.SafeAdd(src.ReservedBalance, req.Amount)
		if err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}
		if src.OwnerType == string(domain.OwnerPlayer) && newAvail < 0 {
			return ReservationDTO{}, uuid.Nil, domain.ErrInsufficientFunds
		}

		updatedSrc, err := q.UpdateWalletBalances(ctx, db.UpdateWalletBalancesParams{
			ID:               src.ID,
			AvailableBalance: newAvail,
			ReservedBalance:  newRes,
		})
		if err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}

		resMetaBytes, err := marshalJSONStrict(meta)
		if err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}
		rRow, err := q.InsertWalletReservation(ctx, db.InsertWalletReservationParams{
			ID:                  uuid.New(),
			SourceWalletID:      req.SourceWalletID,
			DestinationWalletID: req.DestinationWalletID,
			Amount:              req.Amount,
			Currency:            currency,
			ReferenceID:         canonical.ReferenceID,
			IdempotencyKey:      req.IdempotencyKey,
			ExpiresAt:           time.Now().UTC().Add(time.Duration(ttl) * time.Second),
			Metadata:            resMetaBytes,
		})
		if err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}

		dto := reservationToDTO(rRow)
		if err := insertOutboxAndAudit(ctx, q, outboxAuditInput{
			AggregateType:  "wallet_reservation",
			AggregateID:    dto.ID,
			EventType:      "wallet.reservation.created",
			Payload:        dto,
			Actor:          actor,
			Action:         "wallet.reservation.created",
			EntityType:     "wallet_reservation",
			EntityID:       dto.ID.String(),
			IdempotencyKey: req.IdempotencyKey,
			BeforeState:    walletLockToDTO(src),
			AfterState: map[string]any{
				"reservation":   dto,
				"source_wallet": walletToDTO(updatedSrc),
			},
			Metadata: meta,
		}); err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}

		return dto, dto.ID, nil
	})
	retErr = err
	return res, err
}

func (s *Service) CaptureReservation(ctx context.Context, req CaptureReservationRequest) (IdempotentResult[ReservationDTO], error) {
	ctx, finish := s.observe(ctx, "capture_reservation")
	var retErr error
	defer func() { finish(retErr) }()

	if req.ReservationID == uuid.Nil {
		retErr = fmt.Errorf("%w: reservation_id required", domain.ErrInvalidInput)
		return IdempotentResult[ReservationDTO]{}, retErr
	}
	if req.Amount != nil && *req.Amount <= 0 {
		retErr = domain.ErrInvalidAmount
		return IdempotentResult[ReservationDTO]{}, retErr
	}

	meta := normalizeMetadata(req.Metadata)
	actor := normalizeActor(req.Actor)
	if actor.Type == "player" {
		retErr = domain.ErrUnauthorizedOwnership
		return IdempotentResult[ReservationDTO]{}, retErr
	}
	if err := s.authorizeReservationSource(ctx, req.ReservationID, actor); err != nil {
		retErr = err
		return IdempotentResult[ReservationDTO]{}, retErr
	}
	canonical := struct {
		ReservationID uuid.UUID      `json:"reservation_id"`
		Amount        *int64         `json:"amount,omitempty"`
		Description   string         `json:"description"`
		Metadata      map[string]any `json:"metadata"`
	}{req.ReservationID, req.Amount, strings.TrimSpace(req.Description), meta}

	writeActor, err := writeActorForLedgerMutation(actor, "capture_reservation")
	if err != nil {
		retErr = err
		return IdempotentResult[ReservationDTO]{}, retErr
	}

	res, err := executeIdempotent(WithDBActor(ctx, writeActor), s, "capture_reservation", req.IdempotencyKey, canonical, 200, func(ctx context.Context, q *db.Queries) (ReservationDTO, uuid.UUID, error) {
		rRow, err := q.LockWalletReservationByID(ctx, req.ReservationID)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return ReservationDTO{}, uuid.Nil, domain.ErrReservationNotFound
			}
			return ReservationDTO{}, uuid.Nil, err
		}
		if rRow.Status != "PENDING" {
			return ReservationDTO{}, uuid.Nil, domain.ErrReservationNotPending
		}
		if !time.Now().UTC().Before(rRow.ExpiresAt) {
			return ReservationDTO{}, uuid.Nil, domain.ErrReservationExpired
		}

		captureAmt := rRow.Amount
		if req.Amount != nil {
			captureAmt = *req.Amount
		}
		if captureAmt <= 0 {
			return ReservationDTO{}, uuid.Nil, domain.ErrInvalidAmount
		}
		if captureAmt > rRow.Amount {
			return ReservationDTO{}, uuid.Nil, domain.ErrCaptureExceedsReserve
		}

		wallets, err := lockWalletsMap(ctx, q, []uuid.UUID{rRow.SourceWalletID, rRow.DestinationWalletID})
		if err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}
		src := wallets[rRow.SourceWalletID]
		dst := wallets[rRow.DestinationWalletID]

		if err := validateActiveWallet(src, rRow.Currency); err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}
		if err := validateActiveWallet(dst, rRow.Currency); err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}
		if err := authorizeOwner(actor, src.OwnerID); err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}
		if src.ReservedBalance < rRow.Amount {
			return ReservationDTO{}, uuid.Nil, domain.ErrInsufficientFunds
		}
		srcDebitDelta, err := domain.SignedDelta(domain.AccountType(src.AccountType), domain.DirectionDebit, captureAmt)
		if err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}
		if srcDebitDelta != -captureAmt {
			return ReservationDTO{}, uuid.Nil, fmt.Errorf("%w: reservation source account must be credit-normal", domain.ErrInvalidInput)
		}

		// Libera reserva completa; eventual sobra em captura parcial retorna ao available_balance.
		refund := rRow.Amount - captureAmt
		srcNewAvail, err := domain.SafeAdd(src.AvailableBalance, refund)
		if err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}
		srcNewRes, err := domain.SafeSub(src.ReservedBalance, rRow.Amount)
		if err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}

		dstDelta, err := domain.SignedDelta(domain.AccountType(dst.AccountType), domain.DirectionCredit, captureAmt)
		if err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}
		dstNewAvail, err := domain.SafeAdd(dst.AvailableBalance, dstDelta)
		if err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}
		if dst.OwnerType == string(domain.OwnerPlayer) && dstNewAvail < 0 {
			return ReservationDTO{}, uuid.Nil, domain.ErrInsufficientFunds
		}

		// Verifica conservação pelo motor de partidas dobradas.
		entries := []domain.EntrySpec{
			{
				AccountID:   src.AccountID,
				AccountType: domain.AccountType(src.AccountType),
				WalletID:    src.ID,
				Direction:   domain.DirectionDebit,
				Amount:      captureAmt,
				Currency:    rRow.Currency,
			},
			{
				AccountID:   dst.AccountID,
				AccountType: domain.AccountType(dst.AccountType),
				WalletID:    dst.ID,
				Direction:   domain.DirectionCredit,
				Amount:      captureAmt,
				Currency:    rRow.Currency,
			},
		}
		if err := domain.ValidateBalancedEntries(entries); err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}

		src.AvailableBalance = srcNewAvail
		src.ReservedBalance = srcNewRes
		src.PostedBalance = srcNewAvail + srcNewRes
		dst.AvailableBalance = dstNewAvail
		dst.PostedBalance = dstNewAvail + dst.ReservedBalance
		wallets[src.ID] = src
		wallets[dst.ID] = dst

		if err := updateWalletsBatch(ctx, q, []uuid.UUID{src.ID, dst.ID}, wallets); err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}

		capMetaBytes, err := marshalJSONStrict(meta)
		if err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}
		txID := uuid.New()
		txRow, err := q.InsertLedgerTransaction(ctx, db.InsertLedgerTransactionParams{
			ID:                    txID,
			TransactionType:       "RESERVATION_CAPTURE",
			ReferenceID:           rRow.ReferenceID,
			IdempotencyKey:        req.IdempotencyKey,
			ReversedTransactionID: nil,
			Description:           canonical.Description,
			Metadata:              capMetaBytes,
		})
		if err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}

		insertedEntries, err := insertEntriesBatch(ctx, q, txID, entries, []int64{
			wallets[src.ID].PostedBalance,
			wallets[dst.ID].PostedBalance,
		})
		if err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}

		captured, err := q.MarkReservationCaptured(ctx, db.MarkReservationCapturedParams{
			ID:                  rRow.ID,
			CapturedAmount:      captureAmt,
			LedgerTransactionID: &txID,
		})
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return ReservationDTO{}, uuid.Nil, domain.ErrReservationNotPending
			}
			return ReservationDTO{}, uuid.Nil, err
		}

		txDTO := transactionToDTO(txRow, insertedEntries)
		if err := insertOutboxEvent(ctx, q, "ledger_transaction", txDTO.ID, "ledger.transaction.posted", txDTO); err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}

		dto := reservationToDTO(captured)
		if err := insertOutboxAndAudit(ctx, q, outboxAuditInput{
			AggregateType:  "wallet_reservation",
			AggregateID:    dto.ID,
			EventType:      "wallet.reservation.captured",
			Payload:        dto,
			Actor:          actor,
			Action:         "wallet.reservation.captured",
			EntityType:     "wallet_reservation",
			EntityID:       dto.ID.String(),
			IdempotencyKey: req.IdempotencyKey,
			BeforeState:    reservationToDTO(rRow),
			AfterState:     dto,
			Metadata:       meta,
		}); err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}

		return dto, dto.ID, nil
	})
	if errors.Is(err, domain.ErrReservationExpired) {
		_ = s.expireReservationByID(ctx, req.ReservationID, actor)
	}
	retErr = err
	return res, err
}

func (s *Service) ReleaseReservation(ctx context.Context, req ReleaseReservationRequest) (IdempotentResult[ReservationDTO], error) {
	ctx, finish := s.observe(ctx, "release_reservation")
	var retErr error
	defer func() { finish(retErr) }()

	if req.ReservationID == uuid.Nil {
		retErr = fmt.Errorf("%w: reservation_id required", domain.ErrInvalidInput)
		return IdempotentResult[ReservationDTO]{}, retErr
	}

	meta := normalizeMetadata(req.Metadata)
	actor := normalizeActor(req.Actor)
	if actor.Type == "player" {
		retErr = domain.ErrUnauthorizedOwnership
		return IdempotentResult[ReservationDTO]{}, retErr
	}
	if err := s.authorizeReservationSource(ctx, req.ReservationID, actor); err != nil {
		retErr = err
		return IdempotentResult[ReservationDTO]{}, retErr
	}
	canonical := struct {
		ReservationID uuid.UUID      `json:"reservation_id"`
		Reason        string         `json:"reason"`
		Metadata      map[string]any `json:"metadata"`
	}{req.ReservationID, strings.TrimSpace(req.Reason), meta}

	writeActor, err := writeActorForLedgerMutation(actor, "release_reservation")
	if err != nil {
		retErr = err
		return IdempotentResult[ReservationDTO]{}, retErr
	}

	res, err := executeIdempotent(WithDBActor(ctx, writeActor), s, "release_reservation", req.IdempotencyKey, canonical, 200, func(ctx context.Context, q *db.Queries) (ReservationDTO, uuid.UUID, error) {
		rRow, err := q.LockWalletReservationByID(ctx, req.ReservationID)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return ReservationDTO{}, uuid.Nil, domain.ErrReservationNotFound
			}
			return ReservationDTO{}, uuid.Nil, err
		}
		if rRow.Status != "PENDING" {
			return ReservationDTO{}, uuid.Nil, domain.ErrReservationNotPending
		}

		wallets, err := lockWalletsMap(ctx, q, []uuid.UUID{rRow.SourceWalletID})
		if err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}
		src := wallets[rRow.SourceWalletID]
		if err := authorizeOwner(actor, src.OwnerID); err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}
		if src.ReservedBalance < rRow.Amount {
			return ReservationDTO{}, uuid.Nil, domain.ErrInsufficientFunds
		}

		newAvail, err := domain.SafeAdd(src.AvailableBalance, rRow.Amount)
		if err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}
		newRes, err := domain.SafeSub(src.ReservedBalance, rRow.Amount)
		if err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}

		if _, err := q.UpdateWalletBalances(ctx, db.UpdateWalletBalancesParams{
			ID:               src.ID,
			AvailableBalance: newAvail,
			ReservedBalance:  newRes,
		}); err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}

		released, err := q.MarkReservationReleased(ctx, rRow.ID)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return ReservationDTO{}, uuid.Nil, domain.ErrReservationNotPending
			}
			return ReservationDTO{}, uuid.Nil, err
		}

		dto := reservationToDTO(released)
		if err := insertOutboxAndAudit(ctx, q, outboxAuditInput{
			AggregateType:  "wallet_reservation",
			AggregateID:    dto.ID,
			EventType:      "wallet.reservation.released",
			Payload:        dto,
			Actor:          actor,
			Action:         "wallet.reservation.released",
			EntityType:     "wallet_reservation",
			EntityID:       dto.ID.String(),
			IdempotencyKey: req.IdempotencyKey,
			BeforeState:    reservationToDTO(rRow),
			AfterState:     dto,
			Metadata:       meta,
		}); err != nil {
			return ReservationDTO{}, uuid.Nil, err
		}

		return dto, dto.ID, nil
	})
	retErr = err
	return res, err
}

// ExpireReservations devolve reservas pendentes expiradas para o saldo disponível usando SKIP LOCKED.
func (s *Service) ExpireReservations(ctx context.Context, limit int32) (int, error) {
	ctx, finish := s.observe(ctx, "expire_reservations")
	var retErr error
	defer func() { finish(retErr) }()

	if limit <= 0 {
		limit = 100
	}
	if limit > 500 {
		limit = 500
	}

	var count int
	retErr = s.withTx(WithDBActor(ctx, Actor{Type: "service", ID: "reservation-expiry"}), pgx.TxOptions{IsoLevel: pgx.ReadCommitted}, func(ctx context.Context, q *db.Queries) error {
		expiredRows, err := q.LockExpiredPendingReservations(ctx, limit)
		if err != nil {
			return err
		}
		if len(expiredRows) == 0 {
			return nil
		}

		walletIDs := make([]uuid.UUID, 0, len(expiredRows))
		for _, r := range expiredRows {
			walletIDs = append(walletIDs, r.SourceWalletID)
		}
		wallets, err := lockWalletsMap(ctx, q, walletIDs)
		if err != nil {
			return err
		}

		for _, rRow := range expiredRows {
			src := wallets[rRow.SourceWalletID]
			if src.ReservedBalance < rRow.Amount {
				return domain.ErrInsufficientFunds
			}
			newAvail, err := domain.SafeAdd(src.AvailableBalance, rRow.Amount)
			if err != nil {
				return err
			}
			newRes, err := domain.SafeSub(src.ReservedBalance, rRow.Amount)
			if err != nil {
				return err
			}
			src.AvailableBalance = newAvail
			src.ReservedBalance = newRes
			src.PostedBalance, err = domain.SafeAdd(newAvail, newRes)
			if err != nil {
				return err
			}
			wallets[src.ID] = src
		}
		if err := updateWalletsBatch(ctx, q, walletIDs, wallets); err != nil {
			return err
		}

		for _, rRow := range expiredRows {
			expRow, err := q.MarkReservationExpired(ctx, rRow.ID)
			if err != nil {
				return err
			}
			dto := reservationToDTO(expRow)
			if err := insertOutboxAndAudit(ctx, q, outboxAuditInput{
				AggregateType: "wallet_reservation",
				AggregateID:   dto.ID,
				EventType:     "wallet.reservation.expired",
				Payload:       dto,
				Actor:         Actor{Type: "worker", ID: "reservation-expiry"},
				Action:        "wallet.reservation.expired",
				EntityType:    "wallet_reservation",
				EntityID:      dto.ID.String(),
				BeforeState:   reservationToDTO(rRow),
				AfterState:    dto,
				Metadata:      map[string]any{"expired_automatically": true},
			}); err != nil {
				return err
			}
			count++
		}
		return nil
	})
	return count, retErr
}

func (s *Service) expireReservationByID(ctx context.Context, reservationID uuid.UUID, actor Actor) error {
	writeActor, err := writeActorForLedgerMutation(actor, "expire_reservation")
	if err != nil {
		return err
	}
	return s.withTx(WithDBActor(ctx, writeActor), pgx.TxOptions{IsoLevel: pgx.ReadCommitted}, func(ctx context.Context, q *db.Queries) error {
		rRow, err := q.LockWalletReservationByID(ctx, reservationID)
		if err != nil {
			return err
		}
		if rRow.Status != "PENDING" || time.Now().UTC().Before(rRow.ExpiresAt) {
			return nil
		}
		wallets, err := lockWalletsMap(ctx, q, []uuid.UUID{rRow.SourceWalletID})
		if err != nil {
			return err
		}
		src := wallets[rRow.SourceWalletID]
		if src.ReservedBalance < rRow.Amount {
			return domain.ErrInsufficientFunds
		}
		newAvail, err := domain.SafeAdd(src.AvailableBalance, rRow.Amount)
		if err != nil {
			return err
		}
		newRes, err := domain.SafeSub(src.ReservedBalance, rRow.Amount)
		if err != nil {
			return err
		}
		src.AvailableBalance = newAvail
		src.ReservedBalance = newRes
		wallets[src.ID] = src
		if err := updateWalletsBatch(ctx, q, []uuid.UUID{src.ID}, wallets); err != nil {
			return err
		}
		expRow, err := q.MarkReservationExpired(ctx, rRow.ID)
		if err != nil {
			return err
		}
		dto := reservationToDTO(expRow)
		return insertOutboxAndAudit(ctx, q, outboxAuditInput{
			AggregateType: "wallet_reservation",
			AggregateID:   dto.ID,
			EventType:     "wallet.reservation.expired",
			Payload:       dto,
			Actor:         actor,
			Action:        "wallet.reservation.expired",
			EntityType:    "wallet_reservation",
			EntityID:      dto.ID.String(),
			BeforeState:   reservationToDTO(rRow),
			AfterState:    dto,
			Metadata:      map[string]any{"expired_on_late_capture": true},
		})
	})
}

// PruneExpiredIdempotencyKeys remove em lotes limitados apenas chaves de idempotência expiradas, sem tocar em tabelas imutáveis do ledger.
func (s *Service) PruneExpiredIdempotencyKeys(ctx context.Context, limit int32) (int64, error) {
	if limit <= 0 {
		limit = 500
	}
	if limit > 5000 {
		limit = 5000
	}
	var n int64
	err := s.withTx(WithDBActor(ctx, Actor{Type: "service", ID: "idempotency-pruner"}), pgx.TxOptions{IsoLevel: pgx.ReadCommitted}, func(ctx context.Context, q *db.Queries) error {
		var pErr error
		n, pErr = q.PruneExpiredIdempotencyKeys(ctx, limit)
		return pErr
	})
	if err == nil && n > 0 {
		s.tel.ObserveIdempotencyPruned(ctx, n)
	}
	return n, err
}

func (s *Service) ReverseTransaction(ctx context.Context, req ReverseTransactionRequest) (IdempotentResult[TransactionDTO], error) {
	ctx, finish := s.observe(ctx, "reverse_transaction")
	var retErr error
	defer func() { finish(retErr) }()

	if req.TransactionID == uuid.Nil {
		retErr = fmt.Errorf("%w: transaction_id required", domain.ErrInvalidInput)
		return IdempotentResult[TransactionDTO]{}, retErr
	}

	meta := normalizeMetadata(req.Metadata)
	actor := normalizeActor(req.Actor)
	canonical := struct {
		TransactionID uuid.UUID      `json:"transaction_id"`
		Reason        string         `json:"reason"`
		Metadata      map[string]any `json:"metadata"`
	}{req.TransactionID, strings.TrimSpace(req.Reason), meta}

	writeActor, err := writeActorForLedgerMutation(actor, "reverse_transaction")
	if err != nil {
		retErr = err
		return IdempotentResult[TransactionDTO]{}, retErr
	}

	res, err := executeIdempotent(WithDBActor(ctx, writeActor), s, "reverse_transaction", req.IdempotencyKey, canonical, 201, func(ctx context.Context, q *db.Queries) (TransactionDTO, uuid.UUID, error) {
		origTx, err := q.GetLedgerTransactionByID(ctx, req.TransactionID)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return TransactionDTO{}, uuid.Nil, domain.ErrTransactionNotFound
			}
			return TransactionDTO{}, uuid.Nil, err
		}

		if origTx.TransactionType == "REVERSAL" {
			return TransactionDTO{}, uuid.Nil, domain.ErrCannotReverseReversal
		}

		if _, err := q.GetReversalForTransaction(ctx, &origTx.ID); err == nil {
			return TransactionDTO{}, uuid.Nil, domain.ErrAlreadyReversed
		} else if !errors.Is(err, pgx.ErrNoRows) {
			return TransactionDTO{}, uuid.Nil, err
		}

		origEntries, err := q.ListLedgerEntriesByTransaction(ctx, origTx.ID)
		if err != nil {
			return TransactionDTO{}, uuid.Nil, err
		}
		if len(origEntries) < 2 {
			return TransactionDTO{}, uuid.Nil, domain.ErrUnbalancedEntries
		}

		legs := make([]legSpec, 0, len(origEntries))
		for _, e := range origEntries {
			invDir, err := domain.InvertDirection(domain.EntryDirection(e.Direction))
			if err != nil {
				return TransactionDTO{}, uuid.Nil, err
			}
			legs = append(legs, legSpec{
				WalletID:  e.WalletID,
				Direction: invDir,
				Amount:    e.Amount,
			})
		}

		dto, err := postDoubleEntry(ctx, q, doubleEntryInput{
			TransactionType:       "REVERSAL",
			ReferenceID:           fmt.Sprintf("reversal:%s", origTx.ReferenceID),
			IdempotencyKey:        req.IdempotencyKey,
			ReversedTransactionID: &origTx.ID,
			Description:           canonical.Reason,
			Metadata:              meta,
			Actor:                 actor,
			Legs:                  legs,
		})
		if err != nil {
			return TransactionDTO{}, uuid.Nil, err
		}
		return dto, dto.ID, nil
	})
	retErr = err
	return res, err
}

func (s *Service) GetWallet(ctx context.Context, walletID uuid.UUID) (WalletDTO, error) {
	return s.GetWalletForActor(ctx, walletID, Actor{Type: "admin", ID: "internal"})
}

func (s *Service) GetWalletForActor(ctx context.Context, walletID uuid.UUID, actor Actor) (WalletDTO, error) {
	ctx, finish := s.observe(ctx, "get_wallet")
	var retErr error
	defer func() { finish(retErr) }()

	// Saldo é sempre lido autoritativamente do PostgreSQL sob contexto RLS transacional do ator.
	var w db.GetWalletWithAccountByIDRow
	err := s.withActorReadTx(ctx, normalizeActor(actor), func(ctx context.Context, q *db.Queries) error {
		var qErr error
		w, qErr = q.GetWalletWithAccountByID(ctx, walletID)
		return qErr
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			retErr = domain.ErrWalletNotFound
			return WalletDTO{}, retErr
		}
		retErr = err
		return WalletDTO{}, err
	}
	dto := walletLockToDTO(db.LockWalletsByIDsRow(w))
	s.cacheWalletOwner(dto.ID, dto.OwnerID)
	if err := authorizeOwner(normalizeActor(actor), dto.OwnerID); err != nil {
		retErr = err
		return WalletDTO{}, retErr
	}
	if s.cache != nil {
		s.cache.SetWalletMetadata(ctx, cache.WalletMetadata{
			ID:          dto.ID,
			AccountID:   dto.AccountID,
			OwnerID:     dto.OwnerID,
			OwnerType:   dto.OwnerType,
			Currency:    dto.Currency,
			AccountType: w.AccountType,
			Status:      dto.Status,
		})
	}
	return dto, nil
}

func (s *Service) GetWalletByOwner(ctx context.Context, ownerID, currency string) (WalletDTO, error) {
	return s.GetWalletByOwnerForActor(ctx, ownerID, currency, Actor{Type: "admin", ID: "internal"})
}

func (s *Service) GetWalletByOwnerForActor(ctx context.Context, ownerID, currency string, actor Actor) (WalletDTO, error) {
	trimmedOwner := strings.TrimSpace(ownerID)
	if err := authorizeOwner(normalizeActor(actor), trimmedOwner); err != nil {
		return WalletDTO{}, err
	}
	var w db.GetWalletWithAccountByOwnerRow
	err := s.withActorReadTx(ctx, normalizeActor(actor), func(ctx context.Context, q *db.Queries) error {
		var qErr error
		w, qErr = q.GetWalletWithAccountByOwner(ctx, db.GetWalletWithAccountByOwnerParams{
			OwnerID:  trimmedOwner,
			Currency: normalizeCurrency(currency),
		})
		return qErr
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return WalletDTO{}, domain.ErrWalletNotFound
		}
		return WalletDTO{}, err
	}
	dto := walletLockToDTO(db.LockWalletsByIDsRow(w))
	s.cacheWalletOwner(dto.ID, dto.OwnerID)
	return dto, nil
}

func (s *Service) authorizeReservationSource(ctx context.Context, reservationID uuid.UUID, actor Actor) error {
	if actor.Type != "player" {
		return nil
	}
	r, err := s.GetReservation(ctx, reservationID)
	if err != nil {
		return err
	}
	_, err = s.GetWalletForActor(ctx, r.SourceWalletID, actor)
	return err
}

func (s *Service) GetTransaction(ctx context.Context, txID uuid.UUID) (TransactionDTO, error) {
	return s.GetTransactionForActor(ctx, txID, Actor{Type: "admin", ID: "internal"})
}

func (s *Service) GetTransactionForActor(ctx context.Context, txID uuid.UUID, actor Actor) (TransactionDTO, error) {
	normActor := normalizeActor(actor)
	var (
		txRow   db.LedgerTransaction
		entries []db.LedgerEntry
	)
	err := s.withActorReadTx(ctx, normActor, func(ctx context.Context, q *db.Queries) error {
		var qErr error
		txRow, qErr = q.GetLedgerTransactionByID(ctx, txID)
		if qErr != nil {
			return qErr
		}
		entries, qErr = q.ListLedgerEntriesByTransaction(ctx, txID)
		return qErr
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return TransactionDTO{}, domain.ErrTransactionNotFound
		}
		return TransactionDTO{}, err
	}
	dto := transactionToDTO(txRow, entries)
	if normActor.Type == "player" {
		seen := make(map[uuid.UUID]struct{}, len(dto.Entries))
		authorized := false
		for _, e := range dto.Entries {
			if _, ok := seen[e.WalletID]; ok {
				continue
			}
			seen[e.WalletID] = struct{}{}
			if _, err := s.GetWalletForActor(ctx, e.WalletID, normActor); err == nil {
				authorized = true
				break
			}
		}
		if !authorized {
			return TransactionDTO{}, domain.ErrUnauthorizedOwnership
		}
	}
	return dto, nil
}

func (s *Service) GetReservation(ctx context.Context, reservationID uuid.UUID) (ReservationDTO, error) {
	return s.GetReservationForActor(ctx, reservationID, Actor{Type: "admin", ID: "internal"})
}

func (s *Service) GetReservationForActor(ctx context.Context, reservationID uuid.UUID, actor Actor) (ReservationDTO, error) {
	normActor := normalizeActor(actor)
	var row db.WalletReservation
	err := s.withActorReadTx(ctx, normActor, func(ctx context.Context, q *db.Queries) error {
		var qErr error
		row, qErr = q.GetWalletReservationByID(ctx, reservationID)
		return qErr
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ReservationDTO{}, domain.ErrReservationNotFound
		}
		return ReservationDTO{}, err
	}
	dto := reservationToDTO(row)
	if normActor.Type == "player" {
		if _, err := s.GetWalletForActor(ctx, dto.SourceWalletID, normActor); err != nil {
			if _, dstErr := s.GetWalletForActor(ctx, dto.DestinationWalletID, normActor); dstErr != nil {
				return ReservationDTO{}, domain.ErrUnauthorizedOwnership
			}
		}
	}
	return dto, nil
}

func (s *Service) ListWalletEntries(ctx context.Context, walletID uuid.UUID, cursor *int64, limit int32) (EntryHistoryPage, error) {
	return s.ListWalletEntriesForActor(ctx, walletID, cursor, limit, Actor{Type: "admin", ID: "internal"})
}

func (s *Service) ListWalletEntriesForActor(ctx context.Context, walletID uuid.UUID, cursor *int64, limit int32, actor Actor) (EntryHistoryPage, error) {
	if _, err := s.GetWalletForActor(ctx, walletID, actor); err != nil {
		return EntryHistoryPage{}, err
	}
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	fetchLimit := limit + 1

	var items []WalletHistoryItem
	if cursor == nil {
		var rows []db.ListWalletEntriesFirstPageRow
		err := s.withActorReadTx(ctx, normalizeActor(actor), func(ctx context.Context, q *db.Queries) error {
			var qErr error
			rows, qErr = q.ListWalletEntriesFirstPage(ctx, db.ListWalletEntriesFirstPageParams{
				WalletID: walletID,
				Limit:    fetchLimit,
			})
			return qErr
		})
		if err != nil {
			return EntryHistoryPage{}, err
		}
		for _, r := range rows {
			items = append(items, WalletHistoryItem{
				ID:              r.ID,
				EntryUID:        r.EntryUid,
				TransactionID:   r.TransactionID,
				TransactionType: r.TransactionType,
				ReferenceID:     r.ReferenceID,
				Description:     r.Description,
				Direction:       r.Direction,
				Amount:          r.Amount,
				Currency:        r.Currency,
				BalanceAfter:    r.BalanceAfter,
				CreatedAt:       r.CreatedAt,
			})
		}
	} else {
		var rows []db.ListWalletEntriesBeforeCursorRow
		err := s.withActorReadTx(ctx, normalizeActor(actor), func(ctx context.Context, q *db.Queries) error {
			var qErr error
			rows, qErr = q.ListWalletEntriesBeforeCursor(ctx, db.ListWalletEntriesBeforeCursorParams{
				WalletID: walletID,
				ID:       *cursor,
				Limit:    fetchLimit,
			})
			return qErr
		})
		if err != nil {
			return EntryHistoryPage{}, err
		}
		for _, r := range rows {
			items = append(items, WalletHistoryItem{
				ID:              r.ID,
				EntryUID:        r.EntryUid,
				TransactionID:   r.TransactionID,
				TransactionType: r.TransactionType,
				ReferenceID:     r.ReferenceID,
				Description:     r.Description,
				Direction:       r.Direction,
				Amount:          r.Amount,
				Currency:        r.Currency,
				BalanceAfter:    r.BalanceAfter,
				CreatedAt:       r.CreatedAt,
			})
		}
	}

	page := EntryHistoryPage{Items: items}
	if len(items) > int(limit) {
		page.HasMore = true
		page.Items = items[:limit]
		lastID := page.Items[len(page.Items)-1].ID
		page.NextCursor = &lastID
	}
	if page.Items == nil {
		page.Items = []WalletHistoryItem{}
	}
	return page, nil
}

func (s *Service) ListAuditEvents(ctx context.Context, entityID string, limit int32) ([]AuditEventDTO, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	var rows []db.AuditEvent
	err := s.withActorReadTx(ctx, Actor{Type: "auditor", ID: "audit-reader"}, func(ctx context.Context, q *db.Queries) error {
		var qErr error
		if strings.TrimSpace(entityID) != "" {
			rows, qErr = q.ListAuditEventsByEntity(ctx, db.ListAuditEventsByEntityParams{
				EntityID: strings.TrimSpace(entityID),
				Limit:    limit,
			})
		} else {
			rows, qErr = q.ListRecentAuditEvents(ctx, limit)
		}
		return qErr
	})
	if err != nil {
		return nil, err
	}
	out := make([]AuditEventDTO, 0, len(rows))
	for _, r := range rows {
		out = append(out, AuditEventDTO{
			ID:             r.ID,
			EventUID:       r.EventUid,
			ActorType:      r.ActorType,
			ActorID:        r.ActorID,
			Action:         r.Action,
			EntityType:     r.EntityType,
			EntityID:       r.EntityID,
			IdempotencyKey: r.IdempotencyKey,
			TraceID:        r.TraceID,
			BeforeState:    r.BeforeState,
			AfterState:     r.AfterState,
			Metadata:       r.Metadata,
			CreatedAt:      r.CreatedAt,
		})
	}
	return out, nil
}

func (s *Service) ListOutboxEvents(ctx context.Context, limit int32) ([]OutboxEventDTO, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	var rows []db.OutboxEvent
	err := s.withActorReadTx(ctx, Actor{Type: "service", ID: "outbox-reader"}, func(ctx context.Context, q *db.Queries) error {
		var qErr error
		rows, qErr = q.ListRecentOutboxEvents(ctx, limit)
		return qErr
	})
	if err != nil {
		return nil, err
	}
	out := make([]OutboxEventDTO, 0, len(rows))
	for _, r := range rows {
		out = append(out, outboxToDTO(r))
	}
	return out, nil
}

// --- Helpers internos compartilhados (sem duplicação) ---

type legSpec struct {
	WalletID  uuid.UUID
	Direction domain.EntryDirection
	Amount    int64
}

type doubleEntryInput struct {
	TransactionType       string
	ExpectedCurrency      string
	ReferenceID           string
	IdempotencyKey        string
	ReversedTransactionID *uuid.UUID
	Description           string
	Metadata              map[string]any
	Actor                 Actor
	Legs                  []legSpec
}

func postDoubleEntry(ctx context.Context, q *db.Queries, in doubleEntryInput) (TransactionDTO, error) {
	walletIDs := make([]uuid.UUID, 0, len(in.Legs))
	for _, l := range in.Legs {
		walletIDs = append(walletIDs, l.WalletID)
	}

	wallets, err := lockWalletsMap(ctx, q, walletIDs)
	if err != nil {
		return TransactionDTO{}, err
	}

	currency := in.ExpectedCurrency
	entriesSpec := make([]domain.EntrySpec, 0, len(in.Legs))
	for _, l := range in.Legs {
		w := wallets[l.WalletID]
		if currency == "" {
			currency = w.Currency
		}
		if err := validateActiveWallet(w, currency); err != nil {
			return TransactionDTO{}, err
		}
		if in.TransactionType == "TRANSFER" {
			if w.OwnerID == SystemMintOwnerID {
				return TransactionDTO{}, domain.ErrSystemAccountForbidden
			}
			if in.Actor.Type == "payout_service" {
				if l.Direction == domain.DirectionDebit && w.OwnerID != SystemHouseOwnerID {
					return TransactionDTO{}, domain.ErrUnauthorizedOwnership
				}
				if l.Direction == domain.DirectionCredit && w.OwnerType != string(domain.OwnerPlayer) {
					return TransactionDTO{}, domain.ErrUnauthorizedOwnership
				}
			} else {
				if l.Direction == domain.DirectionDebit && w.OwnerType == string(domain.OwnerSystem) && in.Actor.Type != "admin" {
					return TransactionDTO{}, domain.ErrSystemAccountForbidden
				}
				if l.Direction == domain.DirectionDebit {
					if err := authorizeOwner(in.Actor, w.OwnerID); err != nil {
						return TransactionDTO{}, err
					}
				}
			}
		}
		entriesSpec = append(entriesSpec, domain.EntrySpec{
			AccountID:   w.AccountID,
			AccountType: domain.AccountType(w.AccountType),
			WalletID:    w.ID,
			Direction:   l.Direction,
			Amount:      l.Amount,
			Currency:    w.Currency,
		})
	}

	if err := domain.ValidateBalancedEntries(entriesSpec); err != nil {
		return TransactionDTO{}, err
	}

	beforeSnapshots := make(map[uuid.UUID]WalletDTO, len(wallets))
	for id, w := range wallets {
		beforeSnapshots[id] = walletLockToDTO(w)
	}

	// Atualiza os saldos das carteiras na ordem determinística do UUID e guarda balance_after por lançamento.
	balanceAfterEntry := make([]int64, len(entriesSpec))
	for i, es := range entriesSpec {
		w := wallets[es.WalletID]
		delta, err := domain.SignedDelta(es.AccountType, es.Direction, es.Amount)
		if err != nil {
			return TransactionDTO{}, err
		}
		newAvail, err := domain.SafeAdd(w.AvailableBalance, delta)
		if err != nil {
			return TransactionDTO{}, err
		}
		if (w.OwnerType == string(domain.OwnerPlayer) || !w.AllowNegative) && newAvail < 0 {
			return TransactionDTO{}, domain.ErrInsufficientFunds
		}
		w.AvailableBalance = newAvail
		w.PostedBalance, err = domain.SafeAdd(newAvail, w.ReservedBalance)
		if err != nil {
			return TransactionDTO{}, err
		}
		wallets[w.ID] = w
		balanceAfterEntry[i] = w.PostedBalance
	}

	if err := updateWalletsBatch(ctx, q, walletIDs, wallets); err != nil {
		return TransactionDTO{}, err
	}

	txMetaBytes, err := marshalJSONStrict(in.Metadata)
	if err != nil {
		return TransactionDTO{}, err
	}
	txRow, err := q.InsertLedgerTransaction(ctx, db.InsertLedgerTransactionParams{
		ID:                    uuid.New(),
		TransactionType:       in.TransactionType,
		ReferenceID:           in.ReferenceID,
		IdempotencyKey:        in.IdempotencyKey,
		ReversedTransactionID: in.ReversedTransactionID,
		Description:           in.Description,
		Metadata:              txMetaBytes,
	})
	if err != nil {
		return TransactionDTO{}, err
	}

	insertedEntries, err := insertEntriesBatch(ctx, q, txRow.ID, entriesSpec, balanceAfterEntry)
	if err != nil {
		return TransactionDTO{}, err
	}

	dto := transactionToDTO(txRow, insertedEntries)
	dtoBytes, err := marshalJSONStrict(dto)
	if err != nil {
		return TransactionDTO{}, err
	}
	if err := insertOutboxAndAudit(ctx, q, outboxAuditInput{
		AggregateType:  "ledger_transaction",
		AggregateID:    dto.ID,
		EventType:      "ledger.transaction.posted",
		Payload:        dto,
		PayloadJSON:    dtoBytes,
		Actor:          in.Actor,
		Action:         "ledger.transaction." + strings.ToLower(in.TransactionType),
		EntityType:     "ledger_transaction",
		EntityID:       dto.ID.String(),
		IdempotencyKey: in.IdempotencyKey,
		BeforeState:    beforeSnapshots,
		AfterState:     dto,
		AfterStateJSON: dtoBytes,
		Metadata:       in.Metadata,
		MetadataJSON:   txMetaBytes,
	}); err != nil {
		return TransactionDTO{}, err
	}

	return dto, nil
}

func lockWalletsMap(ctx context.Context, q *db.Queries, ids []uuid.UUID) (map[uuid.UUID]db.LockWalletsByIDsRow, error) {
	unique := sortedUniqueUUIDs(ids)
	rows, err := q.LockWalletsByIDs(ctx, unique)
	if err != nil {
		return nil, err
	}
	if len(rows) != len(unique) {
		return nil, domain.ErrWalletNotFound
	}
	res := make(map[uuid.UUID]db.LockWalletsByIDsRow, len(rows))
	for _, r := range rows {
		res[r.ID] = r
	}
	return res, nil
}

func sortedUniqueUUIDs(ids []uuid.UUID) []uuid.UUID {
	if len(ids) == 0 {
		return nil
	}
	unique := make([]uuid.UUID, len(ids))
	copy(unique, ids)
	// bytes.Compare em [16]byte equivale exatamente à ordem UUID do PostgreSQL sem alocar strings.
	slices.SortFunc(unique, func(a, b uuid.UUID) int {
		return bytes.Compare(a[:], b[:])
	})
	return slices.Compact(unique)
}

func validateActiveWallet(w db.LockWalletsByIDsRow, expectedCurrency string) error {
	if w.Status != "ACTIVE" || w.AccountStatus != "ACTIVE" {
		return domain.ErrAccountFrozen
	}
	if expectedCurrency != "" && w.Currency != expectedCurrency {
		return domain.ErrCurrencyMismatch
	}
	return nil
}

type outboxAuditInput struct {
	AggregateType  string
	AggregateID    uuid.UUID
	EventType      string
	Payload        any
	PayloadJSON    []byte
	Actor          Actor
	Action         string
	EntityType     string
	EntityID       string
	IdempotencyKey string
	BeforeState    any
	AfterState     any
	AfterStateJSON []byte
	Metadata       map[string]any
	MetadataJSON   []byte
}

func insertOutboxEvent(ctx context.Context, q *db.Queries, aggregateType string, aggregateID uuid.UUID, eventType string, payload any, preEncodedPayload ...[]byte) error {
	var payloadBytes []byte
	if len(preEncodedPayload) > 0 && len(preEncodedPayload[0]) > 0 {
		payloadBytes = preEncodedPayload[0]
	} else {
		var err error
		payloadBytes, err = marshalJSONStrict(payload)
		if err != nil {
			return err
		}
	}

	headers := telemetry.InjectHeaders(ctx)
	headersBytes := emptyJSONBytes
	if len(headers) > 0 {
		var err error
		headersBytes, err = marshalJSONStrict(headers)
		if err != nil {
			return err
		}
	}

	return q.InsertOutboxEventExec(ctx, db.InsertOutboxEventExecParams{
		EventUid:      uuid.New(),
		AggregateType: aggregateType,
		AggregateID:   aggregateID,
		EventType:     eventType,
		Payload:       payloadBytes,
		Headers:       headersBytes,
	})
}

func updateWalletsBatch(ctx context.Context, q *db.Queries, ids []uuid.UUID, wallets map[uuid.UUID]db.LockWalletsByIDsRow) error {
	ordered := sortedUniqueUUIDs(ids)
	params := make([]db.UpdateWalletBalancesBatchParams, 0, len(ordered))
	for _, id := range ordered {
		w := wallets[id]
		params = append(params, db.UpdateWalletBalancesBatchParams{
			ID:               w.ID,
			AvailableBalance: w.AvailableBalance,
			ReservedBalance:  w.ReservedBalance,
		})
	}
	var batchErr error
	br := q.UpdateWalletBalancesBatch(ctx, params)
	br.QueryRow(func(_ int, row db.UpdateWalletBalancesBatchRow, err error) {
		if err != nil && batchErr == nil {
			batchErr = err
			return
		}
		if err == nil {
			w := wallets[row.ID]
			w.Version = row.Version
			w.PostedBalance = row.PostedBalance
			wallets[row.ID] = w
		}
	})
	return batchErr
}

func insertEntriesBatch(ctx context.Context, q *db.Queries, txID uuid.UUID, specs []domain.EntrySpec, balanceAfter []int64) ([]db.LedgerEntry, error) {
	params := make([]db.InsertLedgerEntryBatchParams, 0, len(specs))
	for i, es := range specs {
		params = append(params, db.InsertLedgerEntryBatchParams{
			EntryUid:      uuid.New(),
			TransactionID: txID,
			AccountID:     es.AccountID,
			WalletID:      es.WalletID,
			Direction:     string(es.Direction),
			Amount:        es.Amount,
			Currency:      es.Currency,
			BalanceAfter:  balanceAfter[i],
		})
	}
	inserted := make([]db.LedgerEntry, 0, len(specs))
	var batchErr error
	br := q.InsertLedgerEntryBatch(ctx, params)
	br.QueryRow(func(_ int, row db.LedgerEntry, err error) {
		if err != nil && batchErr == nil {
			batchErr = err
			return
		}
		if err == nil {
			inserted = append(inserted, row)
		}
	})
	if batchErr != nil {
		return nil, batchErr
	}
	return inserted, nil
}

func insertOutboxAndAudit(ctx context.Context, q *db.Queries, in outboxAuditInput) error {
	payloadBytes := in.PayloadJSON
	if len(payloadBytes) == 0 {
		var err error
		payloadBytes, err = marshalJSONStrict(in.Payload)
		if err != nil {
			return err
		}
	}
	headers := telemetry.InjectHeaders(ctx)
	headersBytes := emptyJSONBytes
	if len(headers) > 0 {
		var err error
		headersBytes, err = marshalJSONStrict(headers)
		if err != nil {
			return err
		}
	}

	var beforeBytes []byte
	if in.BeforeState != nil {
		var err error
		beforeBytes, err = marshalJSONStrict(in.BeforeState)
		if err != nil {
			return err
		}
	}

	afterBytes := in.AfterStateJSON
	if len(afterBytes) == 0 {
		var err error
		afterBytes, err = marshalJSONStrict(in.AfterState)
		if err != nil {
			return err
		}
	}
	metaBytes := in.MetadataJSON
	if len(metaBytes) == 0 {
		if len(in.Metadata) == 0 {
			metaBytes = emptyJSONBytes
		} else {
			var err error
			metaBytes, err = marshalJSONStrict(in.Metadata)
			if err != nil {
				return err
			}
		}
	}

	traceID := ""
	if sc := trace.SpanFromContext(ctx).SpanContext(); sc.IsValid() {
		traceID = sc.TraceID().String()
	}

	return q.InsertOutboxAndAuditBatch(ctx, db.InsertOutboxEventExecParams{
		EventUid:      uuid.New(),
		AggregateType: in.AggregateType,
		AggregateID:   in.AggregateID,
		EventType:     in.EventType,
		Payload:       payloadBytes,
		Headers:       headersBytes,
	}, db.InsertAuditEventExecParams{
		EventUid:       uuid.New(),
		ActorType:      in.Actor.Type,
		ActorID:        in.Actor.ID,
		Action:         in.Action,
		EntityType:     in.EntityType,
		EntityID:       in.EntityID,
		IdempotencyKey: in.IdempotencyKey,
		TraceID:        traceID,
		BeforeState:    beforeBytes,
		AfterState:     afterBytes,
		Metadata:       metaBytes,
	})
}

func normalizeCurrency(c string) string {
	c = strings.TrimSpace(strings.ToUpper(c))
	if c == "" {
		return domain.DefaultCurrency
	}
	return c
}

func normalizeMetadata(m map[string]any) map[string]any {
	if m == nil {
		return map[string]any{}
	}
	return m
}

func marshalJSONStrict(v any) ([]byte, error) {
	if v == nil {
		return []byte("{}"), nil
	}
	b, err := json.Marshal(v)
	if err != nil {
		return nil, fmt.Errorf("%w: marshal json: %v", domain.ErrInvalidInput, err)
	}
	return b, nil
}

func walletToDTO(w db.Wallet) WalletDTO {
	return WalletDTO{
		ID:               w.ID,
		AccountID:        w.AccountID,
		OwnerID:          w.OwnerID,
		OwnerType:        w.OwnerType,
		Currency:         w.Currency,
		AvailableBalance: w.AvailableBalance,
		ReservedBalance:  w.ReservedBalance,
		PostedBalance:    w.PostedBalance,
		Version:          w.Version,
		Status:           w.Status,
		CreatedAt:        w.CreatedAt,
		UpdatedAt:        w.UpdatedAt,
	}
}

func walletLockToDTO(w db.LockWalletsByIDsRow) WalletDTO {
	return WalletDTO{
		ID:               w.ID,
		AccountID:        w.AccountID,
		OwnerID:          w.OwnerID,
		OwnerType:        w.OwnerType,
		Currency:         w.Currency,
		AvailableBalance: w.AvailableBalance,
		ReservedBalance:  w.ReservedBalance,
		PostedBalance:    w.PostedBalance,
		Version:          w.Version,
		Status:           w.Status,
		CreatedAt:        w.CreatedAt,
		UpdatedAt:        w.UpdatedAt,
	}
}

func transactionToDTO(tx db.LedgerTransaction, entries []db.LedgerEntry) TransactionDTO {
	entryDTOs := make([]EntryDTO, 0, len(entries))
	for _, e := range entries {
		entryDTOs = append(entryDTOs, EntryDTO{
			ID:            e.ID,
			EntryUID:      e.EntryUid,
			TransactionID: e.TransactionID,
			AccountID:     e.AccountID,
			WalletID:      e.WalletID,
			Direction:     e.Direction,
			Amount:        e.Amount,
			Currency:      e.Currency,
			BalanceAfter:  e.BalanceAfter,
			CreatedAt:     e.CreatedAt,
		})
	}
	return TransactionDTO{
		ID:                    tx.ID,
		TransactionType:       tx.TransactionType,
		ReferenceID:           tx.ReferenceID,
		IdempotencyKey:        tx.IdempotencyKey,
		ReversedTransactionID: tx.ReversedTransactionID,
		Description:           tx.Description,
		Metadata:              tx.Metadata,
		CreatedAt:             tx.CreatedAt,
		Entries:               entryDTOs,
	}
}

func reservationToDTO(r db.WalletReservation) ReservationDTO {
	return ReservationDTO{
		ID:                  r.ID,
		SourceWalletID:      r.SourceWalletID,
		DestinationWalletID: r.DestinationWalletID,
		Amount:              r.Amount,
		CapturedAmount:      r.CapturedAmount,
		Currency:            r.Currency,
		Status:              r.Status,
		ReferenceID:         r.ReferenceID,
		IdempotencyKey:      r.IdempotencyKey,
		LedgerTransactionID: r.LedgerTransactionID,
		ExpiresAt:           r.ExpiresAt,
		ResolvedAt:          r.ResolvedAt,
		Metadata:            r.Metadata,
		CreatedAt:           r.CreatedAt,
		UpdatedAt:           r.UpdatedAt,
	}
}

func outboxToDTO(r db.OutboxEvent) OutboxEventDTO {
	return OutboxEventDTO{
		ID:            r.ID,
		EventUID:      r.EventUid,
		AggregateType: r.AggregateType,
		AggregateID:   r.AggregateID,
		EventType:     r.EventType,
		Payload:       r.Payload,
		Headers:       r.Headers,
		Status:        r.Status,
		Attempts:      r.Attempts,
		NextAttemptAt: r.NextAttemptAt,
		PublishedAt:   r.PublishedAt,
		LastError:     r.LastError,
		CreatedAt:     r.CreatedAt,
	}
}
