import fs from 'node:fs';
import path from 'node:path';

const LAB_ROOT = path.resolve(import.meta.dirname, '..');
const VENDOR = path.join(LAB_ROOT, 'vendor');

function editFile(relPath, replacer) {
  const full = path.join(VENDOR, relPath);
  const src = fs.readFileSync(full, 'utf8');
  const next = replacer(src);
  if (next !== src) {
    fs.writeFileSync(full, next, 'utf8');
    console.log(`[PATCHED] ${relPath}`);
  } else {
    console.log(`[OK] ${relPath}`);
  }
}

// 1. Plinko AnsonH (canvas fundo + bolinha ouro Esmeralda Clássica)
editFile('plinko-ansonh/src/lib/components/Plinko/PlinkoEngine.ts', (s) =>
  s
    .replace("background: '#0f1728',", "background: '#181a22',")
    .replace("fillStyle: '#ff0000',", "fillStyle: '#e5b54d',"),
);

// 2. Parol Nights (fundo Esmeralda Clássica, paleta HUD, modo clean sem DEBUG)
editFile('parol-nights/index.html', (s) =>
  s.replace(
    /body \{ background: [^;]+; \}/,
    'body { background: #181a22 radial-gradient(ellipse at 50% 38%, #162e24 0%, #181a22 60%, #10131a 100%) fixed; }',
  ),
);

editFile('parol-nights/src/constants.ts', (s) =>
  s
    .replace('panel: 0x0b1033,', 'panel: 0x1f222e,')
    .replace('panelEdge: 0xc9973a,', 'panelEdge: 0x16b364,')
    .replace('frame: 0xe8b23a,', 'frame: 0xe5b54d,')
    .replace('reelBack: 0x080e28,', 'reelBack: 0x181a22,')
    .replace('reelColumn: 0x111a3b,', 'reelColumn: 0x222532,')
    .replace("gold: '#ffd34d',", "gold: '#e5b54d',")
    .replace("text: '#fff1d6',", "text: '#f7f8fa',")
    .replace("muted: '#c9b98f',", "muted: '#b4bcd0',")
    .replace("stroke: '#0b1033',", "stroke: '#181a22',"),
);

editFile('parol-nights/src/game/DebugPanel.ts', (s) => {
  if (s.includes("get('clean') === '1'")) return s;
  return s.replace(
    'export function mountDebugPanel(rgs: MockRGS, game: Phaser.Game) {',
    "export function mountDebugPanel(rgs: MockRGS, game: Phaser.Game) {\n  if (new URLSearchParams(window.location.search).get('clean') === '1') return;",
  );
});

// 3. Stake Web SDK — UI Pixi compartilhada (paleta Esmeralda Clássica + foco mobile)
editFile('stake-web-sdk/packages/components-ui-pixi/src/components/UiSprite.svelte', (s) =>
  s.replace(
    '<Rectangle borderRadius={50} {...props} />',
    '<Rectangle borderRadius={50} backgroundColor={0x222532} borderWidth={4} borderColor={0x363c52} {...props} />',
  ),
);

editFile('stake-web-sdk/packages/components-ui-pixi/src/components/UiButton.svelte', (s) =>
  s
    .replace(
      "backgroundColor={variant === 'dark' ? 0x000000 : 0xffffff}",
      "backgroundColor={variant === 'dark' ? 0x222532 : 0xf7f8fa}\n\t\t\tborderWidth={6}\n\t\t\tborderColor={0x363c52}",
    )
    .replace('backgroundColor: 0xaaaaaa,', 'backgroundColor: 0x1f222e,\n\t\t\t\t\t\tborderColor: 0x2b2f40,')
    .replace('borderWidth: 10,', 'borderWidth: 8,')
    .replace("borderColor: variant === 'dark' ? 0xffffff : 0x000000,", "borderColor: variant === 'dark' ? 0x16b364 : 0x0f8a4b,")
    .replace("fill: variant === 'dark' ? 0xffffff : 0x000000,", "fill: variant === 'dark' ? 0xf7f8fa : 0x07190f,"),
);

editFile('stake-web-sdk/packages/components-ui-pixi/src/components/ButtonBet.svelte', (s) => {
  if (s.includes('backgroundColor={0x16b364}')) return s;
  return s
    .replace(
      'anchor={0.5}',
      'anchor={0.5}\n\t\t\t\t\t\tbackgroundColor={0x16b364}\n\t\t\t\t\t\tborderWidth={6}\n\t\t\t\t\t\tborderColor={0x0f8a4b}',
    )
    .replace('backgroundColor: 0xaaaaaa,', 'backgroundColor: 0x363c52,\n\t\t\t\t\t\t\t\t\tborderColor: 0x2b2f40,')
    .replace("fontWeight: '600',\n\t\t\t\t\t\t\tfontSize: UI_BASE_FONT_SIZE * 0.9,\n\t\t\t\t\t\t\tfill: 0xffffff,", "fontWeight: '700',\n\t\t\t\t\t\t\tfontSize: UI_BASE_FONT_SIZE * 0.95,\n\t\t\t\t\t\t\tfill: 0x07190f,");
});

editFile('stake-web-sdk/packages/components-ui-pixi/src/components/ButtonBuyBonus.svelte', (s) => {
  if (s.includes('backgroundColor={0x222532}')) return s;
  return s
    .replace(
      'height={sizes.height}',
      'height={sizes.height}\n\t\t\tbackgroundColor={0x222532}\n\t\t\tborderWidth={6}\n\t\t\tborderColor={0xe5b54d}',
    )
    .replace('backgroundColor: 0xaaaaaa,', 'backgroundColor: 0x1f222e,\n\t\t\t\t\t\tborderColor: 0x363c52,')
    .replace('borderColor: 0xffffff,', 'borderColor: 0x16b364,')
    .replace('fill: 0xffffff,', 'fill: 0xe5b54d,');
});

