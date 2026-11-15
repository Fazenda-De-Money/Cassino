package ledger

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	Currency            = "FCRED"
	SystemMintAccount   = "system:mint"
	SystemHouseAccount  = "system:house"
	PlayerAvailSuffix   = ":available"
	PlayerReserveSuffix = ":reserved"
)

var (
	ErrInvalidAmount            = errors.New("ledger: amount must be strictly positive")
	ErrInsufficientFunds        = errors.New("ledger: insufficient available balance")
	ErrIdempotencyRequired      = errors.New("ledger: idempotency key is required")
	ErrIdempotencyConflict      = errors.New("ledger: idempotency key reused with different payload")
	ErrReservationNotFound      = errors.New("ledger: reservation not found")
	ErrReservationNotActive     = errors.New("ledger: reservation already resolved")
	ErrReservationAlreadyExists = errors.New("ledger: reservation already exists for round_id")
	ErrReservationOwnerMismatch = errors.New("ledger: reservation owner or round_id mismatch")
	ErrInvalidOwner             = errors.New("ledger: invalid player owner id")
	ErrOverflow                 = errors.New("ledger: integer overflow")
)

// Entry representa um lançamento contábil de partidas dobradas (signed delta).
type Entry struct {
	Account string `json:"account"`
	Delta   int64  `json:"delta"`
}

// JournalEntry registra uma transação balanceada (soma de deltas == 0).
type JournalEntry struct {
	Seq            uint64  `json:"seq"`
	IdempotencyKey string  `json:"idempotency_key"`
	PayloadHash    string  `json:"payload_hash"`
	TxType         string  `json:"tx_type"`
	ReferenceID    string  `json:"reference_id"`
	Currency       string  `json:"currency"`
	Entries        []Entry `json:"entries"`
	CreatedAtUTC   string  `json:"created_at_utc"`
}

type reservation struct {
	ID       string
	PlayerID string
	RoundID  string
	Amount   int64
	Status   string // PENDING | CAPTURED | RELEASED
}

// Ledger implementa um livro-razão de partidas dobradas em memória compatível com os invariantes da Missão 01 (FCRED).
type Ledger struct {
	mu           sync.Mutex
	balances     map[string]int64
	journal      []JournalEntry
	idempotency  map[string]JournalEntry
	reservations map[string]*reservation
	acctCache    map[string][2]string
	nextSeq      uint64
}

// New cria um ledger double-entry vazio.
func New() *Ledger {
	return &Ledger{
		balances:     make(map[string]int64),
		idempotency:  make(map[string]JournalEntry),
		reservations: make(map[string]*reservation),
		acctCache:    make(map[string][2]string),
	}
}

func (l *Ledger) playerAccountsLocked(playerID string) (avail, reserved string) {
	if pair, ok := l.acctCache[playerID]; ok {
		return pair[0], pair[1]
	}
	pair := [2]string{PlayerAvailableAccount(playerID), PlayerReservedAccount(playerID)}
	l.acctCache[playerID] = pair
	return pair[0], pair[1]
}

func PlayerAvailableAccount(playerID string) string { return "player:" + playerID + PlayerAvailSuffix }
func PlayerReservedAccount(playerID string) string  { return "player:" + playerID + PlayerReserveSuffix }

func validatePlayerID(playerID string) error {
	if playerID == "" || strings.TrimSpace(playerID) != playerID || strings.HasPrefix(playerID, "system:") {
		return ErrInvalidOwner
	}
	return nil
}

func safeAdd(a, b int64) (int64, error) {
	if b > 0 && a > math.MaxInt64-b {
		return 0, ErrOverflow
	}
	if b < 0 && a < math.MinInt64-b {
		return 0, ErrOverflow
	}
	return a + b, nil
}

var ledgerHashPool = sync.Pool{
	New: func() any {
		b := make([]byte, 0, 256)
		return &b
	},
}

func appendLedgerJSONASCII(dst []byte, s string) ([]byte, bool) {
	dst = append(dst, '"')
	for i := 0; i < len(s); i++ {
		c := s[i]
		if c < 0x20 || c >= 0x7f {
			return nil, false
		}
		switch c {
		case '"':
			dst = append(dst, '\\', '"')
		case '\\':
			dst = append(dst, '\\', '\\')
		case '<':
			dst = append(dst, `\u003c`...)
		case '>':
			dst = append(dst, `\u003e`...)
		case '&':
			dst = append(dst, `\u0026`...)
		default:
			dst = append(dst, c)
		}
	}
	return append(dst, '"'), true
}

