/**
 * INTEGRATION-03: o monitoramento dos 7 serviços começa com o servidor, sem depender de alguém abrir o painel
 * nem de telemetria do Player (que agora só existe com consentimento). Não bloqueia a inicialização.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { sampleIfStale } = await import("@/lib/analytics/monitor");
  void sampleIfStale().catch(() => undefined);
}
