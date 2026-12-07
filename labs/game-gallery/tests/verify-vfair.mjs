import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/curto-circuito/Documentos/DEV/core-zero-t04-player-mobile/apps/player/node_modules/@playwright/test');

const BASE = 'http://localhost:4308';
const PREVIEWS = path.resolve(import.meta.dirname, '../public/previews');

const browser = await chromium.launch({ headless: true, executablePath: '/usr/bin/google-chrome' });

async function getGameFrame(page) {
  await page.waitForSelector('iframe#game-frame');
  const handle = await page.locator('iframe#game-frame').elementHandle();
  const frame = await handle.contentFrame();
  await frame.waitForLoadState('networkidle');
  return frame;
}

try {
  // 1. Limbo
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${BASE}/play/vfair-limbo`, { waitUntil: 'networkidle' });
    const frame = await getGameFrame(page);
    await frame.waitForTimeout(1800);
    const bodyBefore = await frame.locator('body').innerText();

    // Alterar alvo se existir input numérico de multiplier/target
    const inputs = frame.locator('input');
    const inputCount = await inputs.count();
    let changedTarget = false;
    for (let i = 0; i < inputCount; i++) {
      const val = await inputs.nth(i).inputValue().catch(() => '');
      if (val === '2' || val === '2.00' || Number(val) >= 1.01) {
        if (i === 1) {
          await inputs.nth(i).fill('1.5');
          changedTarget = true;
          break;
        }
      }
    }

    const betBtn = frame.locator('button').filter({ hasText: /place bet|\bbet\b/i }).first();
    await betBtn.click();
    await frame.waitForTimeout(2500);
    await page.locator('iframe#game-frame').screenshot({ path: path.join(PREVIEWS, 'vfair-limbo.png') });
    const bodyAfter = await frame.locator('body').innerText();

    // Testar modo Celular 390x844 no wrapper
    await page.getByRole('button', { name: /Celular/i }).click();
    await page.waitForTimeout(400);
    const box = await page.locator('iframe#game-frame').boundingBox();
    console.log('VFAIR LIMBO:', { changedTarget, diffLen: bodyAfter !== bodyBefore, mobileWidth: Math.round(box?.width || 0), errors });
    console.log('LIMBO TEXT AFTER:', bodyAfter.replace(/\s+/g, ' ').slice(0, 320));
    await page.close();
  }

  // 2. Mines
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${BASE}/play/vfair-mines`, { waitUntil: 'networkidle' });
    const frame = await getGameFrame(page);
    await frame.waitForTimeout(1800);

    // Mudar minas se select existir
    const selects = frame.locator('select');
    if ((await selects.count()) > 0) {
      await selects.first().selectOption('3').catch(() => {});
    }

    const betBtn = frame.locator('button').filter({ hasText: /place bet|\bbet\b|start/i }).first();
    await betBtn.click();
    await frame.waitForTimeout(1000);

    // Grid de 25 botões/casas
    const tiles = frame.locator('button[data-testid*="tile"], [class*="tile"] button, [class*="cell"] button, [class*="grid"] button');
    const tileCount = await tiles.count();
    let clickedTiles = 0;
    for (let i = 0; i < Math.min(3, tileCount); i++) {
      const dis = await tiles.nth(i).isDisabled().catch(() => false);
      if (!dis) {
        await tiles.nth(i).click().catch(() => {});
        clickedTiles++;
        await frame.waitForTimeout(500);
      }
    }
    await page.locator('iframe#game-frame').screenshot({ path: path.join(PREVIEWS, 'vfair-mines.png') });

    const cashoutBtn = frame.locator('button').filter({ hasText: /cashout|cash out|sacar|encerrar/i }).first();
    const didCashout = (await cashoutBtn.count()) > 0 && !(await cashoutBtn.isDisabled().catch(() => true));
    if (didCashout) {
      await cashoutBtn.click();
      await frame.waitForTimeout(800);
    }
    // Nova rodada
    const betBtn2 = frame.locator('button').filter({ hasText: /place bet|\bbet\b|start/i }).first();
    const canStartSecond = (await betBtn2.count()) > 0 && !(await betBtn2.isDisabled().catch(() => true));
    console.log('VFAIR MINES:', { tileCount, clickedTiles, didCashout, canStartSecond, errors });
    console.log('MINES TEXT:', (await frame.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 320));
    await page.close();
  }

  // 3. Plinko
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${BASE}/play/vfair-plinko`, { waitUntil: 'networkidle' });
    const frame = await getGameFrame(page);
    await frame.waitForTimeout(1800);
    const bodyBefore = await frame.locator('body').innerText();

    const highBtn = frame.locator('button, [role="radio"]').filter({ hasText: /high|alto/i }).first();
    if ((await highBtn.count()) > 0) await highBtn.click().catch(() => {});

    const betBtn = frame.locator('button').filter({ hasText: /place bet|\bbet\b|drop/i }).first();
    await betBtn.click();
    await frame.waitForTimeout(1200);
    await page.locator('iframe#game-frame').screenshot({ path: path.join(PREVIEWS, 'vfair-plinko.png') });
    await frame.waitForTimeout(4000);
    const bodyAfter = await frame.locator('body').innerText();

    console.log('VFAIR PLINKO:', { changed: bodyAfter !== bodyBefore, errors });
    console.log('PLINKO TEXT AFTER:', bodyAfter.replace(/\s+/g, ' ').slice(0, 320));
    await page.close();
  }

  // 4. Galeria home screenshot + abrir no navegador desktop
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await page.screenshot({ path: path.join(PREVIEWS, 'gallery-home.png') });
    await page.close();
  }
} finally {
  await browser.close();
}