func sha256HexLedger(data []byte) string {
	sum := sha256.Sum256(data)
	var out [64]byte
	hex.Encode(out[:], sum[:])
	return string(out[:])
}

func hashPayload(v any) string {
	raw, _ := json.Marshal(v)
	return sha256HexLedger(raw)
}

func hashReservePayload(playerID, roundID string, amount int64) string {
	bp := ledgerHashPool.Get().(*[]byte)
	b := (*bp)[:0]
	var ok bool
	b = append(b, `{"player_id":`...)
	if b, ok = appendLedgerJSONASCII(b, playerID); ok {
		b = append(b, `,"round_id":`...)
		if b, ok = appendLedgerJSONASCII(b, roundID); ok {
			b = append(b, `,"amount":`...)
			b = strconv.AppendInt(b, amount, 10)
			b = append(b, '}')
			res := sha256HexLedger(b)
			*bp = b
			ledgerHashPool.Put(bp)
			return res
		}
	}
	ledgerHashPool.Put(bp)
	return hashPayload(struct {
		PlayerID string `json:"player_id"`
		RoundID  string `json:"round_id"`
		Amount   int64  `json:"amount"`
	}{playerID, roundID, amount})
}

func hashSettlePayload(resID, playerID, roundID string, stake, payout int64) string {
	bp := ledgerHashPool.Get().(*[]byte)
	b := (*bp)[:0]
	var ok bool
	b = append(b, `{"res_id":`...)
	if b, ok = appendLedgerJSONASCII(b, resID); ok {
		b = append(b, `,"player_id":`...)
		if b, ok = appendLedgerJSONASCII(b, playerID); ok {
			b = append(b, `,"round_id":`...)
			if b, ok = appendLedgerJSONASCII(b, roundID); ok {
				b = append(b, `,"stake":`...)
				b = strconv.AppendInt(b, stake, 10)
				b = append(b, `,"payout":`...)
				b = strconv.AppendInt(b, payout, 10)
				b = append(b, '}')
				res := sha256HexLedger(b)
				*bp = b
				ledgerHashPool.Put(bp)
				return res
			}
		}
	}
	ledgerHashPool.Put(bp)
	return hashPayload(struct {
		ResID    string `json:"res_id"`
		PlayerID string `json:"player_id"`
		RoundID  string `json:"round_id"`
		Stake    int64  `json:"stake"`
		Payout   int64  `json:"payout"`
	}{resID, playerID, roundID, stake, payout})
}

func (l *Ledger) postLocked(idemKey, txType, refID, pHash string, entries []Entry) (JournalEntry, bool, error) {
	if idemKey == "" {
		return JournalEntry{}, false, ErrIdempotencyRequired
	}
	if existing, ok := l.idempotency[idemKey]; ok {
		if existing.PayloadHash != pHash || existing.TxType != txType {
			return JournalEntry{}, false, ErrIdempotencyConflict
		}
		return existing, true, nil
	}

	var sum int64
	for _, e := range entries {
		var err error
		sum, err = safeAdd(sum, e.Delta)
		if err != nil {
			return JournalEntry{}, false, err
		}
	}
	if sum != 0 {
		return JournalEntry{}, false, fmt.Errorf("ledger: unbalanced entries sum=%d", sum)
	}

	// Aplica atomicamente após validar overflow e não-negatividade de contas de jogador.
	if len(entries) <= 4 {
		type accVal struct {
			acc string
			val int64
		}
		var staged [4]accVal
		nStaged := 0
		for _, e := range entries {
			idx := -1
			for i := 0; i < nStaged && i < len(staged); i++ {
				if staged[i].acc == e.Account {
					idx = i
					break
				}
			}
			var cur int64
			if idx >= 0 && idx < len(staged) {
				cur = staged[idx].val
			} else {
				cur = l.balances[e.Account]
			}
			nv, err := safeAdd(cur, e.Delta)
			if err != nil {
				return JournalEntry{}, false, err
			}
			if e.Account != SystemMintAccount && e.Account != SystemHouseAccount && nv < 0 {
				return JournalEntry{}, false, ErrInsufficientFunds
			}
			if idx >= 0 && idx < len(staged) {
				staged[idx].val = nv
			} else if nStaged < len(staged) {
				staged[nStaged] = accVal{acc: e.Account, val: nv}
				nStaged++
			}
		}
		for i := 0; i < nStaged; i++ {
			l.balances[staged[i].acc] = staged[i].val
		}
	} else {
		nextVals := make(map[string]int64, len(entries))
		for _, e := range entries {
			cur, exists := nextVals[e.Account]
			if !exists {
				cur = l.balances[e.Account]
			}
			nv, err := safeAdd(cur, e.Delta)
			if err != nil {
				return JournalEntry{}, false, err
			}
			if e.Account != SystemMintAccount && e.Account != SystemHouseAccount && nv < 0 {
				return JournalEntry{}, false, ErrInsufficientFunds
			}
			nextVals[e.Account] = nv
		}
		for acc, val := range nextVals {
			l.balances[acc] = val
		}
	}

	l.nextSeq++
	je := JournalEntry{
		Seq:            l.nextSeq,
		IdempotencyKey: idemKey,
		PayloadHash:    pHash,
		TxType:         txType,
		ReferenceID:    refID,
		Currency:       Currency,
		Entries:        entries,
		CreatedAtUTC:   time.Now().UTC().Format(time.RFC3339Nano),
	}
	l.journal = append(l.journal, je)
	l.idempotency[idemKey] = je
	return je, false, nil
}

