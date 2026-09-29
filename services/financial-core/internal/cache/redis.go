package cache

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
)

// WalletMetadata representa APENAS metadados não financeiros em cache (nunca saldos).
type WalletMetadata struct {
	ID          uuid.UUID `json:"id"`
	AccountID   uuid.UUID `json:"account_id"`
	OwnerID     string    `json:"owner_id"`
	OwnerType   string    `json:"owner_type"`
	Currency    string    `json:"currency"`
	AccountType string    `json:"account_type"`
	Status      string    `json:"status"`
}

// Client encapsula Redis com timeouts curtos e fail-open completo.
// Se o Redis estiver indisponível, todas as operações financeiras seguem normalmente pelo PostgreSQL.
type Client struct {
	rdb *redis.Client
	ttl time.Duration
}

func New(addr string, ttl time.Duration) *Client {
	if addr == "" {
		return nil
	}
	if ttl <= 0 {
		ttl = 5 * time.Minute
	}
	rdb := redis.NewClient(&redis.Options{
		Addr:         addr,
		DialTimeout:  150 * time.Millisecond,
		ReadTimeout:  100 * time.Millisecond,
		WriteTimeout: 100 * time.Millisecond,
		PoolTimeout:  150 * time.Millisecond,
		MaxRetries:   0,
	})
	return &Client{rdb: rdb, ttl: ttl}
}

func walletMetaKey(walletID uuid.UUID) string {
	return fmt.Sprintf("corezero:wallet:meta:%s", walletID.String())
}

func (c *Client) GetWalletMetadata(ctx context.Context, walletID uuid.UUID) (*WalletMetadata, bool) {
	if c == nil || c.rdb == nil {
		return nil, false
	}
	raw, err := c.rdb.Get(ctx, walletMetaKey(walletID)).Bytes()
	if err != nil {
		return nil, false
	}
	var meta WalletMetadata
	if err := json.Unmarshal(raw, &meta); err != nil {
		return nil, false
	}
	return &meta, true
}

func (c *Client) SetWalletMetadata(ctx context.Context, meta WalletMetadata) {
	if c == nil || c.rdb == nil {
		return
	}
	raw, err := json.Marshal(meta)
	if err != nil {
		return
	}
	_ = c.rdb.Set(ctx, walletMetaKey(meta.ID), raw, c.ttl).Err()
}

func (c *Client) DeleteWalletMetadata(ctx context.Context, walletID uuid.UUID) {
	if c == nil || c.rdb == nil {
		return
	}
	_ = c.rdb.Del(ctx, walletMetaKey(walletID)).Err()
}

func (c *Client) Ping(ctx context.Context) error {
	if c == nil || c.rdb == nil {
		return fmt.Errorf("redis disabled")
	}
	return c.rdb.Ping(ctx).Err()
}

func (c *Client) Close() error {
	if c == nil || c.rdb == nil {
		return nil
	}
	return c.rdb.Close()
}
