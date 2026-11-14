"use client";

import { useState, type FormEvent } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { ConnectivityBadge } from "@/components/ui/ConnectivityBadge";
import { Input } from "@/components/ui/FormFields";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import {
  canVerifyPostRotation,
  sanitizeVerificationEvidence,
  serializeVerificationEvidenceCsv,
  type VerificationResultSummary,
  type VerificationRoundSummary,
} from "@/lib/verification/export";

const DOCUMENTED_SAMPLE_ROUND: VerificationRoundSummary = {
  round_id: "fixture-round-001",
  session_id: "sess_synthetic_001",
  player_id: "synthetic-player-001",
  model_id: "coinflip",
  model_version: "v1.0.0",
  model_spec_digest: "19d804a1d37372ac032146c6c1392833ea079db889cfb14173f00b9e78ae01e8",
  state: "SETTLED",
  stake: 500,
  payout: 980,
  bet_params: { choice: "CARA" },
  server_seed_hash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  client_seed: "synthetic-client-seed",
  nonce: 1,
  outcome: { label: "WIN_MATCH", value: "CARA", won: true, multiplier_num: 196, multiplier_den: 100 },
  outcome_integrity_hash: "0000000000000000000000000000000000000000000000000000000000000000",
  created_at_utc: "2026-12-03T00:00:00Z",
  updated_at_utc: "2026-12-03T00:00:01Z",
};

