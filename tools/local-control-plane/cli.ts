import { pathToFileURL } from 'node:url';
import { loadServiceManifest } from './config/loader.js';
import {
  runDoctorCommand,
  runHealthCommand,
  runInventoryCommand,
  runLogsCommand,
  runReportCommand,
  runStatusCommand
} from './commands/inspect.js';
import {
  runRestartCommand,
  runStartCommand,
  runStopCommand
} from './commands/lifecycle.js';
import { runQuickSuiteCommand } from './commands/lifecycle.js';

export interface ParsedCliArgs {
  command: string;
  json: boolean;
  serviceId?: string;
  lines: number;
  suite: string;
  manifestPath?: string;
}

export function parseControlPlaneArgs(rawArgv: string[]): ParsedCliArgs {
  const argv = rawArgv[0] === '--' ? rawArgv.slice(1) : rawArgv;
  const command = argv[0] ?? 'status';
  let json = false;
  let serviceId: string | undefined;
  let lines = 40;
  let suite = 'all';
  let manifestPath: string | undefined;

  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') json = true;
    else if (arg === '--service' && argv[i + 1]) serviceId = argv[++i];
    else if (arg === '--lines' && argv[i + 1]) lines = Number(argv[++i]) || 40;
    else if (arg === '--suite' && argv[i + 1]) suite = argv[++i] ?? 'all';
    else if (arg === '--manifest' && argv[i + 1]) manifestPath = argv[++i];
  }
  return { command, json, serviceId, lines, suite, manifestPath };
}

export async function runControlPlaneCli(argv: string[]): Promise<number> {
  const opts = parseControlPlaneArgs(argv);
  const loaded = loadServiceManifest({ manifestPath: opts.manifestPath });

  switch (opts.command) {
    case 'status':
      return runStatusCommand(loaded, opts.json);
    case 'inventory':
      return runInventoryCommand(loaded, opts.json);
    case 'start':
      return runStartCommand(loaded, opts.serviceId, opts.json);
    case 'stop':
      return runStopCommand(loaded, opts.serviceId, opts.json);
    case 'restart':
      return runRestartCommand(loaded, opts.serviceId, opts.json);
    case 'health':
      return runHealthCommand(loaded, opts.json);
    case 'doctor':
      return runDoctorCommand(loaded, opts.json);
    case 'logs':
      return runLogsCommand(loaded, opts.serviceId, opts.lines, opts.json);
    case 'test':
      return runQuickSuiteCommand(loaded, opts.suite, opts.json);
    case 'report':
      return runReportCommand(loaded, opts.json);
    default:
      console.error(
        `Comando desconhecido '${opts.command}'. Use: status | inventory | start | stop | restart | health | doctor | logs | test | report`
      );
      return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runControlPlaneCli(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((err) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exitCode = 1;
    });
}
