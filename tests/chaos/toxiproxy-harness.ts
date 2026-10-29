import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve } from 'node:path';

export const DEFAULT_TOXIPROXY_BIN = resolve(
  process.cwd(),
  '../core-zero-research/experiments/chaos-contract-qa/bin/toxiproxy-server'
);

async function allocateLoopbackPort(): Promise<number> {
  const srv = createServer();
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  const addr = srv.address() as { port: number };
  await new Promise<void>((r) => srv.close(() => r()));
  return addr.port;
}

export class ToxiproxyHarness {
  private proc: ChildProcess | null = null;
  public apiUrl = '';
  public readonly available: boolean;

  constructor(private readonly binPath: string = DEFAULT_TOXIPROXY_BIN) {
    this.available = existsSync(this.binPath);
  }

  async start(): Promise<void> {
    if (!this.available) {
      throw new Error(`Binário toxiproxy-server não encontrado em ${this.binPath}`);
    }
    const apiPort = await allocateLoopbackPort();
    this.apiUrl = `http://127.0.0.1:${apiPort}`;
    this.proc = spawn(this.binPath, ['-host', '127.0.0.1', '-port', String(apiPort)], {
      stdio: 'ignore',
      detached: false
    });

    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      try {
        const res = await fetch(`${this.apiUrl}/version`, { signal: AbortSignal.timeout(400) });
        if (res.ok) return;
      } catch {
        // aguarda inicialização
      }
      await new Promise((r) => setTimeout(r, 80));
    }
    throw new Error('Timeout iniciando toxiproxy-server em loopback');
  }

  async createProxy(name: string, upstreamAddr: string): Promise<{ listenUrl: string; listenPort: number }> {
    const listenPort = await allocateLoopbackPort();
    const listenAddr = `127.0.0.1:${listenPort}`;
    const res = await fetch(`${this.apiUrl}/proxies`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name,
        listen: listenAddr,
        upstream: upstreamAddr.replace(/^https?:\/\//, ''),
        enabled: true
      })
    });
    if (!res.ok) {
      throw new Error(`Falha ao criar proxy Toxiproxy (${res.status}): ${await res.text()}`);
    }
    return { listenUrl: `http://${listenAddr}`, listenPort };
  }

  async setProxyEnabled(name: string, enabled: boolean): Promise<void> {
    const res = await fetch(`${this.apiUrl}/proxies/${encodeURIComponent(name)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ enabled })
    });
    if (!res.ok) throw new Error(`Falha PATCH proxy enabled=${enabled}: ${res.status}`);
  }

  async addToxic(
    proxyName: string,
    toxic: {
      name: string;
      type: 'latency' | 'reset_peer' | 'timeout';
      stream?: 'upstream' | 'downstream';
      attributes: Record<string, number>;
    }
  ): Promise<void> {
    const res = await fetch(`${this.apiUrl}/proxies/${encodeURIComponent(proxyName)}/toxics`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: toxic.name,
        type: toxic.type,
        stream: toxic.stream ?? 'downstream',
        toxicity: 1.0,
        attributes: toxic.attributes
      })
    });
    if (!res.ok) {
      throw new Error(`Falha ao adicionar toxic '${toxic.name}': ${res.status} ${await res.text()}`);
    }
  }

  async removeToxic(proxyName: string, toxicName: string): Promise<void> {
    await fetch(
      `${this.apiUrl}/proxies/${encodeURIComponent(proxyName)}/toxics/${encodeURIComponent(toxicName)}`,
      { method: 'DELETE' }
    );
  }

  async stop(): Promise<void> {
    if (!this.proc) return;
    const child = this.proc;
    this.proc = null;
    child.kill('SIGTERM');
    await new Promise<void>((resolveStop) => {
      const t = setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
        resolveStop();
      }, 1500);
      child.once('exit', () => {
        clearTimeout(t);
        resolveStop();
      });
    });
  }
}
