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
  // 1. Mobile lobby em 390x844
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

    assert(countAll === 13 && countOrig === 5 && countSlots === 8 && countBackAll === 13, `Contagens inesperadas: all=${countAll} orig=${countOrig} slots=${countSlots}`);
    assert(radios === 0 && textareas === 0 && chips === 0, 'Lobby mobile expôs controles de avaliação/técnicos');
    assert(!overflow, 'Lobby mobile possui scroll horizontal');
    assert(errs.length === 0, `Erros JS no lobby mobile: ${errs.join('; ')}`);
    console.log('[MOBILE] lobby-390:', JSON.stringify({ countAll, countOrig, countSlots, overflow, errs }));

    // Fluxo 1 clique -> jogar Limbo e voltar
    await page.locator('a.m-card[href="/mobile/play/vfair-limbo"]').click();
    await page.waitForSelector('iframe#m-frame', { timeout: 10000 });
    await page.waitForTimeout(2500);
    const bar = await page.locator('.m-play-bar').boundingBox();
    const frameBox = await page.locator('iframe#m-frame').boundingBox();
    const frame = await (await page.locator('iframe#m-frame').elementHandle()).contentFrame();
    const hasBetBtn = (await frame.locator('button').filter({ hasText: /place bet|\bbet\b/i }).count()) > 0;
    await page.screenshot({ path: path.join(PREVIEWS, 'mobile-play-limbo.png') });
    assert(Math.round(bar.height) === 44 && frameBox.y >= bar.y + bar.height - 1, 'Barra mobile sobrepôs ou altura != 44');
    assert(hasBetBtn, 'Limbo mobile não exibiu botão de aposta');
    await page.locator('a.m-back-btn').click();
    await page.waitForURL('**/mobile');
    console.log('[MOBILE] 1-click-limbo:', JSON.stringify({ barH: Math.round(bar.height), hasBetBtn, backOk: page.url().endsWith('/mobile') }));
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

  // 3. Jogabilidade mobile em ansonh-plinko, stake-lines, payline, fortune-tiger-web
  for (const id of ['ansonh-plinko', 'stake-lines', 'payline', 'fortune-tiger-web']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errs = [];
    let rgsAuth = false;
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('response', (r) => { if (r.url().includes('/wallet/authenticate') && r.status() === 200) rgsAuth = true; });
    await page.goto(`${BASE}/mobile/play/${id}`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('iframe#m-frame', { timeout: 10000 });
    const frame = await (await page.locator('iframe#m-frame').elementHandle()).contentFrame();
    await page.waitForTimeout(id === 'stake-lines' ? 4000 : 1800);

    if (id === 'fortune-tiger-web') {
      const noticeVisible = await frame.locator('.notice').isVisible();
      const balBefore = await frame.locator('#balance').innerText();
      await frame.locator('#force-bonus').click();
      await frame.locator('#spin-btn').click();
      await page.waitForTimeout(700);
      const balAfter = await frame.locator('#balance').innerText();
      await page.screenshot({ path: path.join(PREVIEWS, 'mobile-play-fortune.png') });
      assert(!noticeVisible && balBefore !== balAfter, `Fortune Tiger clean falhou: notice=${noticeVisible} bal=${balBefore}->${balAfter}`);
      console.log(`[MOBILE] ${id}:`, JSON.stringify({ noticeVisible, balBefore, balAfter, errs }));
    } else {
      const canvasCount = await frame.locator('canvas').count();
      if (id === 'stake-lines') assert(rgsAuth, 'stake-lines mobile não autenticou no RGS');
      assert(canvasCount >= 1, `${id} sem canvas`);
      console.log(`[MOBILE] ${id}:`, JSON.stringify({ canvasCount, rgsAuth, errs }));
    }
    assert(errs.length === 0, `${id} teve pageErrors: ${errs.join('; ')}`);
    await ctx.close();
  }

  // 4. Galeria principal (/) continua intacta com link para /mobile
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(BASE, { waitUntil: 'networkidle' });
    const mobileLink = await page.locator('a[href="/mobile"]').count();
    const checked = await page.locator('input[type="radio"]:checked').count();
    assert(mobileLink >= 1 && checked === 0, `Galeria principal alterada: mobileLink=${mobileLink} checked=${checked}`);
    console.log('[MOBILE] home-link-check:', JSON.stringify({ mobileLink, checked }));
    await ctx.close();
  }
} finally {
  await browser.close();
}