// GrantCredits emite créditos virtuais experimentais (system:mint -> destino) de forma idempotente.
func (l *Ledger) GrantCredits(idemKey, targetAccount, refID string, amount int64) (JournalEntry, bool, error) {
	if amount <= 0 {
		return JournalEntry{}, false, ErrInvalidAmount
	}
	l.mu.Lock()
	defer l.mu.Unlock()

	payload := struct {
		Target string `json:"target"`
		RefID  string `json:"ref_id"`
		Amount int64  `json:"amount"`
	}{targetAccount, refID, amount}

	return l.postLocked(idemKey, "GRANT", refID, hashPayload(payload), []Entry{
		{Account: SystemMintAccount, Delta: -amount},
		{Account: targetAccount, Delta: amount},
	})
}

// Reserve move créditos de available para reserved e retorna o ID determinístico da reserva.
func (l *Ledger) Reserve(idemKey, playerID, roundID string, amount int64) (string, bool, error) {
	if idemKey == "" {
		return "", false, ErrIdempotencyRequired
	}
	if err := validatePlayerID(playerID); err != nil {
		return "", false, err
	}
	if strings.TrimSpace(roundID) == "" {
		return "", false, ErrInvalidOwner
	}
	if amount <= 0 {
		return "", false, ErrInvalidAmount
	}
	l.mu.Lock()
	defer l.mu.Unlock()

	pHash := hashReservePayload(playerID, roundID, amount)
	resID := "res_" + roundID
	if existing, ok := l.idempotency[idemKey]; ok {
		if existing.PayloadHash != pHash || existing.TxType != "RESERVE" {
			return "", false, ErrIdempotencyConflict
		}
		return resID, true, nil
	}
	if _, exists := l.reservations[resID]; exists {
		return "", false, ErrReservationAlreadyExists
	}

	availAcc, resAcc := l.playerAccountsLocked(playerID)
	_, _, err := l.postLocked(idemKey, "RESERVE", roundID, pHash, []Entry{
		{Account: availAcc, Delta: -amount},
		{Account: resAcc, Delta: amount},
	})
	if err != nil {
		return "", false, err
	}
	l.reservations[resID] = &reservation{
		ID:       resID,
		PlayerID: playerID,
		RoundID:  roundID,
		Amount:   amount,
		Status:   "PENDING",
	}
	return resID, false, nil
}

// CancelReserve estorna uma reserva pendente de volta para available.
func (l *Ledger) CancelReserve(idemKey, resID, playerID, roundID string) (bool, error) {
	if idemKey == "" {
		return false, ErrIdempotencyRequired
	}
	if err := validatePlayerID(playerID); err != nil {
		return false, err
	}
	if resID == "" && roundID != "" {
		resID = "res_" + roundID
	}

	l.mu.Lock()
	defer l.mu.Unlock()

	payload := struct {
		ResID    string `json:"res_id"`
		PlayerID string `json:"player_id"`
		RoundID  string `json:"round_id"`
	}{resID, playerID, roundID}

	pHash := hashPayload(payload)
	if existing, ok := l.idempotency[idemKey]; ok {
		if existing.PayloadHash != pHash || existing.TxType != "RELEASE" {
			return false, ErrIdempotencyConflict
		}
		return true, nil
	}

	res, ok := l.reservations[resID]
	if !ok {
		return false, ErrReservationNotFound
	}
	if res.PlayerID != playerID || (roundID != "" && res.RoundID != roundID) {
		return false, ErrReservationOwnerMismatch
	}
	if res.Status != "PENDING" {
		return false, ErrReservationNotActive
	}

	_, _, err := l.postLocked(idemKey, "RELEASE", res.RoundID, pHash, []Entry{
		{Account: PlayerReservedAccount(res.PlayerID), Delta: -res.Amount},
		{Account: PlayerAvailableAccount(res.PlayerID), Delta: res.Amount},
	})
	if err != nil {
		return false, err
	}
	res.Status = "RELEASED"
	return false, nil
}

