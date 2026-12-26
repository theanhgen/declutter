// Builds build/<target>/ (an unpacked extension) for chrome and safari, plus build/data.json,
// the payload the extension also fetches remotely (D6).
//   node build.mjs            -> all targets
//   node build.mjs chrome     -> one target
//   DECLUTTER_DATA_URL=https://… node build.mjs   -> bake in the remote data URL (store builds: GitHub Pages)
//   DECLUTTER_TIP_URL=https://… node build.mjs    -> tip link in settings (not in Safari)
//   node build.mjs --store    -> store build: walls default to manual (strangers opt in to accepting
//                                 tracking), declutter's own rule list and an uninstall page on GitHub Pages,
//                                 plus upload zips in dist/ for chrome, edge, opera and firefox
//   node build.mjs --data-only -> build/data.json only (the Pages workflow publishes it as the rule list)
import * as esbuild from 'esbuild';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const root = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));

const STORE = process.argv.includes('--store');
// Published from data/ by .github/workflows/pages.yml on every push that changes it.
const SITE = 'https://theanhgen.github.io/declutter';
const DATA_URL = process.env.DECLUTTER_DATA_URL ?? (STORE ? `${SITE}/data.json` : '');

const TARGETS = {
  chrome: {
    esbuild: ['chrome120'],
    manifest: (m) => {
      m.background = { service_worker: 'background.js' };
      // content_scripts "world": "MAIN" needs 111; also stops older Chromium forks (Opera, Whale) installing it.
      m.minimum_chrome_version = '111';
      // Lets the consent script reach about:blank / srcdoc frames that CMPs render into.
      m.content_scripts[1].match_origin_as_fallback = true;
      return m;
    },
  },
  firefox: {
    esbuild: ['firefox128'],
    // Firefox MV3: event-page background; content_scripts "world": "MAIN" needs 128, data_collection_permissions 140 (142 on Android).
    manifest: (m) => ({
      ...m,
      background: { scripts: ['background.js'] },
      browser_specific_settings: {
        gecko: { id: 'declutter@theanhgen', strict_min_version: '142.0', data_collection_permissions: { required: ['none'], optional: ['browsingActivity'] } },
        gecko_android: { strict_min_version: '142.0' }, // listed for Firefox for Android too
      },
    }),
  },
  safari: {
    esbuild: ['safari16'],
    // Safari runs `scripts` as a non-persistent event page; more predictable than its service worker.
    // Toolbar icon: Safari crops the transparent margin and scales the glyph up to fill its button (~19pt), so a
    // padded 16-64px icon gets upscaled and blurs. Every size, including the toolbar's 19/38, points at one 128px image
    // whose glyph fills it edge to edge, so whatever size Safari resamples it to first, the glyph keeps every pixel.
    manifest: (m) => ({ ...m, background: { scripts: ['background.js'], persistent: false },
      action: { ...m.action, default_icon: Object.fromEntries([16, 19, 32, 38, 48, 64, 96, 128].map((k) => [k, 'icons/toolbar-safari.png'])) } }),
  },
};

// ---- data (bundled fallback + remote payload) ----
function buildData() {
  const rulesDir = path.join(root, 'data/rules-cz');
  const rules = fs.readdirSync(rulesDir).filter((f) => f.endsWith('.json')).sort()
    .map((f) => {
      const rule = readJson(`data/rules-cz/${f}`);
      if (!rule.name || !Array.isArray(rule.detectCmp) || !Array.isArray(rule.optIn) || !Array.isArray(rule.optOut)) {
        throw new Error(`data/rules-cz/${f}: needs name, detectCmp[], optIn[], optOut[]`);
      }
      // Wall rules (cz-wall-*, wall-*) only ever accept; every other rule must be able to refuse.
      if (!/^(cz-)?wall-/.test(rule.name) && !rule.optOut.length) throw new Error(`data/rules-cz/${f}: empty optOut`);
      return rule;
    });
  return {
    schema: 1,
    generated: new Date().toISOString(),
    shorts: readJson('data/shorts.json'),
    consent: { ...readJson('data/consent.json'), rules },
  };
}

