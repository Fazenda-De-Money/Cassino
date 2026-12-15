import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const REPOS = {
  plinko: {
    url: 'https://github.com/AnsonH/plinko-game.git',
    sha: '3c9b61a149384f0969526c96f6cf4d99eb0e44db',
  },
  parolNights: {
    url: 'https://github.com/minterwelon-dev/Parol-Nights--Slots-Game.git',
    sha: '09a38956d18816f6212820732b88aed7941ad602',
  },
  stakeWebSdk: {
    url: 'https://github.com/engineio/web-sdk.git',
    sha: '1843d60cedb94b390e641b563f32ad64353bec5e',
  },
};

const STAKE_APPS = ['lines', 'ways', 'cluster', 'scatter'];

function parseArgs(argv) {
  const opts = {
    out: path.resolve(import.meta.dirname, '..', 'public', 'arcade'),
    work: '/tmp/arcade-build-work',
    only: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--out' && argv[i + 1]) {
      opts.out = path.resolve(argv[i + 1]);
      i += 1;
    } else if (argv[i] === '--work' && argv[i + 1]) {
      opts.work = path.resolve(argv[i + 1]);
      i += 1;
    } else if (argv[i] === '--only' && argv[i + 1]) {
      opts.only = argv[i + 1];
      i += 1;
    }
  }
  return opts;
}

function buildEnv() {
  return {
    ...process.env,
    NODE_ENV: 'development',
    CI: 'true',
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1',
    NEXT_TELEMETRY_DISABLED: '1',
  };
}

function runSync(cmd, args, cwd, label) {
  console.log(`[RUN] (${label}) ${cmd} ${args.join(' ')}`);
  const res = spawnSync(cmd, args, {
    cwd,
    env: buildEnv(),
    stdio: 'inherit',
  });
  if (res.status !== 0) {
    throw new Error(`Falha em ${label}: exit code ${res.status ?? 'signal'}`);
  }
}

function fetchPinnedRepo(url, sha, dest) {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  runSync('git', ['init', '-q'], dest, `git init ${path.basename(dest)}`);
  runSync('git', ['remote', 'add', 'origin', url], dest, `git remote ${path.basename(dest)}`);
  runSync('git', ['fetch', '--depth', '1', '--no-tags', 'origin', sha], dest, `git fetch ${sha.slice(0, 8)}`);
  runSync('git', ['checkout', '-q', '--detach', 'FETCH_HEAD'], dest, `git checkout ${sha.slice(0, 8)}`);
}

function editFile(baseDir, relPath, transform) {
  const fullPath = path.join(baseDir, relPath);
  const src = fs.readFileSync(fullPath, 'utf8');
  const next = transform(src);
  if (next === src) {
    console.warn(`[WARN] Sem mudança ao aplicar patch em ${relPath}`);
  } else {
    console.log(`[PATCH] ${relPath}`);
  }
  fs.writeFileSync(fullPath, next, 'utf8');
}

function replaceOrThrow(src, target, replacement, label) {
  if (!src.includes(target)) {
    throw new Error(`Trecho esperado não encontrado para patch (${label}): ${target.slice(0, 80)}`);
  }
  return src.replace(target, replacement);
}

/**
 * O `sass-embedded` do monorepo Stake pode manter o event loop do Node vivo após o
 * adapter-static imprimir `✔ done` / `200 /`. Encerramos o process group após breve espera.
 */
async function runStakeAppBuild(sdkDir, app) {
  console.log(`[RUN] (stake build:${app}) pnpm --filter ${app} run build`);
  await new Promise((resolve, reject) => {
    const child = spawn('pnpm', ['--filter', app, 'run', 'build'], {
      cwd: sdkDir,
      env: buildEnv(),
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let settled = false;
    let doneTimer = null;
    const hardTimeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          process.kill(-child.pid, 'SIGKILL');
        } catch {}
        reject(new Error(`Timeout ao compilar stake app ${app}`));
      }
    }, 300_000);

    const scheduleGracefulStop = () => {
      if (doneTimer || settled) return;
      doneTimer = setTimeout(() => {
        if (!settled) {
          settled = true;
          clearTimeout(hardTimeout);
          try {
            process.kill(-child.pid, 'SIGTERM');
          } catch {}
          resolve();
        }
      }, 2500);
    };

    const onChunk = (chunk, stream) => {
      const text = chunk.toString('utf8');
      stream.write(text);
      if (text.includes('✔ done') || text.includes('200 /')) {
        scheduleGracefulStop();
      }
    };

    child.stdout.on('data', (d) => onChunk(d, process.stdout));
    child.stderr.on('data', (d) => onChunk(d, process.stderr));

    child.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(hardTimeout);
        if (doneTimer) clearTimeout(doneTimer);
        reject(err);
      }
    });

    child.on('exit', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(hardTimeout);
        if (doneTimer) clearTimeout(doneTimer);
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`pnpm --filter ${app} run build saiu com código ${code}`));
        }
      }
    });
  });

  const builtHtml = path.join(sdkDir, 'apps', app, 'build', 'index.html');
  if (!fs.existsSync(builtHtml) || fs.statSync(builtHtml).size < 100_000) {
    throw new Error(`Build inválido para stake app ${app}: ${builtHtml}`);
  }
}

