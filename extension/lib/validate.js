// The one gate for service files: build, tests, guides and the running extension all use it.
// A service file is data. It can name what to look for; it can't bring code, regular expressions or other sites.
export const SCHEMA = 1;
export const GOALS = ['cancel', 'withdraw', 'delete'];
export const OWN_DETAILS = ['name', 'email', 'address', 'customer', 'contract'];
const STEP = {
  goto: ['url'], signin: [], find: ['target'], click: ['target', 'final', 'effect', 'optional'], decline: ['target', 'optional'],
  fill: ['target', 'from', 'text'], choose: ['target'], user: ['say'], read: ['as', 'after'],
  already: ['text'], confirm: ['text'], check: ['url', 'text', 'absent'],
};
const TARGET = ['text', 'role', 'css', 'contains'];
const TOP = ['schema', 'id', 'version', 'name', 'countries', 'kind', 'lang', 'hosts', 'home', 'help', 'sources', 'verified', 'mail', 'only', 'flows'];
const DAY = 86400000;

export function validate(s, { local = false } = {}) {
  const errs = [], bad = (m) => errs.push(m);
  const url = (u, where, own = true) => {
    let p; try { p = new URL(u); } catch { return bad(`${where}: not a URL`); }
    if (p.protocol !== 'https:' && !(local && p.protocol === 'http:' && /(^|\.)localhost$/.test(p.hostname))) bad(`${where}: needs https`);
    if (own && !hostOk(s, u)) bad(`${where}: ${p.hostname} is not in hosts`);
  };
  const str = (v, where, max = 300) => (typeof v === 'string' && v && v.length <= max) || bad(`${where}: needs a short text`);
  const texts = (v, where) => (Array.isArray(v) && v.length && v.every((x) => str(x, where))) || bad(`${where}: needs a list of texts`);
  const only = (o, keys, where) => { for (const k of Object.keys(o)) if (!keys.includes(k)) bad(`${where}: unknown "${k}"`); };
  if (!s || typeof s !== 'object') return ['not an object'];
  only(s, TOP, 'service');
  if (s.schema !== SCHEMA) bad('schema: must be 1');
  if (!/^[a-z0-9-]+$/.test(s.id ?? '')) bad('id: lowercase letters, digits, dashes');
  if (!Number.isInteger(s.version) || s.version < 1) bad('version: whole number from 1');
  str(s.name, 'name', 80);
  if (!Array.isArray(s.hosts) || !s.hosts.length || s.hosts.some((h) => !/^[a-z0-9.-]+$/.test(h) || !h.includes('.'))) { bad('hosts: list of host names'); return errs; }
  if (s.home) url(s.home, 'home');
  if (s.help) url(s.help, 'help', false);
  if (s.verified !== false) {
    const v = s.verified;
    if (!v || typeof v !== 'object') bad('verified: false, or who, when and where');
    else {
      only(v, ['date', 'by', 'evidence', 'goals', 'locale'], 'verified');
      if (!/^\d{4}-\d\d-\d\d$/.test(v.date ?? '') || Number.isNaN(Date.parse(v.date)) || Date.parse(v.date) > Date.now() + DAY) bad('verified.date: a real past day');
      str(v.by, 'verified.by'); str(v.evidence, 'verified.evidence'); str(v.locale, 'verified.locale', 10);
      if (!Array.isArray(v.goals) || !v.goals.length || v.goals.some((g) => !s.flows?.[g])) bad('verified.goals: the flows that were seen to work');
    }
  }
  for (const [i, src] of (s.sources ?? []).entries()) { only(src, ['url', 'accessed', 'note'], `sources[${i}]`); url(src.url, `sources[${i}]`, false); }
  if (!s.sources?.length) bad('sources: at least one, with a date');
  only(s.flows ?? {}, GOALS, 'flows');
  for (const [goal, f] of Object.entries(s.flows ?? {})) {
    only(f, ['undo', 'cost', 'steps'], goal);
    if (!Array.isArray(f.steps) || !f.steps.length) { bad(`${goal}: no steps`); continue; }
    f.steps.forEach((st, i) => {
      const w = `${goal}[${i}] ${st?.do}`;
      if (!Object.hasOwn(STEP, st?.do ?? '')) return bad(`${w}: unknown step`);
      only(st, ['do', 'note', ...STEP[st.do]], w);
      if (STEP[st.do].includes('target')) {
        const t = st.target;
        if (!t || typeof t !== 'object') return bad(`${w}: needs a target`);
        only(t, TARGET, w);
        if (!t.text && !t.css) bad(`${w}: target needs text or css`);
        // A CSS selector alone can't tell what a button does, so clicks always name the words on it.
        if (['click', 'decline', 'choose'].includes(st.do) && !t.text) bad(`${w}: a press must name the words on the button`);
        if (t.text) texts(t.text, w);
        if (t.css) str(t.css, w, 120);
        if (t.role && !['button', 'link', 'field'].includes(t.role)) bad(`${w}: role`);
      }
      if (st.url) url(st.url, w);
      if (st.do === 'goto' && !st.url) bad(`${w}: needs url`);
      if (st.do === 'fill') {
        if (!!st.from === !!st.text) bad(`${w}: from or text, not both`);
        if (st.from && !OWN_DETAILS.includes(st.from)) bad(`${w}: unknown detail`);
        if (st.text) str(st.text, w, 40);
      }
      if (st.do === 'confirm' || st.do === 'already') texts(st.text, w);
      if (st.do === 'check') { if (st.text) texts(st.text, w); if (st.absent) texts(st.absent, w); if (!st.text && !st.absent) bad(`${w}: text or absent`); }
      if (st.do === 'user') str(st.say, w);
      if (st.do === 'read') { str(st.as, w, 40); str(st.after, w, 80); }
    });
    if (!f.steps.some((x) => x.do === 'confirm')) bad(`${goal}: no confirm step, so nothing would prove the result`);
    const last = f.steps.map((x) => x.do).lastIndexOf('click');
    if (last >= 0 && f.steps.findIndex((x) => x.do === 'confirm') < last) bad(`${goal}: a press after the confirm step`);
  }
  return errs;
}

export const hostOk = (s, u) => { try { const h = new URL(u).hostname; return s.hosts.some((x) => h === x || h.endsWith(`.${x}`)); } catch { return false; } };

// A check older than this no longer counts as one: sites change.
export const FRESH_DAYS = 90;
export const isVerified = (s, goal, now = Date.now()) => !!s?.verified && !!s.verified.goals?.includes(goal)
  && now - Date.parse(s.verified.date) <= FRESH_DAYS * DAY && now >= Date.parse(s.verified.date) - DAY;
