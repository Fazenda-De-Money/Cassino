// Command sim-report-server expõe o Simulation Report Service isolado em loopback (padrão 127.0.0.1:8181).
package main

import (
	"context"
	"errors"
	"flag"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"core-zero/internal/model"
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

	addr := flag.String("addr", defaultAddr, "endereço loopback de escuta")
	reportsDir := flag.String("reports-dir", defaultDir, "diretório somente-leitura dos relatórios")
	flag.Parse()

	if err := simservice.ValidateLoopbackAddr(*addr); err != nil {
		log.Fatal(err)
	}

	svc, err := simservice.NewService(simservice.Config{
		Registry:   model.NewDefaultRegistry(),
		ReportsDir: *reportsDir,
	})
	if err != nil {
		log.Fatal(err)
	}

	srv := &http.Server{
		Addr:              *addr,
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

	log.Printf("CORE_ZERO Simulation Report Service (isolated, local-only) listening on http://%s", *addr)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
}
