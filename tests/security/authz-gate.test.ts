import { describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { signAdminStepUp } from '../../src/security/stepup.js';

describe('Security Gate: Autorização, RBAC, Step-Up e Controle de Sessão', () => {
  it('bloqueia acesso não autorizado, escalação de privilégio, lockout e token revogado', async () => {
    const ctx = await buildApp({ dbPath: ':memory:' });
    const baseUrl = await ctx.app.listen({ host: '127.0.0.1', port: 0 });
    try {
      // 1. Tentativa de auto-atribuição de role admin no registro público
      const escRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'attacker@core-zero.local',
          password: 'AttackerPassword!2026',
          role: 'admin'
        })
      });
      expect(escRes.status).toBe(403);

      // 2. Registro legítimo de player e admin
      await fetch(`${baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'player-authz@core-zero.local',
          password: 'PlayerPassword!2026'
        })
      });
      const playerLogin = (await (
        await fetch(`${baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            email: 'player-authz@core-zero.local',
            password: 'PlayerPassword!2026'
          })
        })
      ).json()) as { token: string };

      const adminUser = ctx.auth.register({
        email: 'admin-authz@core-zero.local',
        password: 'AdminPassword!2026',
        role: 'admin',
        allowPrivilegedBootstrap: true,
        correlationId: 'authz_admin'
      });
      const adminLogin = (await (
        await fetch(`${baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            email: 'admin-authz@core-zero.local',
            password: 'AdminPassword!2026'
          })
        })
      ).json()) as { token: string };

      // 3. Player tentando rota administrativa -> 403
      const playerToAdmin = await fetch(`${baseUrl}/api/v1/admin/invariants`, {
        headers: { authorization: `Bearer ${playerLogin.token}` }
      });
      expect(playerToAdmin.status).toBe(403);

      // 4. Admin sem X-Admin-StepUp -> 403
      const adminWithoutStepUp = await fetch(`${baseUrl}/api/v1/admin/invariants`, {
        headers: { authorization: `Bearer ${adminLogin.token}` }
      });
      expect(adminWithoutStepUp.status).toBe(403);

      // 5. Admin com X-Admin-StepUp válido -> 200
      const adminWithStepUp = await fetch(`${baseUrl}/api/v1/admin/invariants`, {
        headers: {
          authorization: `Bearer ${adminLogin.token}`,
          'x-admin-stepup': signAdminStepUp({
            secrets: ctx.secrets,
            userId: adminUser.id,
            method: 'GET',
            path: '/api/v1/admin/invariants'
          })
        }
      });
      expect(adminWithStepUp.status).toBe(200);

      // 6. Logout revoga sessão; reuso do token revogado -> 401 + evento de risco
      const logoutRes = await fetch(`${baseUrl}/api/v1/auth/logout`, {
        method: 'POST',
        headers: { authorization: `Bearer ${playerLogin.token}` }
      });
      expect(logoutRes.status).toBe(200);

      const reusedAfterLogout = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { authorization: `Bearer ${playerLogin.token}` }
      });
      expect(reusedAfterLogout.status).toBe(401);

      // 7. Múltiplas falhas de login -> lockout 423
      for (let i = 0; i < 5; i++) {
        const failRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            email: 'player-authz@core-zero.local',
            password: 'WrongPassword!999'
          })
        });
        expect(failRes.status).toBe(401);
      }
      const lockedRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'player-authz@core-zero.local',
          password: 'PlayerPassword!2026'
        })
      });
      expect(lockedRes.status).toBe(423);
    } finally {
      await ctx.close();
    }
  });
});
