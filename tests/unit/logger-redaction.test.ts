import { describe, expect, it } from 'vitest';
import { StructuredLogger } from '../../src/security/logger.js';

describe('Structured Logger & Secret Redaction', () => {
  it('redige chaves sensíveis, Bearer tokens, HMAC e prefixos sim_only_', () => {
    const lines: string[] = [];
    const logger = new StructuredLogger({
      level: 'info',
      sink: (line) => lines.push(line)
    });

    logger.info('security.test', {
      password: 'MyUltraSecretPassword123',
      authorization: 'Bearer abc.def.ghi',
      signature: 't=1700000000,v1=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      nested: {
        secret: 'sim_only_should_not_leak',
        note: 'token em texto sim_only_abc123 e Bearer xyz_token_999'
      },
      'user.id': 'usr_123'
    });

    expect(lines).toHaveLength(1);
    const raw = lines[0]!;
    expect(raw).not.toContain('MyUltraSecretPassword123');
    expect(raw).not.toContain('abc.def.ghi');
    expect(raw).not.toContain('sim_only_should_not_leak');
    expect(raw).not.toContain('sim_only_abc123');
    expect(raw).not.toContain('xyz_token_999');

    const parsed = JSON.parse(raw) as Record<string, unknown>;
    expect(parsed.password).toBe('[REDACTED]');
    expect(parsed.authorization).toBe('[REDACTED]');
    expect(parsed['user.id']).toBe('usr_123');
  });
});
