import { z } from 'zod';

export const ServiceStatusSchema = z.enum([
  'ONLINE',
  'OFFLINE',
  'DEGRADED',
  'NOT_CONFIGURED',
  'UNAVAILABLE'
]);
export type ServiceStatus = z.infer<typeof ServiceStatusSchema>;

export const HealthCheckSpecSchema = z.object({
  type: z.enum(['tcp', 'http']),
  livenessPath: z.string().optional(),
  readinessPath: z.string().optional(),
  expectedStatuses: z.array(z.number().int().min(100).max(599)).default([200]),
  timeoutMs: z.coerce.number().int().min(100).max(15000).default(2000)
});
export type HealthCheckSpec = z.infer<typeof HealthCheckSpecSchema>;

export const RestartPolicySchema = z.object({
  condition: z.enum(['never', 'on-failure']).default('on-failure'),
  maxRestarts: z.coerce.number().int().min(0).max(10).default(2),
  backoffMs: z.coerce.number().int().min(100).max(10000).default(500)
});
export type RestartPolicy = z.infer<typeof RestartPolicySchema>;

export const StartCommandSpecSchema = z.object({
  command: z.string().min(1),
  args: z.array(z.string()).default([]),
  cwd: z.string().min(1),
  env: z.record(z.string(), z.string()).default({})
});
export type StartCommandSpec = z.infer<typeof StartCommandSpecSchema>;

export const ServiceSpecSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  terminal: z.enum(['T1', 'T2', 'T3', 'T4', 'INFRA', 'PLAYER']),
  kind: z.enum(['infra', 'service', 'frontend', 'observability']),
  host: z.string().min(1),
  port: z.coerce.number().int().min(1).max(65535),
  worktreePath: z.string().nullable(),
  requiredPaths: z.array(z.string()).default([]),
  requiredCommand: z.string().nullable().default(null),
  dependsOn: z.array(z.string()).default([]),
  processMatchTokens: z.array(z.string()).default([]),
  health: HealthCheckSpecSchema,
  restartPolicy: RestartPolicySchema.default({
    condition: 'on-failure',
    maxRestarts: 2,
    backoffMs: 500
  }),
  startTimeoutMs: z.coerce.number().int().min(500).max(60000).default(15000),
  stopGraceMs: z.coerce.number().int().min(200).max(15000).default(5000),
  logFile: z.string().nullable().default(null),
  start: StartCommandSpecSchema.nullable().default(null),
  notes: z.string().default('')
});
export type ServiceSpec = z.infer<typeof ServiceSpecSchema>;

export const ServiceManifestSchema = z.object({
  schemaVersion: z.literal('1.0'),
  localOnly: z.literal(true),
  realMoneyEnabled: z.literal(false),
  defaultHost: z.enum(['127.0.0.1', 'localhost', '::1']).default('127.0.0.1'),
  services: z.array(ServiceSpecSchema).min(1)
});
export type ServiceManifest = z.infer<typeof ServiceManifestSchema>;

export const OwnedProcessRecordSchema = z.object({
  serviceId: z.string().min(1),
  pid: z.number().int().positive(),
  startedAt: z.string().min(1),
  command: z.string().min(1),
  cwd: z.string().min(1),
  logFile: z.string().nullable(),
  restarts: z.number().int().min(0).default(0)
});
export type OwnedProcessRecord = z.infer<typeof OwnedProcessRecordSchema>;
