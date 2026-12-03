package ledger

import (
	"context"
	"fmt"
	"sync"
	"sync/atomic"
	"time"

	"github.com/core-zero/financial-core/internal/domain"
	"github.com/google/uuid"
)

const (
	defaultHotBatchSize        = 16
	defaultHotBatchWindow      = 2 * time.Millisecond
	defaultHotMaxQueue         = 512
	defaultHotMaxLanes         = 1024
	defaultHotIdleTimeout      = 100 * time.Millisecond
	defaultHotBatchExecTimeout = 15 * time.Second
)

const (
	envStateQueued int32 = iota
	envStateClaimed
	envStateCancelled
)

// HotBatchConfig configura o agrupamento por lane de carteiras quentes (opt-in).
type HotBatchConfig struct {
	Enabled           bool
	MaxBatchSize      int
	MaxWindow         time.Duration
	MaxQueuePerWallet int
	MaxLanes          int
	IdleTimeout       time.Duration
}

func DefaultHotBatchConfig() HotBatchConfig {
	return HotBatchConfig{
		Enabled:           false,
		MaxBatchSize:      defaultHotBatchSize,
		MaxWindow:         defaultHotBatchWindow,
		MaxQueuePerWallet: defaultHotMaxQueue,
		MaxLanes:          defaultHotMaxLanes,
		IdleTimeout:       defaultHotIdleTimeout,
	}
}

func normalizeHotBatchConfig(cfg HotBatchConfig) HotBatchConfig {
	if cfg.MaxBatchSize <= 0 {
		cfg.MaxBatchSize = defaultHotBatchSize
	}
	if cfg.MaxWindow <= 0 {
		cfg.MaxWindow = defaultHotBatchWindow
	}
	if cfg.MaxQueuePerWallet <= 0 {
		cfg.MaxQueuePerWallet = defaultHotMaxQueue
	}
	if cfg.MaxLanes <= 0 {
		cfg.MaxLanes = defaultHotMaxLanes
	}
	if cfg.IdleTimeout <= 0 {
		cfg.IdleTimeout = defaultHotIdleTimeout
	}
	return cfg
}

type HotBatchHooks struct {
	OnBatchExecuted func(batchSize int, queueWait time.Duration)
	OnRejected      func(reason string)
}

type BatchTransferOutcome struct {
	Result IdempotentResult[TransactionDTO]
	Err    error
}

type BatchExecuteFunc func(ctx context.Context, reqs []TransferRequest) []BatchTransferOutcome
type SingleTransferFallback func(ctx context.Context, req TransferRequest) (IdempotentResult[TransactionDTO], error)

type batchEnvelope struct {
	req       TransferRequest
	enqueued  time.Time
	state     atomic.Int32
	done      chan BatchTransferOutcome
}

func (e *batchEnvelope) tryClaim() bool {
	return e.state.CompareAndSwap(envStateQueued, envStateClaimed)
}

func (e *batchEnvelope) markCancelled() {
	e.state.CompareAndSwap(envStateQueued, envStateCancelled)
}

type hotLane struct {
	mu      sync.Mutex
	stopped bool
	queue   []*batchEnvelope
	wake    chan struct{}
}

func newHotLane() *hotLane {
	return &hotLane{
		wake: make(chan struct{}, 1),
	}
}

func (l *hotLane) signal() {
	select {
	case l.wake <- struct{}{}:
	default:
	}
}

func (l *hotLane) enqueue(env *batchEnvelope, maxQueue int) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.stopped || len(l.queue) >= maxQueue {
		return false
	}
	l.queue = append(l.queue, env)
	l.signal()
	return true
}

