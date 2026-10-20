"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/providers/ToastProvider";
import { AlertBanner, Button, Input } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";

export default function RegisterPage() {
  const router = useRouter();
  const { pushToast } = useToast();
  const [email, setEmail] = useState("");
  const [syntheticHandle, setSyntheticHandle] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [declaredBirthYear, setDeclaredBirthYear] = useState("1995");
  const [regionCode, setRegionCode] = useState("BR-LAB");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiFetch("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email,
          syntheticHandle,
          displayName,
          declaredBirthYear: Number(declaredBirthYear),
          regionCode,
          password,
        }),
      });
      pushToast({ kind: "success", title: "Conta experimental criada" });
      router.replace("/player");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Erro ao cadastrar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-10 sm:px-6">
      <section className="rounded-lg border bg-[var(--card)] p-6">
        <h1 className="text-xl font-semibold">Cadastro Experimental (PAM)</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Utilize apenas identificadores sintéticos. Novos cadastros recebem exclusivamente o papel PLAYER.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error ? <AlertBanner kind="error" title="Cadastro recusado" detail={error} /> : null}
          <div>
            <label htmlFor="reg-email" className="mb-1 block text-xs font-medium">E-mail sintético</label>
            <Input id="reg-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label htmlFor="reg-handle" className="mb-1 block text-xs font-medium">Handle sintético</label>
            <Input id="reg-handle" required value={syntheticHandle} onChange={(e) => setSyntheticHandle(e.target.value)} placeholder="syn_jogador_01" />
          </div>
          <div>
            <label htmlFor="reg-name" className="mb-1 block text-xs font-medium">Nome de exibição</label>
            <Input id="reg-name" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Jogador Teste" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="reg-year" className="mb-1 block text-xs font-medium">Ano de nascimento (≥ 18)</label>
              <Input id="reg-year" type="number" required value={declaredBirthYear} onChange={(e) => setDeclaredBirthYear(e.target.value)} />
            </div>
            <div>
              <label htmlFor="reg-region" className="mb-1 block text-xs font-medium">Região simulada</label>
              <Input id="reg-region" required value={regionCode} onChange={(e) => setRegionCode(e.target.value)} />
            </div>
          </div>
          <div>
            <label htmlFor="reg-pw" className="mb-1 block text-xs font-medium">
              Senha forte (≥ 10 chars, maiúscula, minúscula, número e símbolo)
            </label>
            <Input id="reg-pw" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Criando conta..." : "Concluir Cadastro Experimental"}
          </Button>
        </form>

        <div className="mt-4 border-t pt-4 text-sm">
          <Link href="/login" className="underline">Voltar ao login</Link>
        </div>
      </section>
    </main>
  );
}