// Accept steps by rule name, for sites set to accept: the shortened rules pages get have none (extension/consent/accept.js).
// From the same installed autoconsent, with our corrections (data/accept-fixes.json) for steps that do not accept.
function acceptSteps() {
  const steps = Object.fromEntries(readJson('node_modules/@duckduckgo/autoconsent/rules/rules.json').autoconsent
    .filter((r) => r.optIn?.length).map((r) => [r.name, r.optIn.map(({ comment, ...step }) => step)]));
  for (const [name, { optIn }] of Object.entries(readJson('data/accept-fixes.json'))) {
    if (!steps[name]) throw new Error(`data/accept-fixes.json: no rule ${name} with accept steps`);
    steps[name] = optIn;
  }
  return steps;
}

// Every selector is gated on the <html> attribute the content script sets when the module is off,
// so the stylesheet can stay static (no flash on load) and still be switched off. One rule per selector: in a
// selector list, one selector a browser can't parse drops the whole rule, i.e. all the hiding.
function shortsCss(selectors, module = 'shorts') {
  return selectors.map((s) => `html:not([data-declutter-${module}="off"]) ${s} { display: none !important; }\n`).join('');
}

// ---- languages: extension/i18n/<lang>.json -> _locales/<dir>/messages.json (extension/i18n/README.md) ----
// Chrome and its store have no Irish or Maltese and refuse an unknown locale folder; Portuguese is pt_PT there. Those
// two languages are read from i18n/<lang>.json by i18n.js. Firefox and Safari also get their manifest words.
const EXTRA_LANGS = ['ga', 'mt'];
async function writeLocales(name, out) {
  const { LANGS, messageKey } = await import('./extension/i18n.js');
  for (const lang of LANGS) {
    // The name in the browser and the store: "declutter" first, then what people search for.
    const strings = { name: readJson(`store/i18n/${lang}.json`).name, ...readJson(`extension/i18n/${lang}.json`) };
    const extra = EXTRA_LANGS.includes(lang);
    if (extra) {
      fs.mkdirSync(path.join(out, 'i18n'), { recursive: true });
      fs.writeFileSync(path.join(out, 'i18n', `${lang}.json`), JSON.stringify(strings));
      if (name === 'chrome') continue;
    }
    const words = Object.entries(strings).filter(([k]) => !extra || k === 'name' || k === 'description');
    const dir = path.join(out, '_locales', lang === 'pt' ? 'pt_PT' : lang);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'messages.json'), JSON.stringify(Object.fromEntries(words.map(([k, message]) => [messageKey(k), { message }]))));
  }
}

// ---- icons: a bold rose lowercase "d", drawn on a 16-unit grid without an image library ----
// Flattens M/L/C commands into a polygon.
function flatten(cmds) {
  const pts = [];
  let cur;
  for (const [op, ...v] of cmds) {
    if (op !== 'C') { cur = v; pts.push(v); continue; }
    const [x0, y0] = cur;
    for (let i = 1; i <= 48; i++) {
      const t = i / 48, u = 1 - t;
      pts.push([
        u ** 3 * x0 + 3 * u ** 2 * t * v[0] + 3 * u * t ** 2 * v[2] + t ** 3 * v[4],
        u ** 3 * y0 + 3 * u ** 2 * t * v[1] + 3 * u * t ** 2 * v[3] + t ** 3 * v[5],
      ]);
    }
    cur = v.slice(4);
  }
  return pts;
}

const GLYPH = flatten([
  ['M', 11.3, 1.5], ['L', 14, 1.5], ['L', 14, 14], ['L', 7.65, 14],
  ['C', 3.7, 14, 1.5, 11.95, 1.5, 8.95],
  ['C', 1.5, 5.95, 3.6, 4.0, 6.7, 4.0],
  ['C', 8.1, 4.0, 9.25, 4.45, 10.1, 5.2],
  ['L', 10.1, 2.7],
  ['C', 10.1, 1.9, 10.5, 1.5, 11.3, 1.5],
]);
// The counter is pixel-fit at 16px so the bowl stays open in the toolbar.
const COUNTER = {
  small: flatten([
    ['M', 7.5, 7], ['C', 9.1, 7, 10, 7.8, 10, 9], ['L', 10, 11], ['L', 7.5, 11],
    ['C', 5.9, 11, 5, 10.2, 5, 9], ['C', 5, 7.8, 5.9, 7, 7.5, 7],
  ]),
  large: flatten([
    ['M', 7.8, 7.0], ['C', 9.3, 7.0, 10.15, 7.8, 10.15, 9.1], ['L', 10.15, 11.05], ['L', 7.8, 11.05],
    ['C', 6.2, 11.05, 5.4, 10.25, 5.4, 9.05], ['C', 5.4, 7.85, 6.25, 7.0, 7.8, 7.0],
  ]),
};