func (l *hotLane) popUpTo(maxN int) ([]*batchEnvelope, int) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if len(l.queue) == 0 {
		return nil, 0
	}
	n := len(l.queue)
	if n > maxN {
		n = maxN
	}
	batch := make([]*batchEnvelope, n)
	copy(batch, l.queue[:n])
	copy(l.queue, l.queue[n:])
	for i := len(l.queue) - n; i < len(l.queue); i++ {
		l.queue[i] = nil
	}
	l.queue = l.queue[:len(l.queue)-n]
	return batch, len(l.queue)
}

// HotLaneBatcher serializa e agrupa transferências concorrentes por lane de carteira quente.
type HotLaneBatcher struct {
	cfg      HotBatchConfig
	execFn   BatchExecuteFunc
	fallback SingleTransferFallback
	hooks    HotBatchHooks

	mu      sync.Mutex
	closing bool
	closed  bool
	lanes   map[uuid.UUID]*hotLane
	wg      sync.WaitGroup
}

func NewHotLaneBatcher(cfg HotBatchConfig, execFn BatchExecuteFunc, fallback SingleTransferFallback, hooks HotBatchHooks) *HotLaneBatcher {
	return &HotLaneBatcher{
		cfg:      normalizeHotBatchConfig(cfg),
		execFn:   execFn,
		fallback: fallback,
		hooks:    hooks,
		lanes:    make(map[uuid.UUID]*hotLane),
	}
}

func (b *HotLaneBatcher) Enabled() bool {
	return b != nil && b.cfg.Enabled
}

func (b *HotLaneBatcher) Config() HotBatchConfig {
	return b.cfg
}

func (b *HotLaneBatcher) Submit(ctx context.Context, req TransferRequest) (IdempotentResult[TransactionDTO], error) {
	if ctx.Err() != nil {
		return IdempotentResult[TransactionDTO]{}, ctx.Err()
	}

	env := &batchEnvelope{
		req:      req,
		enqueued: time.Now(),
		done:     make(chan BatchTransferOutcome, 1),
	}

	accepted, bypass, reason := b.enqueueToLane(req, env)
	if bypass {
		if b.fallback == nil {
			return IdempotentResult[TransactionDTO]{}, domain.ErrBackpressure
		}
		if b.hooks.OnRejected != nil {
			b.hooks.OnRejected("max_lanes_fallback")
		}
		return b.fallback(ctx, req)
	}
	if !accepted {
		if b.hooks.OnRejected != nil {
			b.hooks.OnRejected(reason)
		}
		if reason == "closing" {
			return IdempotentResult[TransactionDTO]{}, fmt.Errorf("%w: batcher shutting down", domain.ErrBackpressure)
		}
		return IdempotentResult[TransactionDTO]{}, domain.ErrBackpressure
	}

	select {
	case out := <-env.done:
		return out.Result, out.Err
	case <-ctx.Done():
		env.markCancelled()
		return IdempotentResult[TransactionDTO]{}, ctx.Err()
	}
}

func (b *HotLaneBatcher) enqueueToLane(req TransferRequest, env *batchEnvelope) (accepted bool, bypass bool, reason string) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.closing || b.closed {
		return false, false, "closing"
	}
	lane := b.lanes[req.FromWalletID]
	if lane == nil {
		lane = b.lanes[req.ToWalletID]
	}
	if lane == nil {
		if len(b.lanes) >= b.cfg.MaxLanes {
			return false, true, "max_lanes_fallback"
		}
		key := req.ToWalletID
		if key == uuid.Nil {
			key = req.FromWalletID
		}
		lane = newHotLane()
		b.lanes[key] = lane
		b.wg.Add(1)
		go b.runLane(key, lane)
	}
	if !lane.enqueue(env, b.cfg.MaxQueuePerWallet) {
		return false, false, "queue_full"
	}
	return true, false, ""
}

