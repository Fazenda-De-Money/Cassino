package ledger

import (
	"context"
	"sync"

	"github.com/google/uuid"
)

type lockEntry struct {
	ch   chan struct{}
	refs int
}

// walletLockCoordinator serializa acesso concorrente em memória por wallet_id
// na mesma ordem lexicográfica do PostgreSQL (evitando deadlocks e contenção no pgxpool).
// O lock em banco (FOR NO KEY UPDATE) continua ativo para consistência multi-instância.
type walletLockCoordinator struct {
	mu    sync.Mutex
	locks map[uuid.UUID]*lockEntry
}

func newWalletLockCoordinator() *walletLockCoordinator {
	return &walletLockCoordinator{
		locks: make(map[uuid.UUID]*lockEntry),
	}
}

func (c *walletLockCoordinator) Acquire(ctx context.Context, ids ...uuid.UUID) (func(), error) {
	if c == nil || len(ids) == 0 {
		return func() {}, nil
	}
	ordered := sortedUniqueUUIDs(ids)
	acquired := make([]uuid.UUID, 0, len(ordered))

	for _, id := range ordered {
		entry := c.ref(id)
		select {
		case entry.ch <- struct{}{}:
			acquired = append(acquired, id)
		case <-ctx.Done():
			c.unref(id)
			for i := len(acquired) - 1; i >= 0; i-- {
				c.releaseOne(acquired[i])
			}
			return nil, ctx.Err()
		}
	}

	return func() {
		for i := len(acquired) - 1; i >= 0; i-- {
			c.releaseOne(acquired[i])
		}
	}, nil
}

func (c *walletLockCoordinator) ref(id uuid.UUID) *lockEntry {
	c.mu.Lock()
	defer c.mu.Unlock()
	e, ok := c.locks[id]
	if !ok {
		e = &lockEntry{ch: make(chan struct{}, 1)}
		c.locks[id] = e
	}
	e.refs++
	return e
}

func (c *walletLockCoordinator) unref(id uuid.UUID) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if e, ok := c.locks[id]; ok {
		e.refs--
		if e.refs <= 0 {
			delete(c.locks, id)
		}
	}
}

func (c *walletLockCoordinator) releaseOne(id uuid.UUID) {
	c.mu.Lock()
	e := c.locks[id]
	c.mu.Unlock()
	if e != nil {
		<-e.ch
	}
	c.unref(id)
}

func (c *walletLockCoordinator) Len() int {
	c.mu.Lock()
	defer c.mu.Unlock()
	return len(c.locks)
}
