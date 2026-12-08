package engine

import (
	"errors"
	"math"
	"sync"
	"time"

	"core-zero/internal/model"
)

// Rodada crash ("Aviador Esmeralda"): a aposta é reservada e o nonce é comprometido na decolagem; o ponto de
// queda fica só na memória do motor e é rederivado do nonce após restart. O voo termina por cash-out manual,
// cash-out automático ou queda. Em todos os casos o outcome é avaliado pelo mesmo modelo puro e a liquidação
// reaproveita a saga existente (OUTCOME_GENERATED -> SETTLED).
const (
	// CrashCurveID identifica a curva pública: multiplicador = e^(CrashGrowthPerMs × ms), truncado em centésimos.
	CrashCurveID = "exp_v1"
	// CrashGrowthPerMs leva o voo a 2.00x em ~5,8 s, 10x em ~19,2 s e ao teto de 9600x em ~76,4 s
	// (bem abaixo do TTL de 300 s da reserva no Financial Core).
	CrashGrowthPerMs = 0.00012

	CrashResolutionManual = "MANUAL_CASHOUT"
	CrashResolutionAuto   = "AUTO_CASHOUT"
	CrashResolutionCrash  = "CRASHED"

	// CrashMaxAwait limita o long-poll abaixo do RequestTimeout padrão do servidor HTTP (10 s).
	CrashMaxAwait = 8 * time.Second
)

var (
	ErrRoundNotFound          = errors.New("engine: round not found")
	ErrRoundForbidden         = errors.New("engine: round belongs to another session or player")
	ErrNotCrashRound          = errors.New("engine: round is not a crash round")
	ErrCrashRoundInFlight     = errors.New("engine: session already has a crash round in flight")
	ErrCrashCashoutTooEarly   = errors.New("engine: cash-out is allowed only from 1.01x")
	ErrCrashFlightUnavailable = errors.New("engine: crash flight cannot be rebuilt from committed nonce")
)

// CrashBetRequest representa a decolagem de um voo crash (o frontend nunca informa resultado).
type CrashBetRequest struct {
	RoundID         string
	SessionID       string
	PlayerID        string
	SeedID          string
	Stake           int64
	AutoCashoutX100 int64 // 0 = sem cash-out automático
}

// CrashMultiplierX100At devolve o multiplicador exibido (centésimos, truncado) após elapsedMs de voo.
func CrashMultiplierX100At(elapsedMs int64) int64 {
	if elapsedMs <= 0 {
		return 100
	}
	v := 100 * math.Exp(CrashGrowthPerMs*float64(elapsedMs))
	if v >= float64(10*model.CrashMaxX100) {
		return 10 * model.CrashMaxX100
	}
	return int64(math.Floor(v))
}

// CrashMsToReach devolve o primeiro milissegundo de voo em que o multiplicador exibido atinge x100.
func CrashMsToReach(x100 int64) int64 {
	if x100 <= 100 {
		return 0
	}
	ms := int64(math.Ceil(math.Log(float64(x100)/100) / CrashGrowthPerMs))
	for ms > 0 && CrashMultiplierX100At(ms-1) >= x100 {
		ms--
	}
	for CrashMultiplierX100At(ms) < x100 {
		ms++
	}
	return ms
}

// CrashEndsAtMs devolve o instante da queda: o primeiro milissegundo cujo multiplicador passa do ponto de queda.
func CrashEndsAtMs(crashX100 int64) int64 {
	return CrashMsToReach(crashX100 + 1)
}

// crashFlight mantém o estado vivo de um voo; crashX100 é segredo até a resolução.
type crashFlight struct {
	roundID   string
	sessionID string
	startedAt time.Time
	autoX100  int64
	crashX100 int64
	endsAtMs  int64 // fim automático do voo: cash-out automático alcançado ou queda
	done      chan struct{}
}

func newCrashFlight(rec *RoundRecord, startedAt time.Time, crashX100 int64) *crashFlight {
	f := &crashFlight{
		roundID:   rec.RoundID,
		sessionID: rec.SessionID,
		startedAt: startedAt,
		autoX100:  rec.Flight.AutoCashoutX100,
		crashX100: crashX100,
		done:      make(chan struct{}),
	}
	if f.autoReached() {
		f.endsAtMs = CrashMsToReach(f.autoX100)
	} else {
		f.endsAtMs = CrashEndsAtMs(crashX100)
	}
	return f
}

func (f *crashFlight) autoReached() bool {
	return f.autoX100 > 0 && f.autoX100 <= f.crashX100
}

func (f *crashFlight) elapsedMs(now time.Time) int64 {
	return now.Sub(f.startedAt).Milliseconds()
}

type crashDecision struct {
	resolution  string
	cashoutX100 int64 // 0 = o avião caiu com a aposta
	atMs        int64
}

// decide resolve o voo no instante elapsedMs; manual=true representa um pedido de cash-out do jogador.
func (f *crashFlight) decide(elapsedMs int64, manual bool) (crashDecision, bool, error) {
	if elapsedMs >= f.endsAtMs {
		if f.autoReached() {
			return crashDecision{resolution: CrashResolutionAuto, cashoutX100: f.autoX100, atMs: f.endsAtMs}, true, nil
		}
		return crashDecision{resolution: CrashResolutionCrash, atMs: f.endsAtMs}, true, nil
	}
	if !manual {
		return crashDecision{}, false, nil
	}
	x := CrashMultiplierX100At(elapsedMs)
	if x < model.CrashMinCashoutX100 {
		return crashDecision{}, false, ErrCrashCashoutTooEarly
	}
	return crashDecision{resolution: CrashResolutionManual, cashoutX100: x, atMs: elapsedMs}, true, nil
}

// crashRegistry indexa voos ativos por rodada e garante no máximo um voo por sessão.
type crashRegistry struct {
	mu        sync.Mutex
	flights   map[string]*crashFlight
	bySession map[string]string
}

func newCrashRegistry() crashRegistry {
	return crashRegistry{flights: make(map[string]*crashFlight), bySession: make(map[string]string)}
}

func (r *crashRegistry) claimSession(sessionID, roundID string) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if owner, busy := r.bySession[sessionID]; busy && owner != roundID {
		return ErrCrashRoundInFlight
	}
	r.bySession[sessionID] = roundID
	return nil
}

func (r *crashRegistry) releaseSession(sessionID, roundID string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.bySession[sessionID] == roundID {
		delete(r.bySession, sessionID)
	}
}

func (r *crashRegistry) put(f *crashFlight) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.flights[f.roundID] = f
	r.bySession[f.sessionID] = f.roundID
}

func (r *crashRegistry) get(roundID string) *crashFlight {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.flights[roundID]
}

func (r *crashRegistry) finish(f *crashFlight) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if cur, ok := r.flights[f.roundID]; ok && cur == f {
		delete(r.flights, f.roundID)
		close(f.done)
	}
	if r.bySession[f.sessionID] == f.roundID {
		delete(r.bySession, f.sessionID)
	}
}

func (r *crashRegistry) due(now time.Time) []string {
	r.mu.Lock()
	defer r.mu.Unlock()
	var ids []string
	for id, f := range r.flights {
		if f.elapsedMs(now) >= f.endsAtMs {
			ids = append(ids, id)
		}
	}
	return ids
}