function inside(poly, x, y) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < xi + (y - yi) / (yj - yi) * (xj - xi)) hit = !hit;
  }
  return hit;
}

// background: opaque [r, g, b] behind the glyph (app icons); scale: share of the canvas the 16-unit glyph grid fills.
// part: 'bowl' or 'stem' draws only that half as a white mask (an Icon Composer layer; the colour lives in icon.json).
function png(size, { background = null, scale = 1, ss = 8, part = null } = {}) {
  const px = Buffer.alloc(size * (size * 4 + 1));
  const counter = size === 16 && scale === 1 ? COUNTER.small : COUNTER.large;
  const unit = 16 / (size * scale), offset = size * (1 - scale) / 2;
  for (let y = 0; y < size; y++) {
    px[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let covered = 0, stem = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const gx = (x - offset + (sx + 0.5) / ss) * unit - 0.25, gy = (y - offset + (sy + 0.5) / ss) * unit - 0.25;
          if (part && (gx >= 10.1) !== (part === 'stem')) continue;
          if (inside(GLYPH, gx, gy) && !inside(counter, gx, gy)) { covered++; if (gx >= 10.1) stem++; }
        }
      }
      const i = y * (size * 4 + 1) + 1 + x * 4;
      // Two shades on purpose: Safari renders a single-colour toolbar icon as a template (grey, blue when
      // active). The stem is a darker rose so it keeps its colour.
      const a = covered / (ss * ss), light = [201, 101, 117], dark = [168, 74, 92]; // #c96575, #a84a5c
      const rose = part ? [255, 255, 255] : covered ? light.map((v, k) => Math.round(v + (dark[k] - v) * stem / covered)) : light;
      if (background) {
        for (let k = 0; k < 3; k++) px[i + k] = Math.round(background[k] + (rose[k] - background[k]) * a);
        px[i + 3] = 255;
      } else {
        px.set(rose, i);
        px[i + 3] = Math.round(255 * a);
      }
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(px)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Rendering is pure CPU (~30 s per target, minutes on a loaded machine), and the icons only change when the drawing
// code or the glyph does. So each PNG is cached under node_modules/.cache, keyed by a hash of everything that draws it:
// the rendering functions' source, the glyph polygons and the arguments. Shared by worktrees that share node_modules.
const ICON_CACHE = path.join(root, 'node_modules/.cache/declutter-icons');
const ICON_CODE = [flatten, inside, png].map(String).join('\n') + JSON.stringify([GLYPH, COUNTER]);
function icon(size, opts = {}) {
  const key = crypto.createHash('sha256').update(ICON_CODE).update(JSON.stringify([size, opts])).digest('hex').slice(0, 16);
  const file = path.join(ICON_CACHE, `${key}.png`);
  try { return fs.readFileSync(file); } catch {}
  const buf = png(size, opts);
  fs.mkdirSync(ICON_CACHE, { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, file); // atomic: a parallel build never reads half a file
  return buf;
}

async function buildTarget(name, data) {
  const { noticeRules } = await import('./extension/consent/notices.js'); // here: --data-only runs without the extension's files
  const t = TARGETS[name];
  const out = path.join(root, 'build', name);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });

  await esbuild.build({
    entryPoints: {
      background: 'extension/background.js',
      'consent/content': 'extension/consent/content.js',
      'consent/general': 'extension/consent/general.js',
      'consent/open-shadow': 'extension/consent/open-shadow.js',
      'shorts/shorts': 'extension/shorts/shorts.js',
      'shorts/dates': 'extension/shorts/dates.js',
      'shorts/dates-main': 'extension/shorts/dates-main.js',
      'popup/popup': 'extension/popup/popup.js',
      'options/options': 'extension/options/options.js',
      'welcome/welcome': 'extension/welcome/welcome.js',
    },
    absWorkingDir: root,
    outdir: out,
    bundle: true,
    format: 'iife',
    target: t.esbuild,
    legalComments: 'none',
    // Word lists in every European script (consent/general-words.js): as they are, not as \\u escapes three times the size.
    charset: 'utf8',
    // Where the extension fetches newer data from (D6). Empty = bundled data only.
    define: {
      __DATA_URL__: JSON.stringify(DATA_URL),
      // Opened when the extension is removed (Chrome, Firefox): a static page asking what went wrong, no tracking.
      __UNINSTALL_URL__: JSON.stringify(STORE && name !== 'safari' ? `${SITE}/bye.html` : ''),
      __WALLS_DEFAULT__: JSON.stringify(STORE ? 'manual' : 'auto'),
      __TARGET__: JSON.stringify(name),
      // background.js parses this instead of fetching data.json when the worker wakes.
      __BUNDLED_DATA__: JSON.stringify(JSON.stringify(data)),
      __ACCEPT_STEPS__: JSON.stringify(JSON.stringify(acceptSteps())),
      // Rules for notices with nothing to refuse (consent/notices.js).
      __NOTICES__: JSON.stringify(noticeRules(readJson('node_modules/@duckduckgo/autoconsent/rules/rules.json').autoconsent)),
      // Tip link in settings. Never in Safari: App Store tips must be in-app purchases (the container app has them).
      __TIP_URL__: JSON.stringify(name === 'safari' ? '' : process.env.DECLUTTER_TIP_URL ?? ''),
    },
    logLevel: 'warning',
  });

  const copy = (from, to) => {
    fs.mkdirSync(path.dirname(path.join(out, to)), { recursive: true });
    fs.copyFileSync(path.join(root, from), path.join(out, to));
  };
  copy('extension/popup/popup.html', 'popup/popup.html');
  copy('extension/tokens.css', 'tokens.css');
  copy('extension/popup/d.svg', 'popup/d.svg');
  // Martian Mono (OFL-1.1, @fontsource-variable/martian-mono 5.3.0): the same mono on every OS.
  for (const f of ['martian-mono-latin.woff2', 'martian-mono-latin-ext.woff2', 'martian-mono-cyrillic.woff2', 'OFL.txt']) copy(`extension/fonts/${f}`, `fonts/${f}`);
  copy('extension/options/options.html', 'options/options.html');
  copy('extension/welcome/welcome.html', 'welcome/welcome.html');
  copy('extension/consent/gpc.js', 'consent/gpc.js');
  copy('extension/shorts/dnr-rules.json', 'shorts/dnr-rules.json');
  copy('LICENSE', 'LICENSE');
  copy('node_modules/@duckduckgo/autoconsent/LICENSE', 'licenses/autoconsent-MPL-2.0.txt');
  fs.writeFileSync(path.join(out, 'shorts/shorts.css'), shortsCss(data.shorts.hide) + shortsCss(data.shorts.posts, 'posts')
    + shortsCss(data.shorts.playables ?? [], 'playables'));
  fs.writeFileSync(path.join(out, 'data.json'), JSON.stringify(data));
  fs.mkdirSync(path.join(out, 'icons'));
  // Toolbar sizes (16/32 and toolbar-*) fill the slot like Chrome's own icons; the grid's own margin is enough
  // (0.5625 left the glyph at ~44% of the slot, half the size of its neighbours). 48/128 are the store and
  // extension-page icons, which keep the usual padding. Safari's toolbar has its own image (TARGETS.safari).
  for (const s of [16, 32, 48, 128]) fs.writeFileSync(path.join(out, `icons/${s}.png`), icon(s, { scale: s <= 32 ? 1 : 0.75 }));
  // Safari draws the toolbar button larger than 16pt and on 2x/3x screens; from 32px alone it upscales and blurs.
  for (const s of [48, 64, 96]) fs.writeFileSync(path.join(out, `icons/toolbar-${s}.png`), icon(s));
  // scale 1.26: the glyph spans 12.5 of the grid's 16 units; this fills the canvas with a hair for antialiasing.
  if (name === 'safari') fs.writeFileSync(path.join(out, 'icons/toolbar-safari.png'), icon(128, { scale: 1.26 }));

  const manifest = t.manifest({ ...readJson('extension/manifest.base.json'), version: pkg.version });
  await writeLocales(name, out);
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`built build/${name}`);
}

