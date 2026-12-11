// Medição de performance mobile (390x844 DPR2, CPU 4x, 150 ms RTT, 1,6 Mbps down / 750 Kbps up) — mediana de 5 amostras + INP.
import fs from 'node:fs';
import { EVID, PL, chromium } from './common.mjs';

const ROUTES = ['/', '/catalog', '/login'];
const SAMPLES = 5;
const med = (arr) => { const s = [...arr].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

const b = await chromium.launch({ channel: 'chrome' });
const perf = [];

for (const pth of ROUTES) {
  const samples = [];
  for (let i = 0; i < SAMPLES; i++) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const p = await ctx.newPage();
    const cdp = await ctx.newCDPSession(p);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: Math.floor((1.6 * 1000 * 1000) / 8),
      uploadThroughput: Math.floor((750 * 1000) / 8),
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    let bytes = 0;
    cdp.on('Network.dataReceived', (ev) => { bytes += ev.encodedDataLength || 0; });

    await p.addInitScript(() => {
      window.__lcp = 0; window.__cls = 0;
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    });

    await p.goto(PL + pth, { waitUntil: 'load' });
    await p.waitForTimeout(3000);
    const m = await p.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      return { lcp: Math.round(window.__lcp || 0), cls: Number((window.__cls || 0).toFixed(6)), ttfb: Math.round(nav ? nav.responseStart : 0) };
    });
    samples.push({ ...m, bytes });
    await ctx.close();
  }
  perf.push({
    path: pth,
    samples,
    median: {
      lcpMs: med(samples.map((s) => s.lcp)),
      cls: Number(med(samples.map((s) => s.cls)).toFixed(4)),
      ttfbMs: med(samples.map((s) => s.ttfb)),
      transferKB: Math.round(med(samples.map((s) => s.bytes)) / 1024),
    },
  });
}

// INP interativo sob mesmo perfil CPU 4x
const inpResults = [];
for (const pth of ROUTES) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await p.addInitScript(() => {
    window.__inp = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.duration > window.__inp) window.__inp = e.duration; }).observe({ type: 'event', buffered: true, durationThreshold: 16 });
  });
  await p.goto(PL + pth, { waitUntil: 'networkidle' });
  const target = pth === '/login'
    ? p.getByPlaceholder('E-mail', { exact: true })
    : p.locator('button:not(.pa-skip), main a, input').filter({ visible: true }).first();
  await target.click();
  if (pth === '/login') await p.keyboard.type('a');
  await p.waitForTimeout(400);
  const inpMs = await p.evaluate(() => Math.round(window.__inp || 0));
  inpResults.push({ path: pth, inpMs });
  await ctx.close();
}

await b.close();

const out = {
  generatedAt: new Date().toISOString(),
  profile: '390x844 DPR2, CPU 4x, 150ms RTT, 1.6Mbps down — mediana de 5 amostras, next start (produção) em loopback',
  perf,
  inp: inpResults,
};
fs.writeFileSync(`${EVID}/mobile-performance.json`, JSON.stringify(out, null, 2));
console.log(JSON.stringify({ perf: perf.map((x) => ({ path: x.path, ...x.median })), inp: inpResults }));