function buildPlinko(workDir, outDir) {
  const repoDir = path.join(workDir, 'plinko-ansonh');
  fetchPinnedRepo(REPOS.plinko.url, REPOS.plinko.sha, repoDir);

  editFile(repoDir, 'svelte.config.js', (s) =>
    replaceOrThrow(
      s,
      '  kit: {',
      "  kit: {\n    paths: { base: '/arcade/plinko', relative: false },",
      'plinko svelte.config.js',
    ),
  );

  const themesDir = path.resolve(import.meta.dirname, 'arcade-themes');
  fs.copyFileSync(path.join(themesDir, 'plinko-emerald.css'), path.join(repoDir, 'static', 'plinko-emerald.css'));
  fs.copyFileSync(
    path.join(themesDir, 'plinko-nobre-engine.ts'),
    path.join(repoDir, 'src', 'lib', 'components', 'Plinko', 'PlinkoEngine.ts'),
  );
  fs.copyFileSync(
    path.join(themesDir, 'plinko-nobre-win-popups.svelte'),
    path.join(repoDir, 'src', 'lib', 'components', 'Plinko', 'WinPopups.svelte'),
  );
  fs.copyFileSync(
    path.join(themesDir, 'plinko-nobre-page.svelte'),
    path.join(repoDir, 'src', 'routes', '+page.svelte'),
  );
  fs.copyFileSync(
    path.join(themesDir, 'plinko-nobre-sidebar.svelte'),
    path.join(repoDir, 'src', 'lib', 'components', 'Sidebar', 'Sidebar.svelte'),
  );

  editFile(repoDir, 'src/app.html', (s) =>
    s
      .replace('href="/apple-touch-icon.png"', 'href="%sveltekit.assets%/apple-touch-icon.png"')
      .replace('href="/favicon-32x32.png"', 'href="%sveltekit.assets%/favicon-32x32.png"')
      .replace('href="/favicon-16x16.png"', 'href="%sveltekit.assets%/favicon-16x16.png"')
      .replace('href="/site.webmanifest"', 'href="%sveltekit.assets%/site.webmanifest"')
      .replace(
        '    %sveltekit.head%',
        '    <link rel="stylesheet" href="%sveltekit.assets%/plinko-emerald.css" />\n    %sveltekit.head%',
      ),
  );

  // Remover fontes externas Google Fonts para operar offline/CSP estrita.
  editFile(repoDir, 'src/routes/+layout.svelte', (s) =>
    s
      .replace(/<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com" \/>\s*/g, '')
      .replace(/<link rel="preconnect" href="https:\/\/fonts\.gstatic\.com" crossorigin="" \/>\s*/g, '')
      .replace(/<link[\s\S]*?fonts\.googleapis\.com[\s\S]*?\/>\s*/g, ''),
  );

  runSync('pnpm', ['install', '--frozen-lockfile'], repoDir, 'plinko install');
  runSync('pnpm', ['run', 'build'], repoDir, 'plinko build');

  const dest = path.join(outDir, 'plinko');
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(path.join(repoDir, 'build'), dest, { recursive: true });
}

function buildParolNights(workDir, outDir) {
  const repoDir = path.join(workDir, 'parol-nights');
  fetchPinnedRepo(REPOS.parolNights.url, REPOS.parolNights.sha, repoDir);

  editFile(repoDir, 'vite.config.ts', (s) =>
    s.replace("base: './',", "base: '/arcade/parol-nights/',"),
  );

  editFile(repoDir, 'index.html', (s) =>
    s.replace(
      /body \{ background: [^;]+; \}/,
      'body { background: #121212 radial-gradient(ellipse at 50% 38%, #2a2117 0%, #16181b 60%, #121212 100%) fixed; }',
    ),
  );

  editFile(repoDir, 'src/constants.ts', (s) =>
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

  editFile(repoDir, 'src/game/DebugPanel.ts', (s) =>
    replaceOrThrow(
      s,
      'export function mountDebugPanel(rgs: MockRGS, game: Phaser.Game) {',
      "export function mountDebugPanel(rgs: MockRGS, game: Phaser.Game) {\n  if (new URLSearchParams(window.location.search).get('clean') === '1') return;",
      'parol DebugPanel.ts',
    ),
  );

  runSync('npm', ['ci', '--include=dev', '--no-audit', '--no-fund'], repoDir, 'parol install');
  runSync('npx', ['vite', 'build'], repoDir, 'parol build');

  const dest = path.join(outDir, 'parol-nights');
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(path.join(repoDir, 'dist'), dest, { recursive: true });
}

function patchStakeSharedPackages(repoDir) {
  editFile(repoDir, 'packages/rgs-fetcher/src/rgsFetcher.ts', (s) =>
    s
      .replace(
        "import { fetcher } from 'utils-fetcher';",
        "import { fetcher } from 'utils-fetcher';\n\nfunction resolveBaseUrl(rgsUrl: string) {\n\tif (rgsUrl.startsWith('http://') || rgsUrl.startsWith('https://')) {\n\t\treturn rgsUrl.replace(/\\/+$/, '');\n\t}\n\tconst proto = rgsUrl.startsWith('localhost') || rgsUrl.startsWith('127.0.0.1') ? 'http://' : 'https://';\n\treturn `${proto}${rgsUrl}`.replace(/\\/+$/, '');\n}",
      )
      .replaceAll('`https://${options.rgsUrl}${options.url}`', '`${resolveBaseUrl(options.rgsUrl)}${options.url}`'),
  );

  editFile(repoDir, 'packages/pixi-svelte/src/lib/index.ts', (s) =>
    s.includes('pixi.js/unsafe-eval') ? s : `import 'pixi.js/unsafe-eval';\n${s}`,
  );

  editFile(repoDir, 'packages/pixi-svelte/src/lib/utils.svelte.ts', (s) =>
    s.replace(
      /export const preloadFont = \(\) =>[\s\S]*?\n\t\}\);\n/,
      'export const preloadFont = () => Promise.resolve();\n',
    ),
  );

  editFile(repoDir, 'packages/config-svelte/index.js', (s) =>
    replaceOrThrow(
      replaceOrThrow(
        s,
        'export default () => ({',
        "export default (base = '') => ({",
        'config-svelte signature',
      ),
      '\tkit: {',
      '\tkit: {\n\t\tpaths: { base, relative: false },',
      'config-svelte paths',
    ),
  );

  editFile(repoDir, 'packages/components-ui-pixi/src/components/UiSprite.svelte', (s) =>
    s.replace(
      '<Rectangle borderRadius={50} {...props} />',
      '<Rectangle borderRadius={50} backgroundColor={0x222532} borderWidth={4} borderColor={0x363c52} {...props} />',
    ),
  );

  editFile(repoDir, 'packages/components-ui-pixi/src/components/UiButton.svelte', (s) =>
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

  editFile(repoDir, 'packages/components-ui-pixi/src/components/ButtonBet.svelte', (s) =>
    s
      .replace(
        'anchor={0.5}',
        'anchor={0.5}\n\t\t\t\t\t\tbackgroundColor={0x16b364}\n\t\t\t\t\t\tborderWidth={6}\n\t\t\t\t\t\tborderColor={0x0f8a4b}',
      )
      .replace('backgroundColor: 0xaaaaaa,', 'backgroundColor: 0x363c52,\n\t\t\t\t\t\t\t\t\tborderColor: 0x2b2f40,')
      .replace(
        "fontWeight: '600',\n\t\t\t\t\t\t\tfontSize: UI_BASE_FONT_SIZE * 0.9,\n\t\t\t\t\t\t\tfill: 0xffffff,",
        "fontWeight: '700',\n\t\t\t\t\t\t\tfontSize: UI_BASE_FONT_SIZE * 0.95,\n\t\t\t\t\t\t\tfill: 0x07190f,",
      ),
  );

  editFile(repoDir, 'packages/components-ui-pixi/src/components/ButtonBuyBonus.svelte', (s) =>
    s
      .replace(
        'height={sizes.height}',
        'height={sizes.height}\n\t\t\tbackgroundColor={0x222532}\n\t\t\tborderWidth={6}\n\t\t\tborderColor={0xe5b54d}',
      )
      .replace('backgroundColor: 0xaaaaaa,', 'backgroundColor: 0x1f222e,\n\t\t\t\t\t\tborderColor: 0x363c52,')
      .replace('borderColor: 0xffffff,', 'borderColor: 0x16b364,')
      .replace('fill: 0xffffff,', 'fill: 0xe5b54d,'),
  );

  editFile(repoDir, 'packages/components-ui-pixi/src/components/UiLabel.svelte', (s) =>
    s
      .replace("fontSize: UI_BASE_FONT_SIZE,\n\t\tfill: WHITE,", "fontSize: UI_BASE_FONT_SIZE,\n\t\tfill: 0xb4bcd0,")
      .replace("fontSize: UI_BASE_FONT_SIZE,\n\t\tfill: WHITE,", "fontSize: UI_BASE_FONT_SIZE,\n\t\tfill: 0xf7f8fa,"),
  );

  editFile(repoDir, 'packages/components-ui-pixi/src/components/UiGameName.svelte', (s) =>
    s
      .replace('fontSize: REM * 1.5,', 'fontSize: REM * 1.1,')
      .replace('fill: WHITE,', 'fill: 0xf7f8fa,')
      .replace(
        '<Text text={clock} onresize={(value) => (clockSizes = value)} {...textProps} />\n<Text text={props.name} x={clockSizes.width + 5} {...textProps} />',
        '<Text text={props.name} {...textProps} />',
      ),
  );

  editFile(repoDir, 'packages/components-shared/src/components/LoaderExample.svelte', (s) =>
    s
      .replace("backgroundColor={'#000000'}", "backgroundColor={'#181a22'}")
      .replace('timeout={2000}', 'timeout={900}')
      .replace(
        '<span class="add-your-loader">Add Your Loader</span>',
        '<span class="add-your-loader">Esmeralda<b class="dot">.</b> · Carregando...</span>',
      )
      .replace(
        '\t.add-your-loader {\n\t\tz-index: 999;\n\t\tcolor: white;\n\t\tposition: absolute;\n\t\ttop: 50%;\n\t\tleft: 50%;\n\t\ttransform: translate(-50%, 10px);\n\t}',
        '\t.add-your-loader {\n\t\tz-index: 999;\n\t\tcolor: #b4bcd0;\n\t\tfont-family: system-ui, sans-serif;\n\t\tfont-size: 13px;\n\t\twhite-space: nowrap;\n\t\tposition: absolute;\n\t\ttop: 50%;\n\t\tleft: 50%;\n\t\ttransform: translate(-50%, 14px);\n\t}\n\t.add-your-loader :global(.dot),\n\t.add-your-loader .dot {\n\t\tcolor: #16b364;\n\t}',
      ),
  );
}

function deduplicateAssets(sourceAssetsDir, targetAssetsDir) {
  if (!fs.existsSync(sourceAssetsDir) || !fs.existsSync(targetAssetsDir)) return 0;
  let linked = 0;
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const targetFile = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(targetFile);
      } else if (entry.isFile()) {
        const rel = path.relative(targetAssetsDir, targetFile);
        const sourceFile = path.join(sourceAssetsDir, rel);
        if (
          fs.existsSync(sourceFile) &&
          fs.statSync(sourceFile).size === fs.statSync(targetFile).size
        ) {
          fs.unlinkSync(targetFile);
          fs.linkSync(sourceFile, targetFile);
          linked += 1;
        }
      }
    }
  };
  walk(targetAssetsDir);
  return linked;
}

