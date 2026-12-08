import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const LAB_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(LAB_DIR, '../..');
const OUT_DIR = path.join(ROOT_DIR, 'research/t05-mission-01e/evidence/fortune-tiger');
const FRAMES_DIR = `/tmp/t05-frames-${process.pid}`;
const PROFILE_DIR = `/tmp/t05-cdp-${process.pid}`;
const PORT = Number(process.env.T05_PORT ?? 3505);
const BASE_URL = `http://127.0.0.1:${PORT}`;
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(FRAMES_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const startServer = () => new Promise((resolve, reject) => {
  const proc = spawn(process.execPath, [path.join(LAB_DIR, 'server.mjs')], {
    env: { ...process.env, T05_HOST: '127.0.0.1', T05_PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const timer = setTimeout(() => reject(new Error('Timeout server')), 5000);
  proc.stdout.on('data', (c) => { if (String(c).includes('listening on')) { clearTimeout(timer); resolve(proc); } });
  proc.stderr.on('data', (c) => { clearTimeout(timer); reject(new Error(String(c))); });
});

const startChrome = () => new Promise((resolve, reject) => {
  const proc = spawn('/usr/bin/google-chrome', [
    '--headless=new', '--no-sandbox', '--disable-gpu-sandbox', '--remote-debugging-port=0',
    `--user-data-dir=${PROFILE_DIR}`, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const timer = setTimeout(() => reject(new Error('Timeout Chrome CDP')), 8000);
  let buf = '';
  proc.stderr.on('data', (c) => {
    buf += String(c);
    const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
    if (m) { clearTimeout(timer); resolve({ proc, browserWs: m[1] }); }
  });
});

class CDPClient {
  constructor(wsUrl) { this.ws = new WebSocket(wsUrl); this.id = 0; this.pending = new Map(); this.errors = []; }
  async connect() {
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { res, rej } = this.pending.get(msg.id); this.pending.delete(msg.id);
        msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        this.errors.push(`RuntimeException: ${msg.params.exceptionDetails.text}`);
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        this.errors.push(`ConsoleError: ${JSON.stringify(msg.params.args)}`);
      }
    };
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })); });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  }
  close() { this.ws.close(); }
}

const serverProc = await startServer();
const { proc: chromeProc, browserWs } = await startChrome();
try {
  const bPort = new URL(browserWs).port;
  const targets = await (await fetch(`http://127.0.0.1:${bPort}/json/list`)).json();
  const pageTarget = targets.find((t) => t.type === 'page') ?? targets[0];
  const cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Performance.enable');

  const visit = async (url, width, height) => {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
    await cdp.send('Page.navigate', { url });
    await sleep(900);
    const check = await cdp.eval(`({ overflow: document.documentElement.scrollWidth > window.innerWidth, sw: document.documentElement.scrollWidth, iw: window.innerWidth })`);
    assert.equal(check.overflow, false, `Overflow horizontal em ${url} (${width}x${height}): ${check.sw} > ${check.iw}`);
  };
  const snap = async (filename) => {
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT_DIR, filename), Buffer.from(data, 'base64'));
  };

  await visit(`${BASE_URL}/`, 1440, 900); await snap('gallery-desktop-1440x900.png');
  await visit(`${BASE_URL}/`, 390, 844); await snap('gallery-mobile-390x844.png');
  await visit(`${BASE_URL}/games/fortune-ox`, 1440, 900);

  await visit(`${BASE_URL}/games/fortune-tiger`, 1440, 900);
  for (let i = 0; i < 40; i++) {
    const ok = await cdp.eval(`window.__T05_TELEMETRY__?.assetsLoaded === 12 && window.__T05_TELEMETRY__?.state !== 'LOADING'`);
    if (ok) break;
    await sleep(100);
  }
  await sleep(250);
  const touchCheck = await cdp.eval(`Array.from(document.querySelectorAll('button')).filter(b => b.offsetParent).every(b => b.getBoundingClientRect().height >= 44)`);
  assert.equal(touchCheck, true, 'Todos os botões visíveis devem ter altura >= 44px');
  await snap('fortune-tiger-desktop-main.png');

  // Gravar sequência animada real (giro + respin sticky + x10) aguardando conclusão de cada cena
  let frameIdx = 0;
  const recordSeq = async (sceneId, expectedState, snapName) => {
    await cdp.eval(`window.__T05_TELEMETRY__.triggerScene(${JSON.stringify(sceneId)})`);
    const deadline = Date.now() + 6000;
    while (Date.now() < deadline) {
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(FRAMES_DIR, `frame-${String(frameIdx++).padStart(4, '0')}.png`), Buffer.from(data, 'base64'));
      const curState = await cdp.eval(`window.__T05_TELEMETRY__.state`);
      if (curState === expectedState) break;
      await sleep(75);
    }
    await sleep(220);
    if (snapName) await snap(snapName);
  };
  await recordSeq('line-win', 'WIN_REVEAL', null);
  await recordSeq('respin-feature', 'WIN_REVEAL', 'fortune-tiger-desktop-respin.png');
  await recordSeq('full-board-x10', 'X10_CELEBRATION', 'fortune-tiger-desktop-x10.png');

  const telemDesktop = await cdp.eval(`window.__T05_TELEMETRY__`);
  const perfMetrics = await cdp.send('Performance.getMetrics');

  await visit(`${BASE_URL}/games/fortune-tiger`, 390, 844);
  for (let i = 0; i < 40; i++) {
    const ok = await cdp.eval(`window.__T05_TELEMETRY__?.assetsLoaded === 12 && window.__T05_TELEMETRY__?.state !== 'LOADING'`);
    if (ok) break;
    await sleep(100);
  }
  await sleep(250);
  await snap('fortune-tiger-mobile-main.png');
  await cdp.eval(`window.__T05_TELEMETRY__.snapScene('full-board-x10')`);
  await sleep(250);
  await snap('fortune-tiger-mobile-x10.png');

  assert.equal(cdp.errors.length, 0, `Erros CDP: ${cdp.errors.join('; ')}`);
  cdp.close();

  const mp4Path = path.join(OUT_DIR, 'fortune-tiger-animations.mp4');
  execFileSync('ffmpeg', ['-y', '-framerate', '12', '-i', path.join(FRAMES_DIR, 'frame-%04d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4Path], { stdio: 'ignore' });
  const ffprobeRaw = execFileSync('ffprobe', ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', mp4Path], { encoding: 'utf8' });
  fs.writeFileSync(path.join(OUT_DIR, 'ffprobe-video.json'), ffprobeRaw);

  const mMap = Object.fromEntries(perfMetrics.metrics.map((m) => [m.name, m.value]));
  fs.writeFileSync(path.join(OUT_DIR, 'performance-metrics.json'), JSON.stringify({
    capturedAt: new Date().toISOString(),
    consoleErrors: 0,
    overflowHorizontal: false,
    touchTargetsGe44px: true,
    framesRecorded: frameIdx,
    telemetryDesktop: telemDesktop,
    cdpMetrics: {
      JSHeapUsedSize: mMap.JSHeapUsedSize ?? 0,
      Nodes: mMap.Nodes ?? 0,
      LayoutCount: mMap.LayoutCount ?? 0,
    },
  }, null, 2));
  console.log(`[t05-evidence] OK: 7 PNGs + MP4 (${frameIdx} frames) + métricas em ${OUT_DIR}`);
} finally {
  chromeProc.kill('SIGKILL');
  serverProc.kill('SIGTERM');
  fs.rmSync(FRAMES_DIR, { recursive: true, force: true });
  fs.rmSync(PROFILE_DIR, { recursive: true, force: true });
}
