import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PaymentProviderName, SimulationMode } from './provider.js';
import type { PaymentState } from './state-machine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export interface PaymentScenarioFixture {
  id: string;
  name: string;
  provider: PaymentProviderName;
  amountMinor: number;
  reportedAmountMinor?: number;
  simulationMode: SimulationMode;
  delayMs?: number;
  timeoutMs?: number;
  failAttempts?: number;
  maxRetries?: number;
  expectedFinalState: PaymentState;
  expectedCreditedMinor: number;
}

export function loadPaymentScenarioFixtures(): PaymentScenarioFixture[] {
  const path = resolve(__dirname, '../../fixtures/payment-scenarios.json');
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as {
    scenarios: PaymentScenarioFixture[];
  };
  return parsed.scenarios;
}
