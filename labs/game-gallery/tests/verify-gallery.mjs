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
  const consoleErrors = [];
  const netState = { rgsAuth: false, rgsPlay: false };
  page.on('pageerror', (e) => pageErrors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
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
  return { context, page, frame, pageErrors, consoleErrors, netState };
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
  // Limpar avaliações antes do teste de persistência
  await fetch(`${BASE}/api/evaluations`, { method: 'DELETE' });

  // 1. VFair Limbo
  {
    const { context, page, frame, pageErrors } = await openWrapped('vfair-limbo');
    const inputs = frame.locator('input');
    const balInput = inputs.nth(0);
    const targetInput = inputs.nth(3);
    const balBefore = await balInput.inputValue().catch(() => '');
    await targetInput.fill('1.50').catch(() => {});
    const targetAfterFill = await targetInput.inputValue().catch(() => '');
    await frame.locator('button').filter({ hasText: /place bet|\bbet\b/i }).first().click();
    await page.waitForTimeout(2200);
    await page.locator('iframe#game-frame').screenshot({ path: path.join(PREVIEWS, 'vfair-limbo.png') });
    const txt = (await frame.locator('body').innerText()).replace(/\s+/g, ' ');
    const balAfter = await balInput.inputValue().catch(() => '');
    const mob = await checkMobileWrapper(page);
    record('vfair-limbo', { targetAfterFill, balBefore, balAfter, hasMultiplier: /\d+\.\d+×/.test(txt), ...mob, pageErrors });
    await context.close();
  }

  // 2. VFair Mines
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

  // 3. VFair Plinko
  {
    const { context, page, frame, pageErrors } = await openWrapped('vfair-plinko');
    const balInput = frame.locator('input').nth(0);
    const balBefore = await balInput.inputValue().catch(() => '');
    const riskTrigger = frame.locator('button[role="combobox"]').first();
    if ((await riskTrigger.count()) > 0) {
      await riskTrigger.click();
      const opt = frame.getByRole('option', { name: /high/i }).first();
      if ((await opt.count()) > 0) await opt.click();
      else await page.keyboard.press('Escape');
    }
    await frame.locator('button').filter({ hasText: /place bet|\bbet\b/i }).first().click();
    await page.waitForTimeout(1000);
    await page.locator('iframe#game-frame').screenshot({ path: path.join(PREVIEWS, 'vfair-plinko.png') });
    await page.waitForTimeout(3500);
    const balAfter = await balInput.inputValue().catch(() => '');
    const canvasCount = await frame.locator('canvas').count();
    const mob = await checkMobileWrapper(page);
    record('vfair-plinko', { balBefore, balAfter, balanceUpdated: balBefore !== balAfter, canvasCount, ...mob, pageErrors });
    await context.close();
  }

  // 4. Plinko AnsonH
  {
    const { context, page, frame, pageErrors } = await openWrapped('ansonh-plinko');
    await page.waitForTimeout(1000);
    const balBefore = await frame.locator('body').innerText();
    const selects = frame.locator('select');
    if ((await selects.count()) >= 1) {
      await selects.first().selectOption({ index: 1 }).catch(() => {});
    }
    const dropBtn = frame.locator('button').filter({ hasText: /drop|bet|play/i }).first();
    await dropBtn.click();
    await page.waitForTimeout(1400);
    await page.locator('iframe#game-frame').screenshot({ path: path.join(PREVIEWS, 'ansonh-plinko.png') });
    await page.waitForTimeout(2600);
    const balAfter = await frame.locator('body').innerText();
    const mob = await checkMobileWrapper(page);
    record('ansonh-plinko', { canvasCount: await frame.locator('canvas').count(), uiChanged: balBefore !== balAfter, ...mob, pageErrors });
    await context.close();
  }

  // 5. Stake Engine Web SDK (lines, ways, cluster, scatter, price, number-picker)
  for (const id of ['stake-lines', 'stake-ways', 'stake-cluster', 'stake-scatter', 'stake-price', 'stake-number-picker']) {
    const { context, page, frame, pageErrors, netState } = await openWrapped(id);
    await page.waitForTimeout(4500);

    const canvas = frame.locator('canvas').first();
    const hasCanvas = (await canvas.count()) > 0;
    if (hasCanvas) {
      const box = await canvas.boundingBox();
      if (box) {
        // Primeiro clique no centro dispensa LoadingScreen ("PRESS ANYWHERE TO CONTINUE")
        await canvas.click({ position: { x: Math.round(box.width * 0.5), y: Math.round(box.height * 0.5) } });
        await page.waitForTimeout(2500);
        // Segundo clique no botão BET PixiJS
        await canvas.click({ position: { x: Math.round(box.width * 0.514), y: Math.round(box.height * 0.93) } });
        await page.waitForTimeout(3500);
        if (!netState.rgsPlay) {
          await page.keyboard.press('Space');
          await page.waitForTimeout(3000);
        }
      }
    } else {
      const pickBtn = frame.locator('button').filter({ hasText: /spin|play|pick|bet/i }).first();
      if ((await pickBtn.count()) > 0) await pickBtn.click().catch(() => {});
      await page.waitForTimeout(2800);
    }
    await page.locator('iframe#game-frame').screenshot({ path: path.join(PREVIEWS, `${id}.png`) });
    const mob = await checkMobileWrapper(page);
    record(id, { hasCanvas, rgsAuth: netState.rgsAuth, rgsPlay: netState.rgsPlay, bodyLen: (await frame.locator('body').innerHTML()).length, ...mob, pageErrors });
    await context.close();
    if (!netState.rgsAuth || !netState.rgsPlay) {
      throw new Error(`${id} falhou no fluxo RGS (rgsAuth=${netState.rgsAuth}, rgsPlay=${netState.rgsPlay})`);
    }
  }

  // 6. Stake Math SDK Viewers
  for (const id of ['math-lines-feature-match', 'math-fifty-fifty']) {
    const { context, page, frame, pageErrors } = await openWrapped(id);
    await page.waitForTimeout(1800);
    const eventsBefore = await frame.locator('#events-list .event-item').count();
    await frame.locator('#btn-sim').click();
    await page.waitForTimeout(1800);
    const payout = await frame.locator('#m-payout').innerText();
    const eventsAfter = await frame.locator('#events-list .event-item').count();
    await page.locator('iframe#game-frame').screenshot({ path: path.join(PREVIEWS, `${id}.png`) });
    const mob = await checkMobileWrapper(page);
    record(id, { eventsBefore, eventsAfter, payout, ...mob, pageErrors });
    await context.close();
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
    // Abrir DEBUG e forçar Free Spins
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

  // 8. Pixi Reels (4 links)
  for (const id of ['pixi-reels-spin', 'pixi-reels-stop', 'pixi-reels-cascade', 'pixi-reels-wilds']) {
    const { context, page, frame, pageErrors } = await openWrapped(id);
    await frame.evaluate(() => window.scrollTo(0, 650));
    await page.waitForTimeout(2200);
    const cv = frame.locator('canvas').first();
    let clicked = false;
    if ((await cv.count()) > 0) {
      await cv.scrollIntoViewIfNeeded().catch(() => {});
      await cv.click().catch(() => {});
      clicked = true;
    }
    await page.waitForTimeout(1500);
    await page.locator('iframe#game-frame').screenshot({ path: path.join(PREVIEWS, `${id}.png`) });
    const mob = await checkMobileWrapper(page);
    record(id, { canvasCount: await frame.locator('canvas').count(), clicked, ...mob, pageErrors });
    await context.close();
  }

  // 9. Payline (3x3)
  {
    const { context, page, frame, pageErrors } = await openWrapped('payline');
    await page.waitForTimeout(1200);
    const before = await frame.locator('body').innerText();
    await frame.locator('button').filter({ hasText: /spin/i }).first().click();
    await page.waitForTimeout(2400);
    await page.locator('iframe#game-frame').screenshot({ path: path.join(PREVIEWS, 'payline.png') });
    const after = await frame.locator('body').innerText();
    const mob = await checkMobileWrapper(page);
    record('payline', { canvasCount: await frame.locator('canvas').count(), changed: before !== after, ...mob, pageErrors });
    await context.close();
  }

  // 10. Fortune Tiger Web complementar
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const page = await context.newPage();
    await page.goto(`${BASE}/fortune-tiger-web`, { waitUntil: 'networkidle' });
    const balBefore = await page.locator('#balance').innerText();
    await page.locator('#force-bonus').click();
    await page.locator('#spin-btn').click();
    await page.waitForTimeout(700);
    const balAfter = await page.locator('#balance').innerText();
    record('fortune-tiger-web', { balBefore, balAfter, updated: balBefore !== balAfter });
    await context.close();
  }

  // 11. Galeria Home: decisões iniciais em branco, persistência pós-reload, exportação MD, reset final
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(BASE, { waitUntil: 'networkidle' });
    const initiallyChecked = await page.locator('input[type="radio"]:checked').count();

    const minesCard = page.locator('article.card[data-game-id="vfair-mines"]');
    await minesCard.locator('input[value="Implementar com ajustes"]').check();
    await minesCard.locator('textarea.notes-input').fill('aprovar o Mines, mas aumentar as casas no mobile');

    const plinkoCard = page.locator('article.card[data-game-id="vfair-plinko"]');
    await plinkoCard.locator('input[value="Implementar no CORE_ZERO"]').check();
    await plinkoCard.locator('textarea.notes-input').fill('quero o Plinko da VFair com a animacao da versao AnsonH');

    await page.waitForTimeout(600);
    await page.reload({ waitUntil: 'networkidle' });

    const persistedMines = await page.locator('article.card[data-game-id="vfair-mines"] textarea.notes-input').inputValue();
    const persistedChecked = await page.locator('input[type="radio"]:checked').count();

    await page.locator('#btn-export-preview').click();
    await page.waitForFunction(() => {
      const el = document.querySelector('#export-markdown-text');
      return el && el.value.includes('AnsonH');
    }, { timeout: 5000 }).catch(() => {});
    const mdText = await page.locator('#export-markdown-text').inputValue();
    await page.locator('#btn-close-dialog').click();

    // Limpar decisões para entrega inicial em branco para o usuário
    await fetch(`${BASE}/api/evaluations`, { method: 'DELETE' });
    await page.reload({ waitUntil: 'networkidle' });
    const resetChecked = await page.locator('input[type="radio"]:checked').count();
    await page.screenshot({ path: path.join(PREVIEWS, 'gallery-home.png'), fullPage: false });

    record('gallery-persistence', {
      initiallyChecked,
      persistedChecked,
      persistedNotesOk: persistedMines.includes('aumentar as casas no mobile'),
      exportMdOk: mdText.includes('Implementar no CORE_ZERO') && mdText.includes('AnsonH'),
      resetChecked,
    });
    await context.close();
  }

  fs.writeFileSync(REPORT_JSON, JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
