"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/FormFields";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { useUiStore } from "@/stores/ui-store";

export default function RegisterPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  const [email, setEmail] = useState("");
  const [syntheticHandle, setSyntheticHandle] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [declaredBirthYear, setDeclaredBirthYear] = useState("1995");
  const [regionCode, setRegionCode] = useState("BR-LAB");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await playerFetch("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: email.trim(),
          syntheticHandle: syntheticHandle.trim(),
          displayName: displayName.trim(),
          declaredBirthYear: Number.parseInt(declaredBirthYear, 10),
          regionCode,
          password,
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      pushToast({ kind: "success", title: "Conta sintética criada no PAM" });
      router.push("/wallet");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Erro ao registrar conta sintética.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <PlayerShell
      title="Cadastro Experimental"
      subtitle="Criação de usuário sintético diretamente no PAM (127.0.0.1:3000) sem documentos reais."
    >
      <div className="mx-auto max-w-lg space-y-6">
        <AlertBanner
          kind="warning"
          title="Não informe documentos pessoais nem dados financeiros reais"
          detail="Este formulário destina-se exclusivamente a identificadores sintéticos de teste no laboratório CORE_ZERO."
        />

        {error ? <AlertBanner kind="error" title="Falha no cadastro" detail={error} /> : null}

        <Card>
          <CardHeader title="Dados sintéticos do participante" />
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Identificador sintético (handle)"
              required
              minLength={3}
              maxLength={32}
              hint="Somente letras, números, ponto, hífen ou underscore."
              value={syntheticHandle}
              onChange={(e) => setSyntheticHandle(e.target.value)}
              placeholder="lab_player_01"
            />
            <Input
              label="Nome de exibição"
              required
              minLength={2}
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Participante Experimental 01"
            />
            <Input
              label="E-mail sintético"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="lab_player_01@corezero.local"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Ano de nascimento declarado"
                type="number"
                min={1920}
                max={2025}
                required
                value={declaredBirthYear}
                onChange={(e) => setDeclaredBirthYear(e.target.value)}
              />
              <Select
                label="Região sintética"
                value={regionCode}
                onChange={(e) => setRegionCode(e.target.value)}
              >
                <option value="BR-LAB">BR-LAB (Elegível experimental)</option>
                <option value="EU-LAB">EU-LAB (Elegível experimental)</option>
                <option value="RESTRICTED-01">RESTRICTED-01 (Simulação de restrição)</option>
              </Select>
            </div>
            <Input
              label="Senha (mínimo 10 caracteres)"
              type="password"
              minLength={10}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <div className="pt-2">
              <Button type="submit" loading={loading}>
                Criar conta sintética
              </Button>
            </div>
          </form>
        </Card>

        <p className="text-sm text-[var(--muted-foreground)]">
          Já possui cadastro no PAM?{" "}
          <Link href="/login" className="font-semibold text-[var(--primary)] underline-offset-4 hover:underline">
            Entrar com sessão existente
          </Link>
        </p>
      </div>
    </PlayerShell>
  );
}
