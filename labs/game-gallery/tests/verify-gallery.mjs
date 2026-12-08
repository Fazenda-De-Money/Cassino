import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/curto-circuito/Documentos/DEV/core-zero-t04-player-mobile/apps/player/node_modules/@playwright/test');

const BASE = 'http://127.0.0.1:4308';
const PREVIEWS = path.resolve(import.meta.dirname, '../public/previews');
const REPORT_JSON = path.resolve(import.meta.dirname, '../.runtime/verify-results.json');

fs.mkdirSync(PREVIEWS, { recursive: true });
fs.mkdirSync(path.dirname(REPORT_JSON), { recursive: true });

const results = [];
const browser = await chromium.launch({ headless: true, executablePath: '/usr/bin/google-chrome' });

async function openWrapped(id, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const pageErrors = [];
  const netState = { rgsAuth: false, rgsPlay: false };
  page.on('pageerror', (e) => pageErrors.push(e.message));
  page.on('response', (res) => {
    if (res.url().includes('/wallet/authenticate') && res.status() === 200) netState.rgsAuth = true;
    if (res.url().includes('/wallet/play') && res.status() === 200) netState.rgsPlay = true;
  });

  await page.goto(`${BASE}/play/${id}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForSelector('iframe#game-frame', { timeout: 15000 });
  const handle = await page.locator('iframe#game-frame').elementHandle();
  const frame = await handle.contentFrame();
  await frame.waitForLoadState('domcontentloaded').catch(() => {});
  await page.waitForTimeout(1800);
  return { context, page, frame, pageErrors, netState };
}

async function checkMobileWrapper(page) {
  await page.getByRole('button', { name: /Celular/i }).click();
  await page.waitForTimeout(300);
  const box = await page.locator('iframe#game-frame').boundingBox();
  const barBox = await page.locator('header.bar').boundingBox();
  return {
    mobileWidth: Math.round(box?.width || 0),
    barHeight: Math.round(barBox?.height || 0),
    noOverlap: box && barBox ? box.y >= barBox.y + barBox.height - 1 : false,
  };
}

function record(id, detail) {
  results.push({ id, ...detail });
  console.log(`[VERIFY] ${id}:`, JSON.stringify(detail));
}

try {
  await fetch(`${BASE}/api/evaluations`, { method: 'DELETE' });

  // 1. Plinko (AnsonH)
  {
    const { context, page, frame, pageErrors } = await openWrapped('ansonh-plinko');
    await page.waitForTimeout(1000);
    const balBefore = await frame.locator('body').innerText();
    const selects = frame.locator('select');
    if ((await selects.count()) >= 1) await selects.first().selectOption({ index: 1 }).catch(() => {});
    await frame.locator('button').filter({ hasText: /drop|bet|play/i }).first().click();
    await page.waitForTimeout(1400);
    await page.locator('iframe#game-frame').screenshot({ path: path.join(PREVIEWS, 'ansonh-plinko.png') });
    await page.waitForTimeout(2600);
    const balAfter = await frame.locator('body').innerText();
    const mob = await checkMobileWrapper(page);
    record('ansonh-plinko', { canvasCount: await frame.locator('canvas').count(), uiChanged: balBefore !== balAfter, ...mob, pageErrors });
    await context.close();
  }

  // 2. Mines (VFair)
  {
    const { context, page, frame, pageErrors } = await openWrapped('vfair-mines');
    const sel = frame.locator('select').first();
    if ((await sel.count()) > 0) await sel.selectOption('3').catch(() => {});
    await frame.locator('button').filter({ hasText: /place bet|\bbet\b/i }).first().click();
    await page.waitForTimeout(900);
    const tiles = frame.locator('button[data-testid*="tile"], [class*="tile"] button, [class*="cell"] button, [class*="grid"] button');
    let revealed = 0;
    const n = await tiles.count();
    for (let i = 0; i < Math.min(3, n); i++) {
      if (!(await tiles.nth(i).isDisabled().catch(() => false))) {
        await tiles.nth(i).click().catch(() => {});
        revealed++;
        await page.waitForTimeout(450);
      }
    }
    await page.locator('iframe#game-frame').screenshot({ path: path.join(PREVIEWS, 'vfair-mines.png') });
    const cashout = frame.locator('button').filter({ hasText: /cash out|cashout/i }).first();
    const didCashout = (await cashout.count()) > 0 && !(await cashout.isDisabled().catch(() => true));
    if (didCashout) {
      await cashout.click();
      await page.waitForTimeout(600);
    }
    const nextBetReady = !(await frame.locator('button').filter({ hasText: /place bet|\bbet\b/i }).first().isDisabled().catch(() => true));
    const mob = await checkMobileWrapper(page);
    record('vfair-mines', { tiles: n, revealed, didCashout, nextBetReady, ...mob, pageErrors });
    await context.close();
  }

  // 3..6 Stake Engine Web SDK (Lines, Ways, Cluster, Scatter Pays)
  for (const id of ['stake-lines', 'stake-ways', 'stake-cluster', 'stake-scatter']) {
    const { context, page, frame, pageErrors, netState } = await openWrapped(id);
    await page.waitForTimeout(4500);
    const canvas = frame.locator('canvas').first();
    const hasCanvas = (await canvas.count()) > 0;
    const box = await canvas.boundingBox();
    if (box) {
      await canvas.click({ position: { x: Math.round(box.width * 0.5), y: Math.round(box.height * 0.5) } });
      await page.waitForTimeout(2500);
      await canvas.click({ position: { x: Math.round(box.width * 0.514), y: Math.round(box.height * 0.93) } });
      await page.waitForTimeout(3500);
      if (!netState.rgsPlay) {
        await page.keyboard.press('Space');
        await page.waitForTimeout(3000);
      }
    }
    await page.locator('iframe#game-frame').screenshot({ path: path.join(PREVIEWS, `${id}.png`) });
    const mob = await checkMobileWrapper(page);
    record(id, { hasCanvas, rgsAuth: netState.rgsAuth, rgsPlay: netState.rgsPlay, ...mob, pageErrors });
    await context.close();
    if (!netState.rgsAuth || !netState.rgsPlay) throw new Error(`${id} falhou no RGS`);
  }

  // 7. Parol Nights (base + debug Free Spins / Hold & Win)
  {
    const { context, page, frame, pageErrors } = await openWrapped('parol-nights');
    await page.waitForTimeout(2500);
    const canvas = frame.locator('canvas').first();
    const box = await canvas.boundingBox();
    if (box) await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await page.keyboard.press('Space');
    await page.waitForTimeout(1600);
    const dbg = frame.locator('details#dbg');
    let debugTriggered = false;
    if ((await dbg.count()) > 0) {
      await dbg.locator('summary').click();
      const sel = dbg.locator('select[data-k="force"]');
      const opts = await sel.locator('option').allInnerTexts();
      const fsOpt = opts.find((o) => /free|hold/i.test(o)) || opts[0];
      if (fsOpt) await sel.selectOption(fsOpt);
      await dbg.locator('button[data-k="arm"]').click();
      await page.keyboard.press('Space');
      await page.waitForTimeout(2000);
      debugTriggered = true;
    }
    await page.locator('iframe#game-frame').screenshot({ path: path.join(PREVIEWS, 'parol-nights.png') });
    const mob = await checkMobileWrapper(page);
    record('parol-nights', { hasCanvas: (await canvas.count()) > 0, debugTriggered, ...mob, pageErrors });
    await context.close();
  }

  // 8. Galeria Home (7 jogos, 0/7 avaliados, persistência e exportação MD)
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(BASE, { waitUntil: 'networkidle' });
    const totalCards = await page.locator('article.card').count();
    const initiallyChecked = await page.locator('input[type="radio"]:checked').count();

    const minesCard = page.locator('article.card[data-game-id="vfair-mines"]');
    await minesCard.locator('input[value="Implementar com ajustes"]').check();
    await minesCard.locator('textarea.notes-input').fill('manter Mines com casas maiores no mobile');
    await page.waitForTimeout(600);
    await page.reload({ waitUntil: 'networkidle' });

    const persistedNotes = await page.locator('article.card[data-game-id="vfair-mines"] textarea.notes-input').inputValue();
    const persistedChecked = await page.locator('input[type="radio"]:checked').count();

    await page.locator('#btn-export-preview').click();
    await page.waitForTimeout(400);
    const mdText = await page.locator('#export-markdown-text').inputValue();
    await page.locator('#btn-close-dialog').click();

    await fetch(`${BASE}/api/evaluations`, { method: 'DELETE' });
    await page.reload({ waitUntil: 'networkidle' });
    const resetChecked = await page.locator('input[type="radio"]:checked').count();
    await page.screenshot({ path: path.join(PREVIEWS, 'gallery-home.png'), fullPage: false });

    record('gallery-persistence', {
      totalCards,
      initiallyChecked,
      persistedChecked,
      persistedNotesOk: persistedNotes.includes('casas maiores'),
      exportMdOk: mdText.includes('Implementar com ajustes'),
      resetChecked,
    });
    if (totalCards !== 7) throw new Error(`Esperado 7 cards na galeria, encontrado ${totalCards}`);
    await context.close();
  }

  fs.writeFileSync(REPORT_JSON, JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