async function buildStakeGames(workDir, outDir) {
  const repoDir = path.join(workDir, 'stake-web-sdk');
  fetchPinnedRepo(REPOS.stakeWebSdk.url, REPOS.stakeWebSdk.sha, repoDir);
  patchStakeSharedPackages(repoDir);

  const APP_TITLES = {
    lines: ['LINES GAME', 'LINES'],
    ways: ['WAYS GAME', 'WAYS'],
    cluster: ['CLUSTER GAME', 'CLUSTER'],
    scatter: ['SCATTER GAME', 'SCATTER'],
  };

  for (const app of STAKE_APPS) {
    const [oldName, newName] = APP_TITLES[app];

    editFile(repoDir, `apps/${app}/svelte.config.js`, (s) =>
      replaceOrThrow(s, 'export default config();', `export default config('/arcade/${app}');`, `${app} svelte.config`),
    );

    editFile(repoDir, `apps/${app}/src/app.html`, (s) =>
      s
        .replace(/\t*<link rel="stylesheet" href="https:\/\/use\.typekit\.net\/[^"]+" \/>\r?\n/, '')
        .replace('background-color: black', 'background-color: #181a22'),
    );

    editFile(repoDir, `apps/${app}/src/components/Game.svelte`, (s) =>
      s
        .replace("\timport I18nTest from './I18nTest.svelte';\n", '')
        .replace(`name="${oldName}"`, `name="${newName}"`)
        .replace('text="ADD YOUR LOGO"', 'text="Esmeralda"')
        .replace(
          "fontSize: REM * 1.5,\n\t\t\t\t\t\tfontWeight: '600',\n\t\t\t\t\t\tlineHeight: REM * 2,\n\t\t\t\t\t\tfill: 0xffffff,",
          "fontSize: REM * 1.1,\n\t\t\t\t\t\tfontWeight: '700',\n\t\t\t\t\t\tlineHeight: REM * 1.8,\n\t\t\t\t\t\tfill: 0x16b364,",
        )
        .replace('\t\t<I18nTest />\n', ''),
    );

    editFile(repoDir, `apps/${app}/src/components/Background.svelte`, (s) => {
      let out = s.replace('backgroundColor={0x000000}', 'backgroundColor={0x181a22}');
      if (!out.includes('0x111a18')) {
        out =
          out.trimEnd() +
          '\n\n<Rectangle {...context.stateLayoutDerived.canvasSizes()} backgroundColor={0x111a18} alpha={0.62} zIndex={-1} />\n';
      }
      return out;
    });

    editFile(repoDir, `apps/${app}/src/game/assets.ts`, (s) =>
      s.replace(/new URL\('\.\.\/\.\.\/assets\/([^']+)',\s*import\.meta\.url\)\.href/g, `'/arcade/${app}/assets/$1'`),
    );

    editFile(repoDir, `apps/${app}/src/routes/+layout.svelte`, (s) => {
      let next = s
        .replace(
          'import { Authenticate, LoaderStakeEngine, LoaderExample, LoadI18n }',
          'import { Authenticate, LoaderExample, LoadI18n }',
        )
        .replace(/\r?\n\tlet showYourLoader = \$state\(false\);\r?\n/, '\n')
        .replace(
          /\tconst loaderUrlStakeEngine = new URL\('\.\.\/\.\.\/stake-engine-loader\.gif', import\.meta\.url\)\.href;\r?\n/,
          '',
        )
        .replace(
          "const loaderUrl = new URL('../../loader.gif', import.meta.url).href;",
          `const loaderUrl = '/arcade/${app}/loader.gif';`,
        )
        .replace(
          /<LoaderStakeEngine src=\{loaderUrlStakeEngine\} oncomplete=\{\(\) => \(showYourLoader = true\)\} \/>\s*\{#if showYourLoader\}\s*<LoaderExample src=\{loaderUrl\} \/>[\s\S]*?\{\/if\}/,
          '<LoaderExample src={loaderUrl} />',
        );
      if (next.includes('LoaderStakeEngine')) {
        throw new Error(`LoaderStakeEngine ainda presente em apps/${app}/src/routes/+layout.svelte`);
      }
      return next;
    });
  }

  runSync('pnpm', ['install', '--frozen-lockfile'], repoDir, 'stake-web-sdk install');
  runSync(
    'pnpm',
    [
      '--filter',
      'lines^...',
      '--filter',
      'ways^...',
      '--filter',
      'cluster^...',
      '--filter',
      'scatter^...',
      'run',
      'build',
    ],
    repoDir,
    'stake-web-sdk packages',
  );

  const linesAssetsDir = path.join(outDir, 'lines', 'assets');
  for (const app of STAKE_APPS) {
    await runStakeAppBuild(repoDir, app);
    const dest = path.join(outDir, app);
    fs.rmSync(dest, { recursive: true, force: true });
    fs.cpSync(path.join(repoDir, 'apps', app, 'build'), dest, { recursive: true });
    fs.rmSync(path.join(dest, 'stake-engine-loader.gif'), { force: true });

    if (app !== 'lines') {
      const linked = deduplicateAssets(linesAssetsDir, path.join(dest, 'assets'));
      console.log(`[DEDUP] ${app}: ${linked} assets compartilhados via hardlink`);
    }
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  fs.mkdirSync(opts.out, { recursive: true });
  fs.mkdirSync(opts.work, { recursive: true });

  if (!opts.only || opts.only === 'plinko') buildPlinko(opts.work, opts.out);
  if (!opts.only || opts.only === 'parol-nights') buildParolNights(opts.work, opts.out);
  if (!opts.only || opts.only === 'stake') await buildStakeGames(opts.work, opts.out);

  console.log(`[OK] Jogos compilados (${opts.only ?? 'todos'}) em ${opts.out}`);
}

main().catch((err) => {
  console.error('[ERRO] build-arcade-games:', err);
  process.exit(1);
});
