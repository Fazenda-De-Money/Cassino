import fs from 'node:fs';
import path from 'node:path';
import { DECISIONS, GAMES } from './catalog.mjs';

const DATA_DIR = path.resolve(import.meta.dirname, '../data');
const EVAL_FILE = path.join(DATA_DIR, 'evaluations.json');

const VALID_DECISIONS = new Set(['', ...DECISIONS]);

function ensureDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export function readEvaluations() {
  ensureDir();
  if (!fs.existsSync(EVAL_FILE)) {
    return {};
  }
  try {
    const raw = fs.readFileSync(EVAL_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function writeEvaluation(gameId, payload) {
  const canonical = GAMES.find((g) => g.id === gameId);
  if (!canonical) {
    throw new Error(`Jogo desconhecido: ${gameId}`);
  }
  const targetId = canonical.aliasOf || canonical.id;
  const decision = typeof payload?.decision === 'string' ? payload.decision.trim() : '';
  if (!VALID_DECISIONS.has(decision)) {
    throw new Error(`Decisão inválida: ${decision}`);
  }
  const notes = typeof payload?.notes === 'string' ? payload.notes.slice(0, 4000) : '';
  const all = readEvaluations();
  if (!decision && !notes.trim()) {
    delete all[targetId];
  } else {
    all[targetId] = {
      decision,
      notes,
      updatedAt: new Date().toISOString(),
    };
  }
  ensureDir();
  const tmp = `${EVAL_FILE}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(all, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, EVAL_FILE);
  return all;
}

export function resetEvaluations() {
  ensureDir();
  fs.writeFileSync(EVAL_FILE, '{}\n', 'utf8');
  return {};
}

export function exportEvaluationsMarkdown() {
  const all = readEvaluations();
  const primaryGames = GAMES.filter((g) => !g.aliasOf);
  const groups = [...DECISIONS, 'Sem decisão'];
  const lines = [
    '# Avaliação de Jogos — Galeria Local CORE_ZERO',
    '',
    `Gerado em: ${new Date().toISOString()}`,
    `Galeria local: http://localhost:4308`,
    '',
  ];

  for (const group of groups) {
    const items = primaryGames.filter((g) => {
      const ev = all[g.id];
      const dec = ev?.decision || '';
      return group === 'Sem decisão' ? !dec : dec === group;
    });
    if (items.length === 0) continue;
    lines.push(`## ${group} (${items.length})`, '');
    for (const game of items) {
      const ev = all[game.id] || {};
      const localUrl = game.desktopCmd
        ? `Desktop: \`${game.desktopCmd}\``
        : `http://localhost:4308/play/${game.id}`;
      lines.push(`- **${game.name}**`);
      lines.push(`  - Origem: ${game.origin}`);
      lines.push(`  - Acesso local: ${localUrl}`);
      lines.push(`  - O que deve ser melhorado?: ${ev.notes?.trim() ? ev.notes.trim().replace(/\n+/g, ' ') : '_Sem anotações_'}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}