function triggerDownload(filename: string, content: string, contentType: string) {
  const blob = new Blob([content], { type: contentType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function MathVerificationPanel({
  initialRound = DOCUMENTED_SAMPLE_ROUND,
}: {
  initialRound?: VerificationRoundSummary;
} = {}) {
  const [lookupRoundId, setLookupRoundId] = useState(initialRound.round_id);
  const [round, setRound] = useState<VerificationRoundSummary>(initialRound);
  const [roundOrigin, setRoundOrigin] = useState<"DOCUMENTED_FIXTURE" | "LIVE_SERVICE">("DOCUMENTED_FIXTURE");
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [loadingRound, setLoadingRound] = useState(false);

  const [serverSeedHex, setServerSeedHex] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<VerificationResultSummary | null>(null);

  const revealedReady = canVerifyPostRotation(round.state);

  async function handleLookupRound(e: FormEvent) {
    e.preventDefault();
    setLoadingRound(true);
    setLookupError(null);
    setVerifyResult(null);
    try {
      const res = await playerFetch<{ dataOrigin: "LIVE_SERVICE"; round: VerificationRoundSummary }>(
        `/api/rounds/${encodeURIComponent(lookupRoundId.trim())}/player-view`,
      );
      setRound(res.round);
      setRoundOrigin(res.dataOrigin);
    } catch (err) {
      setLookupError(err instanceof ApiClientError ? err.message : "Falha ao consultar rodada em :8081.");
    } finally {
      setLoadingRound(false);
    }
  }

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    if (!revealedReady) {
      setVerifyError("Semente ativa protegida: aguarde liquidação e rotação da sessão antes de verificar.");
      return;
    }
    setVerifying(true);
    setVerifyError(null);
    try {
      const res = await playerFetch<{ dataOrigin: "LIVE_SERVICE"; report: VerificationResultSummary }>("/api/verify", {
        method: "POST",
        body: JSON.stringify({
          server_seed_hex: serverSeedHex.trim(),
          expected_server_seed_hash: round.server_seed_hash ?? "",
          client_seed: round.client_seed ?? "",
          nonce: round.nonce ?? 1,
          model_id: round.model_id,
          model_version: round.model_version,
          expected_spec_digest: round.model_spec_digest,
          stake: round.stake,
          expected_outcome: round.outcome?.value ?? "",
          expected_payout: round.payout,
        }),
      });
      setVerifyResult(res.report);
    } catch (err) {
      setVerifyError(err instanceof ApiClientError ? err.message : "Verificador matemático indisponível.");
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Consultar Rodada Sanitizada (STRIP_SECRETS)"
          subtitle="Busca metadados públicos em :8081/v1/rounds/{id}/player-view sem nunca expor sementes ativas."
          action={<ConnectivityBadge status={roundOrigin} />}
        />
        <form onSubmit={handleLookupRound} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Input
              label="ID da Rodada"
              value={lookupRoundId}
              onChange={(e) => setLookupRoundId(e.target.value)}
              placeholder="ex.: rnd_123..."
            />
          </div>
          <Button type="submit" variant="secondary" loading={loadingRound}>
            Consultar rodada ao vivo
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setRound(DOCUMENTED_SAMPLE_ROUND);
              setRoundOrigin("DOCUMENTED_FIXTURE");
              setLookupError(null);
              setVerifyResult(null);
            }}
          >
            Usar fixture 09B
          </Button>
        </form>
        {lookupError ? <AlertBanner kind="warning" title="Consulta ao vivo indisponível" detail={lookupError} className="mt-4" /> : null}

        <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
          <div className="rounded-md border border-[var(--border)] p-3">
            <dt className="text-[var(--muted-foreground)]">round_id / estado</dt>
            <dd className="mt-1 font-mono font-semibold text-[var(--foreground)]">
              {round.round_id} · <Badge tone={revealedReady ? "success" : "warning"}>{round.state}</Badge>
            </dd>
          </div>
          <div className="rounded-md border border-[var(--border)] p-3">
            <dt className="text-[var(--muted-foreground)]">modelo / versão / nonce</dt>
            <dd className="mt-1 font-mono text-[var(--foreground)]">
              {round.model_id} ({round.model_version}) · nonce {round.nonce ?? "-"}
            </dd>
          </div>
          <div className="rounded-md border border-[var(--border)] p-3">
            <dt className="text-[var(--muted-foreground)]">stake / payout (FCRED)</dt>
            <dd className="mt-1 font-mono tabular-nums text-[var(--foreground)]">
              {round.stake} FCRED → {round.payout} FCRED
            </dd>
          </div>
          <div className="rounded-md border border-[var(--border)] p-3 sm:col-span-2 lg:col-span-3">
            <dt className="text-[var(--muted-foreground)]">spec_digest</dt>
            <dd className="mt-1 break-all font-mono text-[var(--foreground)]">{round.model_spec_digest}</dd>
          </div>
          <div className="rounded-md border border-[var(--border)] p-3 sm:col-span-2 lg:col-span-3">
            <dt className="text-[var(--muted-foreground)]">server_seed_hash (commit) · client_seed</dt>
            <dd className="mt-1 break-all font-mono text-[var(--foreground)]">
              {round.server_seed_hash ?? "-"} · client_seed={round.client_seed ?? "-"}
            </dd>
          </div>
          <div className="rounded-md border border-[var(--border)] p-3 sm:col-span-2 lg:col-span-3">
            <dt className="text-[var(--muted-foreground)]">outcome_integrity_hash</dt>
            <dd className="mt-1 break-all font-mono text-[var(--foreground)]">{round.outcome_integrity_hash ?? "-"}</dd>
          </div>
        </dl>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              triggerDownload(
                `evidence-${round.round_id}.json`,
                JSON.stringify(sanitizeVerificationEvidence(round as never, verifyResult), null, 2),
                "application/json; charset=utf-8",
              )
            }
          >
            Exportar evidência JSON (sanitizada)
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              triggerDownload(
                `evidence-${round.round_id}.csv`,
                serializeVerificationEvidenceCsv(round as never, verifyResult),
                "text/csv; charset=utf-8",
              )
            }
          >
            Exportar evidência CSV
          </Button>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Verificação Matemática Independente Pós-Rotação"
          subtitle="Envia semente revelada após rotação para POST /v1/verify (127.0.0.1:8181) validar compromisso SHA-256, draws e payout."
        />
        {!revealedReady ? (
          <AlertBanner
            kind="warning"
            title="Semente de servidor ainda protegida (rodada ativa)"
            detail="A política STRIP_SECRETS impede verificação ou exposição de semente antes da liquidação e rotação da sessão."
          />
        ) : (
          <form onSubmit={handleVerify} className="space-y-4">
            <Input
              label="Semente de servidor revelada pós-rotação (server_seed_hex)"
              value={serverSeedHex}
              onChange={(e) => setServerSeedHex(e.target.value)}
              placeholder="64 a 128 caracteres hexadecimais após DELETE /v1/sessions/{id}"
              required
              hint="Usada apenas nesta requisição em memória; nunca salva em localStorage."
            />
            <Button type="submit" loading={verifying}>
              Verificar compromisso e outcome em :8181
            </Button>
          </form>
        )}

        {verifyError ? <AlertBanner kind="error" title="Verificação indisponível ou recusada" detail={verifyError} className="mt-4" /> : null}

        {verifyResult ? (
          <div className="mt-4 space-y-3 rounded-lg border border-[var(--border)] bg-[var(--muted)] p-4 text-xs">
            <div className="flex items-center gap-2">
              <Badge tone={verifyResult.valid ? "success" : "danger"}>
                {verifyResult.valid ? "VERIFICAÇÃO APROVADA" : "DIVERGÊNCIA DETECTADA"}
              </Badge>
            </div>
            <ul className="grid gap-2 sm:grid-cols-3">
              <li>Commit SHA-256: <strong>{verifyResult.seed_commitment_match ? "OK" : "FALHOU"}</strong></li>
              <li>SpecDigest modelo: <strong>{verifyResult.model_digest_match ? "OK" : "FALHOU"}</strong></li>
              <li>Draws HMAC: <strong>{verifyResult.draws_match ? "OK" : "FALHOU"}</strong></li>
              <li>Outcome final: <strong>{verifyResult.outcome_match ? "OK" : "FALHOU"}</strong></li>
              <li>Payout int64: <strong>{verifyResult.payout_match ? "OK" : "FALHOU"}</strong></li>
            </ul>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
