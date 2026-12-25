// Banner wording written by other people: the translations published consent tools ship on npm. Fetched into
// build/corpus (not committed: each has its own licence) and turned into { src, lang, title, text, accept, reject,
// settings, save, close, cats, panel }. Half of it (by source and language) is held out: see held().
//   node test/general/corpus.mjs     → build/corpus/corpus.json
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const dir = path.join(root, 'build/corpus');
const PACKAGES = { klaro: 'klaro@0.7.21', tarte: 'tarteaucitronjs@1.40.0', c15t: '@c15t/translations@3.2.2', nuxt: '@dargmuesli/nuxt-cookie-control@10.1.0', nuxt1: 'nuxt-cookie-control@1.9.93', orejime: 'orejime@3.2.1' };
const LANGS = 'bg hr cs da nl en et fi fr de el hu ga it lv lt mt pl pt ro sk sl es sv no is uk tr sr bs sq mk ca gl eu lb oc cy'.split(' ');
const hash = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0, 2166136261);
export const held = (key) => hash(key) % 2 === 1;

function yaml(text) {
  const out = {}, stack = [[-1, out]];
  let last = null;
  for (const raw of text.split('\n')) {
    if (!raw.trim() || raw.trim()[0] === '#') continue;
    const depth = raw.search(/\S/), m = raw.match(/^\s*([\w-]+):(?:\s+(.*))?$/);
    if (m && (!last || depth <= last.depth || last.open)) {
      while (stack.at(-1)[0] >= depth) stack.pop();
      const at = stack.at(-1)[1];
      if (m[2] && !/^[>|]-?$/.test(m[2])) { at[m[1]] = m[2]; last = { at, key: m[1], depth }; } else { at[m[1]] = {}; stack.push([depth, at[m[1]]]); last = { at, key: m[1], depth, open: true }; }
    } else if (last) { last.at[last.key] = `${typeof last.at[last.key] === 'string' ? `${last.at[last.key]} ` : ''}${raw.trim()}`; last.open = false; }
  }
  const clean = (o) => { for (const k in o) if (typeof o[k] === 'string') o[k] = o[k].trim().replace(/^(['"])(.*)\1$/s, '$2').replace(/''/g, "'"); else clean(o[k]); return o; };
  return clean(out);
}

async function build() {
  const rows = [];
  const files = (d, re) => fs.readdirSync(d).filter((f) => re.test(f)).map((f) => path.join(d, f));
  const add = (r) => {
    r.lang = { nb: 'no', nn: 'no', se: 'sv' }[r.lang] ?? r.lang.slice(0, 2);
    for (const k in r) if (typeof r[k] === 'string') r[k] = r[k].replace(/<[^>]+>/g, '').replace(/\{[^}]*\}|%\w+/g, 'web').trim();
    if (LANGS.includes(r.lang) && r.text && r.accept && (r.reject || r.save)) rows.push(r);
  };
  for (const [name, spec] of Object.entries(PACKAGES)) {
    const to = path.join(dir, name);
    if (fs.existsSync(to)) continue;
    fs.mkdirSync(to, { recursive: true });
    const tgz = execFileSync('npm', ['pack', spec, '--silent', '--pack-destination', dir], { encoding: 'utf8' }).trim();
    execFileSync('tar', ['xzf', path.join(dir, tgz), '-C', to, '--no-same-owner']);
  }
  const at = (n, p) => path.join(dir, n, 'package', p);
  for (const f of files(at('klaro', 'src/translations'), /^[a-z_]{2,7}\.yml$/)) {
    const t = yaml(fs.readFileSync(f, 'utf8')), lang = path.basename(f, '.yml'), cats = Object.values(t.purposes ?? {}).map((p) => p?.title).filter((x) => typeof x === 'string');
    add({ src: 'klaro', lang, title: t.consentNotice?.title, text: (t.consentNotice?.description ?? '').replace(/\{purposes\}/, cats.slice(0, 2).join(', ')), accept: t.ok, reject: t.decline, settings: t.consentNotice?.learnMore });
    add({ src: 'klaro-panel', lang, panel: true, cats, title: t.consentModal?.title, text: t.consentModal?.description, accept: t.acceptAll, save: t.acceptSelected ?? t.save, reject: t.decline });
  }
  for (const f of files(at('tarte', 'lang'), /^tarteaucitron\.[a-z]{2}\.js$/)) {
    const box = { tarteaucitron: {} };
    vm.runInNewContext(fs.readFileSync(f, 'utf8'), box);
    const t = box.tarteaucitron.lang, lang = path.basename(f).split('.')[1];
    add({ src: 'tarte', lang, text: t.alertBigPrivacy, accept: t.acceptAll, reject: t.denyAll, settings: t.personalize });
    add({ src: 'tarte-panel', lang, title: t.info, text: t.disclaimer, accept: t.allow, reject: t.deny });
  }
  const { baseTranslations } = await import(pathToFileURL(at('c15t', 'dist/all.js')));
  for (const [lang, t] of Object.entries(baseTranslations)) {
    const cats = Object.values(t.consentTypes ?? {}).map((c) => c.title);
    add({ src: 'c15t', lang, title: t.cookieBanner.title, text: t.cookieBanner.description, accept: t.common.acceptAll, reject: t.common.rejectAll, settings: t.common.customize });
    add({ src: 'c15t-panel', lang, panel: true, cats, title: t.consentManagerDialog.title, text: t.consentManagerDialog.description, accept: t.common.acceptAll, save: t.common.save });
  }
  for (const [n, d] of [['nuxt', at('nuxt', 'dist')], ['nuxt1', at('nuxt1', 'locale')]]) {
    for (const f of fs.readdirSync(d, { recursive: true }).map((x) => path.join(d, x)).filter((x) => /(^|[/\\])[a-z]{2}(-[A-Z]{2})?\.(m?js|ts)$/.test(x))) {
      const src = fs.readFileSync(f, 'utf8').replace(/export default/, 'out =').replace(/^\s*(import|export).*$/gm, '');
      const box = { out: null };
      try { vm.runInNewContext(src, box); } catch { continue; }
      const t = box.out, lang = path.basename(f).slice(0, 2);
      if (!t) continue;
      add({ src: n, lang, title: t.bannerTitle ?? t.barTitle, text: t.bannerDescription ?? t.barDescription, accept: t.acceptAll, reject: t.declineAll ?? t.rejectAll, settings: t.manageCookies });
      add({ src: `${n}-necessary`, lang, title: t.bannerTitle ?? t.barTitle, text: t.bannerDescription ?? t.barDescription, accept: t.accept ?? t.acceptAll, reject: t.acceptNecessary, settings: t.manageCookies });
    }
  }
  for (const f of files(at('orejime', 'dist'), /^orejime-standard-[a-z]{2}\.js$/)) {
    const s = fs.readFileSync(f, 'utf8'), lang = f.slice(-5, -3);
    const get = (k) => { const m = s.match(new RegExp(`banner:\\{[^}]*?\\b${k}:"((?:[^"\\\\]|\\\\.)*)"`)) ?? s.match(new RegExp(`banner:\\{[\\s\\S]{0,900}?\\b${k}:"((?:[^"\\\\]|\\\\.)*)"`)); return m && JSON.parse(`"${m[1]}"`); };
    add({ src: 'orejime', lang, title: get('title'), text: (get('description') ?? '').replace(/\{purposes\}/, 'marketing'), accept: get('accept'), reject: get('decline'), settings: get('configure') });
  }
  fs.writeFileSync(path.join(dir, 'corpus.json'), JSON.stringify(rows));
  return rows;
}
export async function corpus() {
  const f = path.join(dir, 'corpus.json');
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : build();
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = await build(), by = {};
  for (const r of rows) by[r.src] = (by[r.src] ?? 0) + 1;
  console.log(by, 'held out:', rows.filter((r) => held(`${r.src.split('-')[0]}:${r.lang}`)).length, 'of', rows.length);
}
