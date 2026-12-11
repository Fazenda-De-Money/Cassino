// Sonda do boot do H5: roda o jogo em headless e headed, captura console,
// requests com falha e um screenshot aos 18 s — pra achar onde o shell para.
const { chromium } = require('/content/node/lib/node_modules/@playwright/mcp/node_modules/playwright-core');

const URL = process.argv[2] || 'https://pgsoft-h5.apps.in100tiva.com/126/index.html?operator_token=Zm9saWFiZXQ=&btt=1&t=f29f8e49-0839-4b90-99ab-b7423159f90d';
const MODE = process.argv[3] || 'headless';
const OUT = process.argv[4] || '/tmp/probe';

(async () => {
  const browser = MODE === 'persistent'
    ? await chromium.launchPersistentContext('/content/navegador/perfil', {
        headless: false,
        executablePath: '/root/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
        args: ['--no-sandbox'],
        viewport: { width: 1280, height: 720 },
      })
    : await chromium.launch({
        headless: MODE === 'headless',
        executablePath: '/root/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
        args: ['--no-sandbox'],
      });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const console_ = [];
  const failed = [];
  const resp = [];
  page.on('console', (m) => console_.push(m.type() + ': ' + m.text().slice(0, 120)));
  page.on('requestfailed', (r) => failed.push(r.url().slice(0, 90) + ' ' + ((r.failure() || {}).errorText || '')));
  page.on('response', (r) => resp.push(r.status() + ' ' + r.url().replace('https://pgsoft-h5.apps.in100tiva.com', '').slice(0, 70)));
  await page.goto(URL, { waitUntil: 'commit', timeout: 20000 });
  await page.waitForTimeout(40000);
  let shotOk = true;
  await page.screenshot({ path: OUT + '-' + MODE + '.png', timeout: 15000 }).catch(() => { shotOk = false; });
  if (!shotOk) {
    // renderer saturado engole o screenshot; o screencast entrega frames do compositor.
    const cdp = await page.context().newCDPSession(page);
    let frame = null;
    cdp.on('Page.screencastFrame', (e) => {
      if (!frame) frame = e.data;
      try { cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }); } catch {}
    });
    await cdp.send('Page.startScreencast', { format: 'png', quality: 70, maxWidth: 960, maxHeight: 540 });
    await new Promise((r) => setTimeout(r, 2500));
    try { await cdp.send('Page.stopScreencast'); } catch {}
    if (frame) {
      require('fs').writeFileSync(OUT + '-' + MODE + '.png', Buffer.from(frame, 'base64'));
      console.log('screencast salvo em ' + OUT + '-' + MODE + '.png');
    } else {
      console.log('screencast sem frame');
    }
  }
  console.log('=== CONSOLE ===');
  console_.slice(0, 25).forEach((l) => console.log(l));
  console.log('=== FALHARAM ===');
  failed.slice(0, 15).forEach((l) => console.log(l));
  console.log('=== REQUISIÇÕES (' + resp.length + ') ===');
  resp.slice(-18).forEach((l) => console.log(l));
  await browser.close();
})().catch((e) => { console.log('ERRO: ' + e.message.slice(0, 200)); process.exit(1); });