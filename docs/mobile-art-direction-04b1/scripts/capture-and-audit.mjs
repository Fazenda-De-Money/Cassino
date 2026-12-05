import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(
  path.resolve(process.cwd(), '../../apps/player/package.json'),
);
const { chromium } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;

const BASE_URL = 'http://127.0.0.1:4175';
const OUT_DIR = path.resolve('screenshots');
fs.mkdirSync(OUT_DIR, { recursive: true });

const PROPOSALS = ['a', 'b', 'c'];
const VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
];

const FORBIDDEN_TERMS = [
  'localhost',
  '127.0.0.1',
  'worktree',
  'gateway',
  'ledger',
  'latency',
  'sha-256',
  'breakpoint',
  'prng',
  'api status',
];

async function auditPageState(page, label, { skipMinSize = false } = {}) {
  const metrics = await page.evaluate((terms) => {
    const overflow = document.documentElement.scrollWidth - window.innerWidth;
    const viewportMeta = document.querySelector('meta[name="viewport"]')?.getAttribute('content') || '';
    const searchInput = document.querySelector('[data-search-input]');
    const searchFontSize = searchInput ? parseFloat(getComputedStyle(searchInput).fontSize) : 16;

    const smallTargets = [];
    const controls = Array.from(document.querySelectorAll('a, button, input, [role="button"]'));
    for (const el of controls) {
      if (el.closest('[hidden]') || el.closest('[inert]')) continue;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const targetEl = el.tagName === 'INPUT' && el.type === 'checkbox' ? (el.closest('label') || el) : el;
      const rect = targetEl.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.width < 43.5 || rect.height < 43.5) {
        smallTargets.push({
          tag: el.tagName,
          text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 30),
          w: Math.round(rect.width),
          h: Math.round(rect.height),
        });
      }
    }

    const bodyText = (document.body.innerText || '').toLowerCase();
    const matchedForbidden = terms.filter((term) => bodyText.includes(term));

    return {
      overflow,
      viewportMeta,
      searchFontSize,
      smallTargets,
      matchedForbidden,
    };
  }, FORBIDDEN_TERMS);

  assert.equal(metrics.overflow, 0, `[${label}] Overflow horizontal detectado: ${metrics.overflow}px`);
  assert.ok(metrics.viewportMeta.includes('viewport-fit=cover'), `[${label}] Faltou viewport-fit=cover`);
  assert.ok(!metrics.viewportMeta.includes('maximum-scale=1'), `[${label}] Zoom bloqueado`);
  assert.ok(metrics.searchFontSize >= 16, `[${label}] Input busca < 16px: ${metrics.searchFontSize}`);
  if (!skipMinSize) {
    assert.deepEqual(metrics.smallTargets, [], `[${label}] Alvos touch < 44px: ${JSON.stringify(metrics.smallTargets)}`);
  }
  assert.deepEqual(metrics.matchedForbidden, [], `[${label}] Termos tecnicos proibidos: ${metrics.matchedForbidden.join(', ')}`);

  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();

  assert.deepEqual(
    axe.violations,
    [],
    `[${label}] Violacoes axe-core: ${JSON.stringify(axe.violations.map((v) => ({ id: v.id, nodes: v.nodes.length, impact: v.impact })), null, 2)}`,
  );
}

async function run() {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  try {
    // 1. Portal comparativo em 390x844 e 768x1024
    for (const vp of [{ width: 390, height: 844 }, { width: 768, height: 1024 }]) {
      const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      await page.goto(`${BASE_URL}/index.html`, { waitUntil: 'networkidle' });
      await auditPageState(page, `portal-${vp.width}x${vp.height}`);
      await page.screenshot({ path: path.join(OUT_DIR, `portal-${vp.width}x${vp.height}.png`) });
      await ctx.close();
    }

    // 2. Propostas A, B e C nos 4 viewports + interacoes
    for (const prop of PROPOSALS) {
      for (const vp of VIEWPORTS) {
        const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, isMobile: vp.width < 768, hasTouch: true });
        const page = await ctx.newPage();
        await page.goto(`${BASE_URL}/proposta-${prop}/index.html`, { waitUntil: 'networkidle' });

        const label = `proposta-${prop}-${vp.width}x${vp.height}`;
        await auditPageState(page, label);
        await page.screenshot({ path: path.join(OUT_DIR, `${label}.png`) });
        await ctx.close();
      }

      // Estados interativos + reduced-motion em 390x844
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      const page = await ctx.newPage();
      await page.goto(`${BASE_URL}/proposta-${prop}/index.html`, { waitUntil: 'networkidle' });

      // Drawer
      await page.click('[data-open-drawer]');
      await page.waitForSelector('[data-drawer]:not([hidden])');
      const drawerFocusInside = await page.evaluate(() => Boolean(document.activeElement?.closest('[data-drawer]')));
      assert.ok(drawerFocusInside, `[proposta-${prop}] Foco nao entrou no MobileDrawer`);
      await auditPageState(page, `proposta-${prop}-drawer-390x844`);
      await page.screenshot({ path: path.join(OUT_DIR, `proposta-${prop}-drawer-390x844.png`) });
      await page.keyboard.press('Escape');
      await page.waitForSelector('[data-drawer][hidden]', { state: 'attached' });

      // FilterSheet
      await page.click('[data-open-filters]');
      await page.waitForSelector('[data-filter-sheet]:not([hidden])');
      await page.click('[data-filter-category][value="mesa"]');
      const filteredText = await page.textContent('[data-filter-count]');
      assert.equal(filteredText.trim(), '1', `[proposta-${prop}] Filtro de mesa falhou`);
      await page.click('[data-filter-clear]');
      const resetText = await page.textContent('[data-filter-count]');
      assert.equal(resetText.trim(), '4', `[proposta-${prop}] Limpar filtro falhou`);
      await auditPageState(page, `proposta-${prop}-filters-390x844`);
      await page.screenshot({ path: path.join(OUT_DIR, `proposta-${prop}-filters-390x844.png`) });
      await page.keyboard.press('Escape');
      await page.waitForSelector('[data-filter-sheet][hidden]', { state: 'attached' });

      // Reduced motion
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const maxDur = await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('.btn'));
        return Math.max(...btns.map((b) => parseFloat(getComputedStyle(b).transitionDuration || '0')));
      });
      assert.ok(maxDur <= 0.001, `[proposta-${prop}] Reduced motion falhou: ${maxDur}s`);

      await ctx.close();
    }

    console.log('AUDITORIA COMPLETA: 18 screenshots gerados, 0 violacoes axe-core, 0 alvos <44px, 0 termos tecnicos.');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
