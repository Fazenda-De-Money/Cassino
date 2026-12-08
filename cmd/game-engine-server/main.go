package main

import (
	"context"
	"encoding/hex"
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"time"

	"core-zero/internal/audit"
	"core-zero/internal/auth"
	"core-zero/internal/engine"
	"core-zero/internal/httpapi"
	"core-zero/internal/model"
	"core-zero/internal/observability"
	"core-zero/internal/rng"
	"core-zero/internal/wallet"
)

func main() {
	logger := observability.NewRedactedJSONLogger(os.Stdout)
	metrics := observability.NewMetrics()
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	httpAddr := envOrDefault("HTTP_ADDR", "127.0.0.1:8081")
	allowPrivateBind := strings.EqualFold(strings.TrimSpace(os.Getenv("GAME_ENGINE_ALLOW_PRIVATE_BIND")), "true")
	if err := validateListenAddr(httpAddr, allowPrivateBind); err != nil {
		logger.Error("HTTP_ADDR inválido para política de bind", "addr", httpAddr, "allow_private_bind", allowPrivateBind, "error", err)
		os.Exit(1)
	}

	fcURL := strings.TrimSpace(os.Getenv("FINANCIAL_CORE_URL"))
	fcAPIKey := strings.TrimSpace(os.Getenv("FINANCIAL_CORE_API_KEY"))
	fcPayoutKey := strings.TrimSpace(os.Getenv("FINANCIAL_CORE_PAYOUT_API_KEY"))
	adminKey := strings.TrimSpace(os.Getenv("GAME_ENGINE_ADMIN_KEY"))
	if fcURL == "" || fcAPIKey == "" || adminKey == "" {
		logger.Error("credenciais/URL obrigatórias ausentes: FINANCIAL_CORE_URL, FINANCIAL_CORE_API_KEY e GAME_ENGINE_ADMIN_KEY")
		os.Exit(1)
	}

	// Quando FINANCIAL_CORE_HOUSE_OWNER_ID == "system:house", o Financial Core exige chave com privilégio
	// administrativo em FINANCIAL_CORE_PAYOUT_API_KEY (ou fallback controlado em FINANCIAL_CORE_API_KEY)
	// exclusivamente para debitar a carteira da casa em transferências de payout (service.go:1328).
	walletAdapter, err := wallet.BuildRuntimeAdapter(wallet.ModeFinancialCore, wallet.Mission01Config{
		BaseURL:       fcURL,
		APIKey:        fcAPIKey,
		PayoutAPIKey:  fcPayoutKey,
		Currency:      envOrDefault("FINANCIAL_CORE_CURRENCY", model.Currency),
		HouseOwnerID:  envOrDefault("FINANCIAL_CORE_HOUSE_OWNER_ID", "system:house"),
		Timeout:       5 * time.Second,
		MaxGETRetries: 1,
	}, nil)
	if err != nil {
		logger.Error("falha ao inicializar wallet Financial Core (fallback para memória é proibido)", "error", err)
		os.Exit(1)
	}

	var seedWALKey []byte
	if keyHex := strings.TrimSpace(os.Getenv("GAME_ENGINE_SEED_WAL_KEY_HEX")); keyHex != "" {
		decoded, decErr := hex.DecodeString(keyHex)
		if decErr != nil || len(decoded) != 32 {
			logger.Error("GAME_ENGINE_SEED_WAL_KEY_HEX deve conter exatamente 64 caracteres hex (AES-256-GCM)")
			os.Exit(1)
		}
		seedWALKey = decoded
	}

	dataDir := envOrDefault("DATA_DIR", filepath.Join(".", "data", "game-engine"))
	seedWAL, seedEvents, err := rng.OpenSeedWALStoreWithOptions(filepath.Join(dataDir, "seeds.wal.jsonl"), rng.SeedWALOptions{
		SyncWAL:       true,
		EncryptionKey: seedWALKey,
	})
	if err != nil {
		logger.Error("falha ao abrir seed WAL", "error", err)
		os.Exit(1)
	}
	defer func() { _ = seedWAL.Close() }()

	rngProvider, err := rng.NewCryptoProviderWithStore(seedWAL, seedEvents)
	if err != nil {
		logger.Error("falha ao reconstruir CryptoProvider a partir do WAL", "error", err)
		os.Exit(1)
	}

	roundStore, err := engine.NewRoundStore(filepath.Join(dataDir, "rounds.wal.jsonl"), true)
	if err != nil {
		logger.Error("falha ao abrir round WAL", "error", err)
		os.Exit(1)
	}
	defer func() { _ = roundStore.Close() }()

	auditLog, err := audit.NewLogger(filepath.Join(dataDir, "audit.jsonl"))
	if err != nil {
		logger.Error("falha ao abrir audit logger", "error", err)
		os.Exit(1)
	}
	defer func() { _ = auditLog.Close() }()

	reg := model.NewDefaultRegistry()
	eng, err := engine.NewEngine(rngProvider, reg, walletAdapter, roundStore, auditLog)
	if err != nil {
		logger.Error("falha ao construir Game Engine", "error", err)
		os.Exit(1)
	}

	if envOrDefault("RUN_RECOVERY_ON_STARTUP", "true") == "true" {
		recCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
		rep, recErr := eng.RecoverPendingRounds(recCtx)
		cancel()
		if recErr != nil {
			logger.Warn("recovery inicial com avisos", "error", recErr)
		} else {
			logger.Info("recovery inicial concluído",
				"inspected", rep.Inspected,
				"settled", rep.Settled,
				"cancelled", rep.Cancelled,
				"reconciliation_pending", rep.ReconciliationPending,
			)
		}
	}

	tokenSecret := envOrDefault("GAME_ENGINE_TOKEN_SECRET", strings.TrimSpace(os.Getenv("CORE_ZERO_TOKEN_SECRET")))
	tokenIssuer := envOrDefault("GAME_ENGINE_TOKEN_ISSUER", strings.TrimSpace(os.Getenv("CORE_ZERO_TOKEN_ISSUER")))
	tokenAudience := envOrDefault("GAME_ENGINE_TOKEN_AUDIENCE", auth.DefaultAudience)
	jwtVerifier, err := auth.NewStrictGameEngineJWTVerifier(tokenSecret, tokenIssuer, tokenAudience)
	if err != nil {
		logger.Error("configuração JWT do Game Engine inválida (fail-closed)", "error", err)
		os.Exit(1)
	}
	if strings.EqualFold(strings.TrimSpace(os.Getenv("GAME_ENGINE_REQUIRE_JTI")), "true") {
		jwtVerifier.SetRequireJTI(true)
	}
	if revokedRaw := strings.TrimSpace(os.Getenv("GAME_ENGINE_REVOKED_JTIS")); revokedRaw != "" {
		jwtVerifier.SetRequireJTI(true)
		jwtVerifier.SetRevocationChecker(auth.NewInMemoryRevocationChecker(strings.Split(revokedRaw, ",")...))
	}

	sessions := auth.NewSessionRegistry(auth.DefaultMaxSessions, auth.DefaultSessionTTL)
	prunerDone := sessions.StartPruner(ctx, time.Minute)
	// Voos crash abandonados (aba fechada) são liquidados assim que o cash-out automático ou a queda acontecem.
	crashSweeperDone := eng.StartCrashSweeper(ctx, 250*time.Millisecond)
	srv, err := httpapi.NewServer(httpapi.ServerConfig{
		Engine:           eng,
		RNG:              rngProvider,
		Registry:         reg,
		Wallet:           walletAdapter,
		Sessions:         sessions,
		Audit:            auditLog,
		Metrics:          metrics,
		JWTVerifier:      jwtVerifier,
		RequirePlayerJWT: true,
		AdminKey:         adminKey,
		Logger:           logger,
	})
	if err != nil {
		logger.Error("falha ao criar servidor HTTP", "error", err)
		os.Exit(1)
	}

	httpServer := &http.Server{
		Addr:              httpAddr,
		Handler:           srv.Handler(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	go func() {
		logger.Info("game-engine HTTP listening", "addr", httpAddr)
		if err := httpServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Error("erro no servidor HTTP", "error", err)
			stop()
		}
	}()

	<-ctx.Done()
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := httpServer.Shutdown(shutdownCtx); err != nil {
		logger.Warn("erro no shutdown HTTP", "error", err)
	}
	<-prunerDone
	<-crashSweeperDone
	logger.Info("game-engine-server finalizado com segurança")
}

func validateListenAddr(addr string, allowPrivate bool) error {
	host, portStr, err := net.SplitHostPort(strings.TrimSpace(addr))
	if err != nil {
		return err
	}
	portNum, err := strconv.Atoi(portStr)
	if err != nil || portNum < 1 || portNum > 65535 {
		return fmt.Errorf("porta inválida %q", portStr)
	}
	if !allowPrivate {
		if !isLoopbackHost(host) {
			return errors.New("host fora de loopback exige GAME_ENGINE_ALLOW_PRIVATE_BIND=true")
		}
		return nil
	}
	// Container isolado pode usar host vazio (:<port>) ou IP privado/loopback; IP público continua bloqueado.
	if host == "" || isLoopbackHost(host) {
		return nil
	}
	ip := net.ParseIP(host)
	if ip != nil && ip.IsPrivate() {
		return nil
	}
	return fmt.Errorf("host %q proibido (permitido apenas loopback, RFC1918/ULA privado ou :porta em container)", host)
}

func isLoopbackHost(host string) bool {
	if host == "127.0.0.1" || host == "localhost" || host == "::1" {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}

func isLoopbackAddr(addr string) bool {
	return validateListenAddr(addr, false) == nil
}

func envOrDefault(k, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(k)); v != "" {
		return v
	}
	return fallback
}