// node build.mjs --app-icon: regenerate the app icon as a layered Icon Composer file (AppIcon.icon) for the iPhone and
// Mac apps. Two glyph layers, the rose bowl and the darker stem, as 1024 white masks on a light/dark background; the
// colours are in icon.json, so the system can render the light, dark, clear and tinted appearances. Xcode builds the
// flat icons for older OS versions from the same file.
if (process.argv.includes('--app-icon')) {
  const srgb = (hex) => `extended-srgb:${[0, 2, 4].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(5)).join(',')},1.00000`;
  const fill = (light, dark) => [{ value: { solid: srgb(light) } }, { appearance: 'dark', value: { solid: srgb(dark) } }];
  const layer = (name, colour) => ({ 'fill-specializations': fill(colour, colour), glass: true, 'image-name': `${name}.png`, name });
  const icon = {
    'fill-specializations': fill('f7f7f7', '1c1c1e'),
    groups: [{
      layers: [layer('stem', 'a84a5c'), layer('bowl', 'c96575')],
      name: 'd',
      shadow: { kind: 'neutral', opacity: 0.5 },
      specular: true,
      translucency: { enabled: false, value: 0.5 },
    }],
    'supported-platforms': { squares: 'shared' },
  };
  for (const app of ['iOSApp', 'App']) {
    const dir = path.join(root, 'safari', app, 'AppIcon.icon');
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(path.join(dir, 'Assets'), { recursive: true });
    for (const part of ['bowl', 'stem']) fs.writeFileSync(path.join(dir, `Assets/${part}.png`), png(1024, { scale: 0.62, ss: 2, part }));
    fs.writeFileSync(path.join(dir, 'icon.json'), JSON.stringify(icon, null, 2) + '\n');
    // The layered icon replaces the flat PNG set; two icons named AppIcon would clash.
    fs.rmSync(path.join(root, 'safari', app, 'Assets.xcassets/AppIcon.appiconset'), { recursive: true, force: true });
    console.log(`wrote ${path.relative(root, dir)}`);
  }
  process.exit(0);
}

