// Command sim-report-server expõe o Simulation Report Service isolado em loopback (padrão 127.0.0.1:8181).
package main

import (
	"context"
	"errors"
	"flag"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"core-zero/internal/model"
	"core-zero/internal/observability"
	"core-zero/internal/simservice"
)

func main() {
	defaultAddr := os.Getenv("SIM_REPORT_ADDR")
	if defaultAddr == "" {
		defaultAddr = "127.0.0.1:8181"
	}
	defaultDir := os.Getenv("SIM_REPORTS_DIR")
	if defaultDir == "" {
		defaultDir = "reports/stats"
	}
	defaultFixturesDir := os.Getenv("SIM_FIXTURES_DIR")
	if defaultFixturesDir == "" {
		defaultFixturesDir = "contracts"
	}

	addr := flag.String("addr", defaultAddr, "endereço loopback de escuta")
	reportsDir := flag.String("reports-dir", defaultDir, "diretório somente-leitura dos relatórios")
	fixturesDir := flag.String("fixtures-dir", defaultFixturesDir, "diretório somente-leitura das fixtures autorizadas")
	flag.Parse()

	logger := observability.NewRedactedJSONLogger(os.Stdout)
	allowPrivate := strings.EqualFold(strings.TrimSpace(os.Getenv("SIM_REPORT_ALLOW_PRIVATE_BIND")), "true")
	canonAddr, err := simservice.CanonicalBindAddr(*addr, allowPrivate)
	if err != nil {
		logger.Error("endereco invalido", "error", err)
		os.Exit(1)
	}

	var extraOrigins []string
	if rawOrigins := strings.TrimSpace(os.Getenv("SIM_REPORT_ALLOWED_ORIGINS")); rawOrigins != "" {
		for _, item := range strings.Split(rawOrigins, ",") {
			if trimmed := strings.TrimSpace(item); trimmed != "" {
				extraOrigins = append(extraOrigins, trimmed)
			}
		}
	}

	svc, err := simservice.NewService(simservice.Config{
		Registry:       model.NewDefaultRegistry(),
		ReportsDir:     *reportsDir,
		FixturesDir:    *fixturesDir,
		AllowedOrigins: extraOrigins,
	})
	if err != nil {
		logger.Error("falha ao inicializar simservice", "error", err)
		os.Exit(1)
	}

	srv := &http.Server{
		Addr:              canonAddr,
		Handler:           svc.Handler(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	go func() {
		<-ctx.Done()
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = srv.Shutdown(shutdownCtx)
	}()

	logger.Info("simulation_report_service_listening", "addr", canonAddr, "isolated", true)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		logger.Error("falha no servidor HTTP", "error", err)
		os.Exit(1)
	}
}