func (b *HotLaneBatcher) runLane(key uuid.UUID, lane *hotLane) {
	defer b.wg.Done()
	idleTimer := time.NewTimer(b.cfg.IdleTimeout)
	defer idleTimer.Stop()

	for {
		batch := b.drainBatch(lane)
		if len(batch) > 0 {
			b.executeBatch(batch)
			if !idleTimer.Stop() {
				select {
				case <-idleTimer.C:
				default:
				}
			}
			idleTimer.Reset(b.cfg.IdleTimeout)
			continue
		}

		if b.tryRetireLane(key, lane, false) {
			return
		}

		select {
		case <-lane.wake:
		case <-idleTimer.C:
			if b.tryRetireLane(key, lane, true) {
				return
			}
			idleTimer.Reset(b.cfg.IdleTimeout)
		}
	}
}

func (b *HotLaneBatcher) drainBatch(lane *hotLane) []*batchEnvelope {
	raw, rem := lane.popUpTo(b.cfg.MaxBatchSize)
	collected := filterClaimed(raw)
	if len(collected) == 0 && rem == 0 {
		return nil
	}
	if len(collected) >= b.cfg.MaxBatchSize {
		return collected
	}

	window := b.cfg.MaxWindow
	timer := time.NewTimer(window)
	defer timer.Stop()

	for len(collected) < b.cfg.MaxBatchSize {
		more, _ := lane.popUpTo(b.cfg.MaxBatchSize - len(collected))
		if len(more) > 0 {
			collected = append(collected, filterClaimed(more)...)
			if len(collected) >= b.cfg.MaxBatchSize {
				break
			}
			continue
		}
		if b.isClosing() {
			break
		}
		select {
		case <-lane.wake:
		case <-timer.C:
			return collected
		}
	}
	return collected
}

func filterClaimed(in []*batchEnvelope) []*batchEnvelope {
	if len(in) == 0 {
		return nil
	}
	out := in[:0]
	for _, env := range in {
		if env.tryClaim() {
			out = append(out, env)
		}
	}
	return out
}

func (b *HotLaneBatcher) executeBatch(batch []*batchEnvelope) {
	if len(batch) == 0 {
		return
	}
	reqs := make([]TransferRequest, len(batch))
	oldest := batch[0].enqueued
	for i, env := range batch {
		reqs[i] = env.req
		if env.enqueued.Before(oldest) {
			oldest = env.enqueued
		}
	}

	batchCtx, cancel := context.WithTimeout(context.Background(), defaultHotBatchExecTimeout)
	outcomes := b.execFn(batchCtx, reqs)
	cancel()

	if b.hooks.OnBatchExecuted != nil {
		b.hooks.OnBatchExecuted(len(batch), time.Since(oldest))
	}

	for i, env := range batch {
		if i < len(outcomes) {
			env.done <- outcomes[i]
		} else {
			env.done <- BatchTransferOutcome{Err: fmt.Errorf("batch execution returned %d outcomes for %d requests", len(outcomes), len(batch))}
		}
	}
}

func (b *HotLaneBatcher) isClosing() bool {
	b.mu.Lock()
	closing := b.closing
	b.mu.Unlock()
	return closing
}

func (b *HotLaneBatcher) tryRetireLane(key uuid.UUID, lane *hotLane, onIdle bool) bool {
	b.mu.Lock()
	defer b.mu.Unlock()
	lane.mu.Lock()
	defer lane.mu.Unlock()

	if len(lane.queue) > 0 {
		return false
	}
	if !b.closing && !onIdle {
		return false
	}
	lane.stopped = true
	if b.lanes[key] == lane {
		delete(b.lanes, key)
	}
	return true
}

func (b *HotLaneBatcher) Close(ctx context.Context) error {
	if b == nil {
		return nil
	}
	b.mu.Lock()
	b.closing = true
	for _, lane := range b.lanes {
		lane.signal()
	}
	b.mu.Unlock()

	done := make(chan struct{})
	go func() {
		b.wg.Wait()
		close(done)
	}()

	select {
	case <-done:
		b.mu.Lock()
		b.closed = true
		b.mu.Unlock()
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}