const wanted = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const names = wanted.length ? wanted : Object.keys(TARGETS);
for (const n of names) if (!TARGETS[n]) throw new Error(`unknown target ${n}`);
// The store zips are packed from the working tree, the AMO source zip from HEAD (git archive): with uncommitted or
// untracked changes the two differ, and AMO's reviewers rebuild something other than what was uploaded (#98).
if (STORE && names.some((n) => n !== 'safari')) {
  const { execFileSync } = await import('node:child_process');
  const dirty = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim();
  if (dirty) {
    console.error(`--store needs a clean tree (the AMO source zip is git archive HEAD); commit or remove first:\n${dirty}`);
    process.exit(1);
  }
}
const data = buildData();
fs.mkdirSync(path.join(root, 'build'), { recursive: true });
fs.writeFileSync(path.join(root, 'build/data.json'), JSON.stringify(data, null, 2));
if (process.argv.includes('--data-only')) process.exit(0);
for (const n of names) await buildTarget(n, data);

// Store zips (manifest at the zip root). Edge and Opera take the same package as Chrome; each gets a zip under its own
// name so a form is never fed the wrong file (scripts/check-packages.mjs checks what each store refuses). Safari ships
// through App Store Connect from Xcode, not a zip.
const PACKED_FOR = { chrome: ['chrome', 'edge', 'opera'], firefox: ['firefox'] };
if (STORE) {
  const { execFileSync } = await import('node:child_process');
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  for (const n of names.filter((n) => n !== 'safari')) {
    for (const store of PACKED_FOR[n]) {
      const zip = path.join(root, 'dist', `declutter-${store}-${pkg.version}.zip`);
      fs.rmSync(zip, { force: true });
      execFileSync('zip', ['-qrX', zip, '.', '-x', '.*'], { cwd: path.join(root, 'build', n) });
      console.log(`packed ${path.relative(root, zip)}`);
    }
  }
  // AMO asks for source when the upload is bundled: the tracked tree, rebuilt with `npm ci && npm run store`.
  const src = path.join(root, 'dist', `declutter-source-${pkg.version}.zip`);
  fs.rmSync(src, { force: true });
  execFileSync('git', ['archive', '--format=zip', '-o', src, 'HEAD'], { cwd: root });
  console.log(`packed ${path.relative(root, src)}`);
}
