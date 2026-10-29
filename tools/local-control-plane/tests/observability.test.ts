import { describe, expect, it } from 'vitest';
import { loadServiceManifest } from '../config/loader.js';
import {
  collectLocalObservability,
  renderPrometheusMetricsText
} from '../monitoring/observability.js';

describe('Observabilidade Local (Prometheus OpenMetrics & OTel JSON)', () => {
  it('coleta métricas reais sem valores financeiros nem segredos e renderiza formato Prometheus válido', async () => {
    const loaded = loadServiceManifest();
    const obs = await collectLocalObservability(loaded);
    expect(obs.otelScope).toContain('core-zero.local-control-plane');
    expect(obs.prometheusPortBound).toBe(false);
    expect(obs.services.length).toBeGreaterThanOrEqual(8);

    const promText = renderPrometheusMetricsText(obs);
    expect(promText).toContain('core_zero_service_up{');
    expect(promText).toContain('core_zero_service_ready{');
    expect(promText).not.toContain('available_balance');
    expect(promText).not.toContain('Bearer ');
    expect(promText).not.toContain('API_KEY');
  });
});
