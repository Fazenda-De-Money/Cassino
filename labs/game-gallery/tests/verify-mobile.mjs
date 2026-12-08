import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/curto-circuito/Documentos/DEV/core-zero-t04-player-mobile/apps/player/node_modules/@playwright/test');

const BASE = 'http://127.0.0.1:4308';
const PREVIEWS = path.resolve(import.meta.dirname, '../public/previews');
const browser = await chromium.launch({ headless: true, executablePath: '/usr/bin/google-chrome' });

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

try {
  // 1. Lobby /mobile em 390x844
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(`${BASE}/mobile`, { waitUntil: 'networkidle' });

    const countAll = await page.locator('a.m-card').count();
    const radios = await page.locator('input[type="radio"]').count();
    const textareas = await page.locator('textarea').count();
    const chips = await page.locator('.url-chip').count();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

    await page.locator('.m-filter[data-cat="originais"]').click();
    const countOrig = await page.locator('a.m-card').count();
    await page.locator('.m-filter[data-cat="slots"]').click();
    const countSlots = await page.locator('a.m-card').count();
    await page.locator('.m-filter[data-cat="todos"]').click();
    const countBackAll = await page.locator('a.m-card').count();
    await page.screenshot({ path: path.join(PREVIEWS, 'mobile-lobby.png') });

    assert(countAll === 7 && countOrig === 2 && countSlots === 5 && countBackAll === 7, `Contagens inesperadas: all=${countAll} orig=${countOrig} slots=${countSlots}`);
    assert(radios === 0 && textareas === 0 && chips === 0, 'Lobby mobile expôs controles de avaliação/técnicos');
    assert(!overflow, 'Lobby mobile possui scroll horizontal');
    assert(errs.length === 0, `Erros JS no lobby mobile: ${errs.join('; ')}`);
    console.log('[MOBILE] lobby-390:', JSON.stringify({ countAll, countOrig, countSlots, overflow, errs }));

    // Fluxo 1 clique -> Plinko e volta
    await page.locator('a.m-card[href="/mobile/play/ansonh-plinko"]').click();
    await page.waitForSelector('iframe#m-frame', { timeout: 10000 });
    await page.waitForTimeout(1800);
    const bar = await page.locator('.m-play-bar').boundingBox();
    const frameBox = await page.locator('iframe#m-frame').boundingBox();
    const frame = await (await page.locator('iframe#m-frame').elementHandle()).contentFrame();
    await frame.locator('button').filter({ hasText: /drop|bet|play/i }).first().click();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(PREVIEWS, 'mobile-play-plinko.png') });
    assert(Math.round(bar.height) === 44 && frameBox.y >= bar.y + bar.height - 1, 'Barra mobile sobrepôs ou altura != 44');
    await page.locator('a.m-back-btn').click();
    await page.waitForURL('**/mobile');
    console.log('[MOBILE] 1-click-plinko:', JSON.stringify({ barH: Math.round(bar.height), backOk: page.url().endsWith('/mobile') }));
    await ctx.close();
  }

  // 2. Centralização no desktop (1440x900)
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/mobile`, { waitUntil: 'networkidle' });
    const box = await page.locator('.phone-shell').boundingBox();
    await page.screenshot({ path: path.join(PREVIEWS, 'mobile-desktop-frame.png') });
    assert(Math.round(box.width) === 390 && box.x > 400, `Phone shell desktop não centralizado: ${JSON.stringify(box)}`);
    console.log('[MOBILE] desktop-frame:', JSON.stringify({ width: Math.round(box.width), x: Math.round(box.x) }));
    await ctx.close();
  }

  // 3. Jogabilidade mobile nos outros 6 escolhidos
  for (const id of ['vfair-mines', 'stake-lines', 'stake-ways', 'stake-cluster', 'stake-scatter', 'parol-nights']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errs = [];
    let rgsAuth = false;
    let rgsPlay = false;
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('response', (r) => {
      if (r.url().includes('/wallet/authenticate') && r.status() === 200) rgsAuth = true;
      if (r.url().includes('/wallet/play') && r.status() === 200) rgsPlay = true;
    });
    await page.goto(`${BASE}/mobile/play/${id}`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('iframe#m-frame', { timeout: 10000 });
    const frame = await (await page.locator('iframe#m-frame').elementHandle()).contentFrame();
    await page.waitForTimeout(id.startsWith('stake-') ? 4800 : 2400);

    if (id === 'vfair-mines') {
      const hasBetBtn = (await frame.locator('button').filter({ hasText: /place bet|\bbet\b/i }).count()) > 0;
      await page.screenshot({ path: path.join(PREVIEWS, 'mobile-play-mines.png') });
      assert(hasBetBtn, 'Mines mobile sem botão de aposta');
      console.log(`[MOBILE] ${id}:`, JSON.stringify({ hasBetBtn, errs }));
    } else if (id.startsWith('stake-')) {
      const cv = frame.locator('canvas').first();
      const canvasCount = await frame.locator('canvas').count();
      const box = await cv.boundingBox();
      if (box) {
        await cv.click({ position: { x: Math.round(box.width * 0.5), y: Math.round(box.height * 0.5) } });
        await page.waitForTimeout(2000);
        await page.keyboard.press('Space');
        await page.waitForTimeout(1500);
      }
      if (id === 'stake-lines') await page.screenshot({ path: path.join(PREVIEWS, 'mobile-play-lines.png') });
      if (id === 'stake-cluster') await page.screenshot({ path: path.join(PREVIEWS, 'mobile-play-cluster.png') });
      assert(rgsAuth && canvasCount >= 1, `${id} mobile falhou (rgsAuth=${rgsAuth}, canvas=${canvasCount})`);
      console.log(`[MOBILE] ${id}:`, JSON.stringify({ canvasCount, rgsAuth, rgsPlay, errs }));
    } else {
      const canvasCount = await frame.locator('canvas').count();
      const dbgCount = await frame.locator('#dbg').count();
      await page.screenshot({ path: path.join(PREVIEWS, 'mobile-play-parol.png') });
      assert(canvasCount >= 1 && dbgCount === 0, `${id} falhou no modo clean mobile: canvas=${canvasCount}, dbg=${dbgCount}`);
      console.log(`[MOBILE] ${id}:`, JSON.stringify({ canvasCount, dbgCount, errs }));
    }
    assert(errs.length === 0, `${id} teve pageErrors: ${errs.join('; ')}`);
    await ctx.close();
  }

  // 4. Galeria principal (/) com 7 cards e link para /mobile
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(BASE, { waitUntil: 'networkidle' });
    const mobileLink = await page.locator('a[href="/mobile"]').count();
    const cardCount = await page.locator('article.card').count();
    const checked = await page.locator('input[type="radio"]:checked').count();
    assert(mobileLink >= 1 && cardCount === 7 && checked === 0, `Galeria principal inválida: cards=${cardCount} mobileLink=${mobileLink} checked=${checked}`);
    console.log('[MOBILE] home-link-check:', JSON.stringify({ cardCount, mobileLink, checked }));
    await ctx.close();
  }
} finally {
  await browser.close();
}