// Settle captura a reserva para a banca (system:house) e transfere o payout (se > 0) para o jogador atomicamente.
func (l *Ledger) Settle(idemKey, resID, playerID, roundID string, stake, payout int64) (JournalEntry, bool, error) {
	if idemKey == "" {
		return JournalEntry{}, false, ErrIdempotencyRequired
	}
	if err := validatePlayerID(playerID); err != nil {
		return JournalEntry{}, false, err
	}
	if stake <= 0 || payout < 0 {
		return JournalEntry{}, false, ErrInvalidAmount
	}
	l.mu.Lock()
	defer l.mu.Unlock()

	pHash := hashSettlePayload(resID, playerID, roundID, stake, payout)
	if existing, ok := l.idempotency[idemKey]; ok {
		if existing.PayloadHash != pHash || existing.TxType != "SETTLE" {
			return JournalEntry{}, false, ErrIdempotencyConflict
		}
		return existing, true, nil
	}

	res, ok := l.reservations[resID]
	if !ok {
		return JournalEntry{}, false, ErrReservationNotFound
	}
	if res.PlayerID != playerID || (roundID != "" && res.RoundID != roundID) {
		return JournalEntry{}, false, ErrReservationOwnerMismatch
	}
	if res.Status != "PENDING" {
		return JournalEntry{}, false, ErrReservationNotActive
	}
	if res.Amount != stake {
		return JournalEntry{}, false, fmt.Errorf("ledger: stake %d differs from reserved %d", stake, res.Amount)
	}

	availAcc, resAcc := l.playerAccountsLocked(playerID)
	var entries []Entry
	if payout > 0 {
		entries = []Entry{
			{Account: resAcc, Delta: -stake},
			{Account: SystemHouseAccount, Delta: stake},
			{Account: SystemHouseAccount, Delta: -payout},
			{Account: availAcc, Delta: payout},
		}
	} else {
		entries = []Entry{
			{Account: resAcc, Delta: -stake},
			{Account: SystemHouseAccount, Delta: stake},
		}
	}

	je, _, err := l.postLocked(idemKey, "SETTLE", roundID, pHash, entries)
	if err != nil {
		return JournalEntry{}, false, err
	}
	res.Status = "CAPTURED"
	return je, false, nil
}

// ReservationSnapshot expõe o estado atual de uma reserva no ledger em memória.
type ReservationSnapshot struct {
	ID       string
	PlayerID string
	RoundID  string
	Amount   int64
	Status   string
}

// GetReservation retorna o estado atual da reserva por ID.
func (l *Ledger) GetReservation(resID string) (ReservationSnapshot, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	res, ok := l.reservations[resID]
	if !ok {
		return ReservationSnapshot{}, ErrReservationNotFound
	}
	return ReservationSnapshot{
		ID:       res.ID,
		PlayerID: res.PlayerID,
		RoundID:  res.RoundID,
		Amount:   res.Amount,
		Status:   res.Status,
	}, nil
}

// Balance retorna o saldo disponível e reservado do jogador.
func (l *Ledger) Balance(playerID string) (available, reserved int64) {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.balances[PlayerAvailableAccount(playerID)], l.balances[PlayerReservedAccount(playerID)]
}

// AccountBalance retorna o saldo de qualquer conta (ex.: system:house, system:mint).
func (l *Ledger) AccountBalance(account string) int64 {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.balances[account]
}

// VerifyDoubleEntryInvariant verifica que soma global == 0, cada lançamento == 0 e contas de jogador >= 0.
func (l *Ledger) VerifyDoubleEntryInvariant() error {
	l.mu.Lock()
	defer l.mu.Unlock()

	var total int64
	for acc, bal := range l.balances {
		total += bal
		if acc != SystemMintAccount && acc != SystemHouseAccount && bal < 0 {
			return fmt.Errorf("ledger: negative player account %s balance %d", acc, bal)
		}
	}
	if total != 0 {
		return fmt.Errorf("ledger: global balance invariant broken, sum=%d", total)
	}
	for _, je := range l.journal {
		var s int64
		for _, e := range je.Entries {
			s += e.Delta
		}
		if s != 0 {
			return fmt.Errorf("ledger: unbalanced journal seq=%d sum=%d", je.Seq, s)
		}
	}
	return nil
}
