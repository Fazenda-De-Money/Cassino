// Arte de teste de produção própria: gradiente + formas geométricas, sem texto, sem marcas de terceiros.
import { createRequire } from 'node:module'; const sharp = createRequire('/home/curto-circuito/Documentos/DEV/Cassino-admin-platform-01/apps/backoffice/node_modules/.pnpm/sharp@0.35.6_@types+node@24.19.4/node_modules/sharp/')('/home/curto-circuito/Documentos/DEV/Cassino-admin-platform-01/apps/backoffice/node_modules/.pnpm/sharp@0.35.6_@types+node@24.19.4/node_modules/sharp');
const out = process.argv[2];
const svg = (w, h, hue) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b1411"/><stop offset=".55" stop-color="hsl(${hue},70%,22%)"/><stop offset="1" stop-color="#10c27a"/></linearGradient>
<radialGradient id="r" cx=".75" cy=".4" r=".5"><stop offset="0" stop-color="#d9b56a" stop-opacity=".55"/><stop offset="1" stop-color="#d9b56a" stop-opacity="0"/></radialGradient></defs>
<rect width="100%" height="100%" fill="url(#g)"/><rect width="100%" height="100%" fill="url(#r)"/>
${Array.from({ length: 9 }, (_, i) => `<circle cx="${w * (0.55 + 0.05 * i)}" cy="${h * (0.5 + 0.3 * Math.sin(i))}" r="${h * 0.08 + i * 6}" fill="none" stroke="#f5f7f4" stroke-opacity="${0.08 + i * 0.03}" stroke-width="3"/>`).join('')}
</svg>`;
for (const [name, w, h, hue] of [['banner-desktop-v1.png', 1920, 558, 155], ['banner-mobile-v1.png', 768, 540, 155], ['banner-desktop-v2.png', 1920, 558, 175], ['banner-small.png', 640, 200, 155]]) {
  await sharp(Buffer.from(svg(w, h, hue))).png().toFile(`${out}/${name}`);
}
console.log('ok');
