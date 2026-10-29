import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import type {
  FinancialCoreTransaction,
  FinancialCoreWallet
} from '../../src/payments/financial-core/contracts.js';
import {
  FinancialCoreMockStore,
  type MockCallResult,
  type MockFinancialCoreFaultState
} from './financial-core-mock-store.js';

/**
 * TEST_ONLY_FINANCIAL_CORE_MOCK
 *
 * Servidor HTTP simulado exclusivo para suítes de teste e benchmark local do Terminal 4.
 * NÃO representa o serviço real Financial Core (Terminal 1 / PostgreSQL) e NÃO realiza
 * liquidação monetária real. Bind restrito a 127.0.0.1.
 */
export class FinancialCoreMockServer {
  private server: http.Server | null = null;
  private readonly store = new FinancialCoreMockStore();

  public readonly clientKey = 'sim_only_fc_client_key_test';
  public readonly adminKey = 'sim_only_fc_admin_key_test';
  public baseUrl = '';

  get faults(): MockFinancialCoreFaultState {
    return this.store.faults;
  }

  async start(port = 0): Promise<string> {
    if (this.server) return this.baseUrl;
    this.server = http.createServer((req, res) => {
      void this.handleRequest(req, res);
    });
    await new Promise<void>((resolveStart) => {
      this.server!.listen(port, '127.0.0.1', () => resolveStart());
    });
    const addr = this.server.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Falha ao obter porta loopback do mock Financial Core');
    }
    this.baseUrl = `http://127.0.0.1:${addr.port}`;
    return this.baseUrl;
  }

  async stop(): Promise<void> {
    if (!this.server) return;
    this.server.closeAllConnections?.();
    await new Promise<void>((resolveStop, rejectStop) => {
      this.server!.close((err) => (err ? rejectStop(err) : resolveStop()));
    });
    this.server = null;
    this.baseUrl = '';
  }

  seedWallet(wallet: FinancialCoreWallet): void {
    this.store.seedWallet(wallet);
  }

  tamperTransactionAmount(txId: string, newAmount: number): void {
    this.store.tamperTransactionAmount(txId, newAmount);
  }

  tamperWalletOwner(walletId: string, newOwnerId: string): void {
    this.store.tamperWalletOwner(walletId, newOwnerId);
  }

  deleteTransactionForTest(txId: string): void {
    this.store.deleteTransactionForTest(txId);
  }

  listAllTransactions(): FinancialCoreTransaction[] {
    return this.store.listAllTransactions();
  }

  private async handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const method = req.method ?? 'GET';
    const rawUrl = new URL(req.url ?? '/', this.baseUrl || 'http://127.0.0.1');
    const path = rawUrl.pathname;

    if (this.faults.delayNextMs > 0) {
      const delay = this.faults.delayNextMs;
      this.faults.delayNextMs = 0;
      await new Promise((r) => setTimeout(r, delay));
    }

    if (this.faults.corruptNextResponse) {
      this.faults.corruptNextResponse = false;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{corrupted_json_from_test_mock');
      return;
    }

    if (
      this.faults.nextStatusOverride &&
      path.startsWith(this.faults.nextStatusOverride.pathPrefix)
    ) {
      const ov = this.faults.nextStatusOverride;
      this.faults.nextStatusOverride = null;
      this.sendJson(res, ov.status, { code: ov.code, error: ov.error });
      return;
    }

    if (method === 'GET' && path === '/healthz') {
      this.sendJson(res, 200, { status: 'ok', testMockOnly: true });
      return;
    }

    if (method === 'GET' && path === '/readyz') {
      if (this.faults.readyPostgresDown) {
        this.sendJson(res, 503, { status: 'unavailable', postgres: 'down' });
        return;
      }
      this.sendJson(res, 200, { status: 'ready', postgres: 'up', redis: 'up' });
      return;
    }

    const role = this.authenticate(req);
    if (!role) {
      this.sendJson(res, 401, {
        code: 'unauthorized',
        error: 'valid API key or bearer token required'
      });
      return;
    }

    const bodyText = await this.readBody(req);
    const parsedBody = bodyText.length > 0 ? (JSON.parse(bodyText) as Record<string, unknown>) : {};
    const idemKey = String(req.headers['idempotency-key'] ?? '').trim();

    if (method === 'POST' && path === '/v1/wallets') {
      this.sendResult(req, res, this.store.createWallet(idemKey, parsedBody, bodyText));
      return;
    }

    const ownerMatch = path.match(/^\/v1\/owners\/([^/]+)\/wallet$/);
    if (method === 'GET' && ownerMatch) {
      const currency = rawUrl.searchParams.get('currency') || 'FCRED';
      const wallet = this.store.getWalletByOwner(decodeURIComponent(ownerMatch[1]!), currency);
      if (!wallet) {
        this.sendJson(res, 404, { code: 'wallet_not_found', error: 'wallet not found' });
        return;
      }
      this.sendJson(res, 200, wallet);
      return;
    }

    const walletMatch = path.match(/^\/v1\/wallets\/([^/]+)$/);
    if (method === 'GET' && walletMatch) {
      const wallet = this.store.getWallet(walletMatch[1]!);
      if (!wallet) {
        this.sendJson(res, 404, { code: 'wallet_not_found', error: 'wallet not found' });
        return;
      }
      this.sendJson(res, 200, wallet);
      return;
    }

    const entriesMatch = path.match(/^\/v1\/wallets\/([^/]+)\/entries$/);
    if (method === 'GET' && entriesMatch) {
      const wallet = this.store.getWallet(entriesMatch[1]!);
      if (!wallet) {
        this.sendJson(res, 404, { code: 'wallet_not_found', error: 'wallet not found' });
        return;
      }
      this.sendJson(res, 200, {
        items: this.store.listWalletEntries(wallet.id),
        next_cursor: null,
        has_more: false
      });
      return;
    }

    const txGetMatch = path.match(/^\/v1\/transactions\/([^/]+)$/);
    if (method === 'GET' && txGetMatch) {
      const tx = this.store.getTransaction(txGetMatch[1]!);
      if (!tx) {
        this.sendJson(res, 404, { code: 'transaction_not_found', error: 'transaction not found' });
        return;
      }
      this.sendJson(res, 200, tx);
      return;
    }

    if (role !== 'admin') {
      this.sendJson(res, 403, { code: 'forbidden', error: 'admin privileges required' });
      return;
    }

    if (method === 'POST' && path === '/v1/grants') {
      this.sendResult(req, res, this.store.grantCredits(idemKey, parsedBody, bodyText));
      return;
    }

    const reverseMatch = path.match(/^\/v1\/transactions\/([^/]+)\/reverse$/);
    if (method === 'POST' && reverseMatch) {
      this.sendResult(
        req,
        res,
        this.store.reverseTransaction(idemKey, reverseMatch[1]!, parsedBody, bodyText)
      );
      return;
    }

    if (method === 'GET' && path === '/v1/reconciliations') {
      this.sendJson(res, 200, { items: [] });
      return;
    }

    this.sendJson(res, 404, { code: 'not_found', error: 'endpoint not found' });
  }

  private authenticate(req: IncomingMessage): 'admin' | 'client' | null {
    const apiKey = String(req.headers['x-api-key'] ?? '').trim();
    if (apiKey === this.adminKey) return 'admin';
    if (apiKey === this.clientKey) return 'client';
    const authz = String(req.headers.authorization ?? '').trim();
    if (authz.toLowerCase().startsWith('bearer ')) {
      const token = authz.slice(7).trim();
      if (token === this.adminKey) return 'admin';
      if (token === this.clientKey) return 'client';
    }
    return null;
  }

  private async readBody(req: IncomingMessage): Promise<string> {
    const chunks: Buffer[] = [];
    for await (const c of req) {
      chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
    }
    return Buffer.concat(chunks).toString('utf8');
  }

  private sendResult(req: IncomingMessage, res: ServerResponse, result: MockCallResult): void {
    if (result.dropSocketAfterCommit) {
      req.socket.destroy();
      return;
    }
    if (result.replayed) {
      res.setHeader('Idempotent-Replay', 'true');
    }
    this.sendJson(res, result.status, result.body);
  }

  private sendJson(res: ServerResponse, status: number, payload: unknown): void {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(payload));
  }
}