editFile('stake-web-sdk/packages/components-ui-pixi/src/components/UiLabel.svelte', (s) =>
  s
    .replace("fontSize: UI_BASE_FONT_SIZE,\n\t\tfill: WHITE,", "fontSize: UI_BASE_FONT_SIZE,\n\t\tfill: 0xb4bcd0,")
    .replace("fontSize: UI_BASE_FONT_SIZE,\n\t\tfill: WHITE,", "fontSize: UI_BASE_FONT_SIZE,\n\t\tfill: 0xf7f8fa,"),
);

editFile('stake-web-sdk/packages/components-ui-pixi/src/components/UiGameName.svelte', (s) =>
  s
    .replace('fontSize: REM * 1.5,', 'fontSize: REM * 1.1,')
    .replace('fill: WHITE,', 'fill: 0xf7f8fa,')
    .replace(
      '<Text text={clock} onresize={(value) => (clockSizes = value)} {...textProps} />\n<Text text={props.name} x={clockSizes.width + 5} {...textProps} />',
      '<Text text={props.name} {...textProps} />',
    ),
);

// 4. Stake Web SDK — Os 4 slots ativos (remover I18nTest + ADD YOUR LOGO + fundo Esmeralda)
const APP_TITLES = {
  lines: ['LINES GAME', 'LINES'],
  ways: ['WAYS GAME', 'WAYS'],
  cluster: ['CLUSTER GAME', 'CLUSTER'],
  scatter: ['SCATTER GAME', 'SCATTER'],
};

for (const [app, [oldName, newName]] of Object.entries(APP_TITLES)) {
  editFile(`stake-web-sdk/apps/${app}/src/components/Game.svelte`, (s) =>
    s
      .replace("\timport I18nTest from './I18nTest.svelte';\n", '')
      .replace(`name="${oldName}"`, `name="${newName}"`)
      .replace('text="ADD YOUR LOGO"', 'text="corezero."')
      .replace('fontSize: REM * 1.5,\n\t\t\t\t\t\tfontWeight: \'600\',\n\t\t\t\t\t\tlineHeight: REM * 2,\n\t\t\t\t\t\tfill: 0xffffff,', "fontSize: REM * 1.1,\n\t\t\t\t\t\tfontWeight: '700',\n\t\t\t\t\t\tlineHeight: REM * 1.8,\n\t\t\t\t\t\tfill: 0x16b364,")
      .replace('\t\t<I18nTest />\n', ''),
  );

  editFile(`stake-web-sdk/apps/${app}/src/components/Background.svelte`, (s) => {
    let out = s.replace('backgroundColor={0x000000}', 'backgroundColor={0x181a22}');
    if (!out.includes('0x111a18')) {
      out = out.trimEnd() + '\n\n<Rectangle {...context.stateLayoutDerived.canvasSizes()} backgroundColor={0x111a18} alpha={0.62} zIndex={-1} />\n';
    }
    return out;
  });

  editFile(`stake-web-sdk/apps/${app}/src/routes/+layout.svelte`, (s) =>
    s
      .replace('import { Authenticate, LoaderStakeEngine, LoaderExample, LoadI18n }', 'import { Authenticate, LoaderExample, LoadI18n }')
      .replace("\n\tlet showYourLoader = $state(false);\n", '\n')
      .replace("\tconst loaderUrlStakeEngine = new URL('../../stake-engine-loader.gif', import.meta.url).href;\n", '')
      .replace(
        '<LoaderStakeEngine src={loaderUrlStakeEngine} oncomplete={() => (showYourLoader = true)} />\n\n{#if showYourLoader}\n\t<LoaderExample src={loaderUrl} />\n\t<!-- \'/loader.gif\' is served from static folder of sveltekit -->\n\t<!-- File location: apps/scatter/static/loader.gif -->\n{/if}',
        '<LoaderExample src={loaderUrl} />',
      ),
  );
}

// 5. Remover logo Stake e aplicar visual Esmeralda Clássica direto na tela de carregamento
editFile('stake-web-sdk/packages/components-shared/src/components/LoaderExample.svelte', (s) =>
  s
    .replace("backgroundColor={'#000000'}", "backgroundColor={'#181a22'}")
    .replace('timeout={2000}', 'timeout={900}')
    .replace(
      '<span class="add-your-loader">Add Your Loader</span>',
      '<span class="add-your-loader">core<strong>zero</strong><b class="dot">.</b> · Carregando...</span>',
    )
    .replace(
      '\t.add-your-loader {\n\t\tz-index: 999;\n\t\tcolor: white;\n\t\tposition: absolute;\n\t\ttop: 50%;\n\t\tleft: 50%;\n\t\ttransform: translate(-50%, 10px);\n\t}',
      '\t.add-your-loader {\n\t\tz-index: 999;\n\t\tcolor: #b4bcd0;\n\t\tfont-family: "Ubuntu Sans", "Noto Sans", system-ui, sans-serif;\n\t\tfont-size: 13px;\n\t\twhite-space: nowrap;\n\t\tposition: absolute;\n\t\ttop: 50%;\n\t\tleft: 50%;\n\t\ttransform: translate(-50%, 14px);\n\t}\n\t.add-your-loader :global(.dot),\n\t.add-your-loader .dot {\n\t\tcolor: #16b364;\n\t}',
    ),
);
