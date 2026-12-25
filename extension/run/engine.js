// The flow engine. It knows nothing about chrome.*: `page` looks and presses, `ask` puts a question to the person,
// `note` writes to the exit file. Promises kept here, whatever a service file says:
//  - nothing that sends, ends or deletes is pressed without the person's own press on our side, showing the page's words;
//  - nothing that keeps, pauses, pays, buys or accepts is pressed at all;
//  - "done" needs the page's own statement, new since the press.
import { costs, meaning, norm, says, sentences, statements, verdict } from '../lib/words.js';
import { hostOk, isVerified } from '../lib/validate.js';

const WAIT = 9000, STEP_MS = 250;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LEAVES_SESSION = /log ?out|sign ?out|log ?off|sign ?up|register|create (an )?account|abmelden|ausloggen|registrieren|deconnexion|se deconnecter|creer|cerrar sesion|registrarse|crear|esci|registrati|uitloggen|registreren|odhlasit|registrovat|wyloguj|zarejestruj|logga ut|log ud|kirjaudu ulos/;
class End extends Error { constructor(result) { super(result.state); this.result = result; } }
const end = (state, reason, more = {}) => { throw new End({ state, reason, ...more }); };

export const GOAL_WORDS = { cancel: 'end the subscription', withdraw: 'withdraw from the contract', delete: 'delete the account' };

export async function runFlow({ service, goal, page, ask, note = async () => {}, details = {}, wait = WAIT }) {
  const flow = service.flows?.[goal];
  const checked = isVerified(service, goal);
  let pressed = null; // { before: page text, label } of the last press the person confirmed
  const live = () => pressed && !pressed.passed; // pressed, and the way did not simply go on to the next step
  let signins = 0, lost = 0, aways = 0;

  const answer = async (q) => {
    const a = await ask(q);
    if (a === 'stop') end(live() ? 'unsure' : 'declined', live() ? `you stopped after "${pressed.label}" was pressed; look at the account to see where it stands` : pressed ? `you stopped it before the last press. "${pressed.label}" only led to the next step, as far as the page shows` : 'you stopped it. nothing was sent or ended');
    return a;
  };

  // Waits until the page stands still, then deals with what only the person can do: other sites, passwords, codes.
  async function settle() {
    let last = null, t0 = Date.now(), v;
    for (;;) {
      v = await page.look();
      const sig = v && `${v.url} ${v.ready} ${v.text.length} ${v.controls.length}`;
      if (v && v.ready === 'complete' && sig === last) break;
      if (Date.now() - t0 > 15000) { if (v) break; v = { away: true, url: await page.url() }; break; }
      if (!v && Date.now() - t0 > 3000) { const u = await page.url(); if (!hostOk(service, u || '')) { v = { away: true, url: u }; break; } }
      last = sig; await sleep(STEP_MS);
    }
    if (v.away || !hostOk(service, v.url)) {
      let h = v.url || 'another site'; try { h = new URL(v.url).hostname; } catch {}
      if (++aways > 3) end('stopped', `the page is at ${h}, which does not belong to ${service.name}`);
      await answer({ kind: 'away', host: h });
      return settle();
    }
    return v;
  }
  async function human(v) {
    if (v.password) {
      if (++signins > 4) end('stopped', 'the page keeps asking for a password');
      await answer({ kind: 'signin', url: v.url }); return true;
    }
    if (v.code) {
      if (++signins > 4) end('stopped', 'the page keeps asking for a code');
      await answer({ kind: 'code', url: v.url }); return true;
    }
    return false;
  }
  async function ready() { let v = await settle(); while (await human(v)) v = await settle(); return v; }

  const isNew = (s) => !pressed || !norm(pressed.before).includes(norm(s));
  const about = (s, lang) => { const m = meaning(s, lang); return m.obj || m.acc || m.cancel || m.dismiss || m.wd || m.del; };

  // What does the page say after a press? null = nothing yet.
  function outcome(v, wants) {
    const st = statements(v.text, v.lang);
    const hit = wants && says(v.text, wants, v.lang);
    if (hit && isNew(hit)) return { state: 'confirmed', said: hit };
    const fail = st.fail.find(isNew), mail = st.mail.find(isNew), done = st.done.find((s) => isNew(s) && about(s, v.lang))
      ?? (goal !== 'delete' && !v.controls.some((c) => rank(c, v, true) >= 60) ? st.ends.find(isNew) : undefined);
    if (mail) return { state: 'requested', said: mail, reason: 'the site wants you to open a link in an e-mail. it is not done until you do' };
    if (fail) return { state: 'failed', said: fail, reason: 'the site reported a problem. treat it as not done' };
    if (done) return { state: 'confirmed', said: done };
    return null;
  }
  async function finish(o, v) {
    await note({ log: `${o.state}: ${o.said ?? o.reason}` });
    throw new End({ ...o, url: v.url, proof: await page.proof(v, o.said) });
  }

  // The one place that presses. seen = what page.find returned, which is also what the person is shown.
  async function press(target, step = {}, v) {
    let c = await page.find(target);
    if (c.many) end('stopped', `there are several different buttons called "${c.many[0]}". press the right one yourself`);
    if (c.none) end('stopped', `the button ${quote(target)} is not on the page any more`);
    if (c.disabled || c.missing.length) {
      if (v.card && c.missing.length) end('stopped', 'the page asks for payment details. leave never pays');
      await answer({ kind: 'fill', fields: c.missing, url: v.url });
      v = await ready(); c = await page.find(target);
      if (!c.print) end('stopped', `the button ${quote(target)} is not on the page any more`);
      if (c.disabled || c.missing.length) end('stopped', `the page still wants something filled in: ${c.missing.join(', ') || 'the button is switched off'}`);
    }
    if (c.covered) {
      await answer({ kind: 'covered', label: c.label || c.aria });
      c = await page.find(target);
      if (!c.print || c.covered) end('stopped', `something on the page covers the button "${c.label ?? quote(target)}"`);
    }
    const j = verdict(c, v.lang);
    if (j.level === 'never') end('stopped', `${j.why}. leave does not press that`);
    const label = c.label || c.aria;
    // Only a flow that was seen to work on the live site may skip the question, and never where the words end something.
    const asks = j.level === 'confirm' && !(checked && step.final === false && !j.strong);
    if (asks || step.final) {
      const now = await page.look();
      await answer({
        kind: 'final', label, url: v.url, goal, effect: step.effect ?? '', undo: flow?.undo ?? '', cost: flow?.cost ?? '',
        said: costs(now?.text ?? v.text), context: contextOf(now?.text ?? v.text, label), checked: c.checked, sure: !!step.final, link: !!c.href,
      });
      pressed = { before: now?.text ?? v.text, label, url: v.url };
      await note({ pressed: { label, url: v.url, at: new Date().toISOString() } });
    } else await note({ log: `opened "${label}"` });
    const r = await page.press(target, c.print, v.url);
    if (r?.changed) { if (asks) pressed = null; end('stopped', `${r.changed}. nothing was pressed`); }
    return label;
  }

  async function byFile() {
    const steps = flow.steps;
    for (let i = 0; i < steps.length; i++) {
      let s = steps[i];
      if (s.do === 'goto') { await page.goto(s.url); await ready(); continue; }
      if (s.do === 'user') { await answer({ kind: 'user', say: s.say }); await ready(); continue; }
      if (s.do === 'signin') { await ready(); continue; }
      if (s.do === 'already') {
        const v = await ready(), hit = says(v.text, s.text, v.lang);
        if (hit) await finish({ state: 'already', said: hit, reason: 'it was already done before leave did anything' }, v);
        continue;
      }
      if (s.do === 'read') {
        const v = await ready(), at = sentences(v.text).find((x) => norm(x).includes(norm(s.after)));
        await note({ read: { [s.as]: at ?? 'not on the page' } }); continue;
      }
      if (s.do === 'confirm') {
        const o = await until((v) => outcome(v, s.text));
        const v = await settle();
        if (!o) end(pressed ? 'unsure' : 'stopped', pressed ? `"${pressed.label}" was pressed, but the page does not say that it worked. look at your account before you count on it` : 'the page does not say what the steps expect', { url: v.url, proof: pressed ? await page.proof(v, '') : null });
        const check = steps.slice(i + 1).find((x) => x.do === 'check');
        if (o.state === 'confirmed' && check) {
          const proof = await page.proof(v, o.said);
          if (check.url) await page.goto(check.url);
          const w = await ready();
          const still = check.absent && says(w.text, check.absent, w.lang), ok = !check.text || says(w.text, check.text, w.lang);
          if (still || !ok) end('unsure', `the site said "${o.said}", but the account page ${still ? `still says "${still}"` : 'does not show it'}`, { said: o.said, url: w.url, proof });
          end('confirmed', '', { said: o.said, seenAgain: ok && ok !== true ? ok : '', url: v.url, proof });
        }
        await finish(o, v);
      }
      if (s.do === 'check') continue;
      // Steps with a target. An optional one may be skipped when a later one is already there.
      const found = await until(async () => {
        for (let j = i; j < steps.length; j++) {
          const x = steps[j];
          if (x.do === 'confirm') { const v = await page.look(); return v && pressed && outcome(v, x.text) ? { j } : null; }
          if (!x.target) return j > i ? { j } : null;
          const c = await page.find(x.do === 'fill' ? { ...x.target, role: 'field' } : x.target, x.do === 'choose');
          if (c?.print || c?.many || c?.choice) return { j };
          if (!x.optional) return null;
        }
        return null;
      });
      const v = await settle();
      if (!found) {
        const o = pressed && outcome(v);
        if (o && o.state !== 'confirmed') await finish(o, v);
        end(live() ? 'unsure' : 'stopped', `the page does not match step ${i + 1} (${s.do} ${quote(s.target)}). ${live() ? `"${pressed.label}" was already pressed: look at your account` : 'nothing was pressed that ends anything'}`, { url: v.url, step: i + 1, mismatch: true });
      }
      i = found.j; s = steps[i];
      if (pressed && ['click', 'decline', 'choose', 'fill', 'find'].includes(s.do)) pressed.passed = true;
      if (['confirm', 'goto', 'signin', 'user', 'read', 'already', 'check'].includes(s.do)) { i--; continue; }
      if (s.do === 'find') { await note({ log: `found ${quote(s.target)}` }); continue; }
      if (s.do === 'fill') {
        const value = s.text ?? details[s.from];
        if (!value) { await answer({ kind: 'fill', fields: [`${s.target.text?.[0] ?? 'the marked field'} (your ${s.from}; not in your details)`], url: v.url }); continue; }
        const r = await page.fill(s.target, value);
        if (r?.secret) end('stopped', 'this field is for a password, code or card. leave never fills those');
        if (!r?.ok) end('stopped', `could not fill ${quote(s.target)}`);
        continue;
      }
      if (s.do === 'choose') {
        const m = meaning(s.target.text[0], v.lang);
        if (m.accept || m.keep || m.pay || m.pause) end('stopped', `"${s.target.text[0]}" would accept or keep something`);
        const r = await page.choose(s.target);
        if (!r?.ok) end('stopped', `could not choose ${quote(s.target)}`);
        continue;
      }
      await press(s.target, s, v);
      await ready();
    }
    end('unsure', 'the steps ended without a confirmation');
  }

  // Polls the page; passwords and codes that turn up on the way go to the person and restart the clock.
  async function until(fn) {
    let t0 = Date.now();
    for (;;) {
      const v = await settle();
      const r = await fn(v);
      if (r) return r;
      if (await human(v)) { t0 = Date.now(); continue; }
      if (Date.now() - t0 > wait) return null;
      await sleep(STEP_MS);
    }
  }

  // No file for this service, or one without steps: find the way by the meaning of the words on the buttons.
  async function byMeaning() {
    const tried = new Map();
    let inside = false, way = null;
    for (let n = 0; n < 25; n++) {
      const v = await ready();
      const o = pressed ? outcome(v) : null;
      if (o?.state === 'confirmed' && goal === 'cancel' && way) {
        // The company's word is saved first; then one more look at the page where the way out began.
        const proof = await page.proof(v, o.said);
        await note({ log: `confirmed: ${o.said}` });
        let still = false;
        try { await page.goto(way.url); const w = await settle(); still = !w.password && w.controls.some((c) => c.print === way.print); } catch {}
        end('confirmed', still ? `but the page where you started still shows "${way.label}". look at your account again in a day` : '', { said: o.said, url: v.url, proof });
      }
      if (o) await finish(o, v);
      if (!pressed) {
        const all = statements(v.text, v.lang), st = [...all.done, ...all.ends].find((s) => { const m = meaning(s, v.lang); return goal === 'delete' ? m.del && m.acc : m.obj; });
        if (st && !v.controls.some((c) => rank(c, v, false) >= 70)) await finish({ state: 'already', said: st, reason: 'the page says so already. leave pressed nothing' }, v);
      }
      const list = v.controls.filter((c) => !c.disabled || inside).map((c) => ({ c, r: rank(c, v, inside) }))
        .filter((x) => x.r > 0 && !tried.has(x.c.print + v.url)).sort((a, b) => b.r - a.r);
      const best = list[0]?.c;
      if (!best) {
        if (pressed && !(await until((w) => outcome(w) || w.url !== v.url || w.text !== v.text))) end('unsure', `"${pressed.label}" was pressed, but the page does not say that it worked. look at your account`, { url: v.url, proof: await page.proof(v, '') });
        else if (pressed) continue;
        const never = v.controls.map((c) => ({ c, j: verdict(c, v.lang) })).find((x) => x.j.level === 'never' && (meaning(x.c.label, v.lang).cancelPlan || meaning(x.c.label, v.lang).del));
        if (never && inside) end('stopped', `${never.j.why}. leave does not press that; if you accept it, press it yourself`, { url: v.url });
        if (++lost > 2) end('stopped', 'no way out found on this page', { url: v.url, lost: true });
        await answer({ kind: 'lost', frames: v.frames, url: v.url });
        continue;
      }
      lost = 0;
      if (pressed && rank(best, v, inside) >= 45) pressed.passed = true;
      tried.set(best.print + v.url, 1);
      const m = meaning(best.label || best.aria, v.lang);
      if (goal === 'cancel' ? m.cancelPlan : goal === 'delete' ? m.del : m.wd) { inside = true; way ??= { url: v.url, print: best.print, label: best.label || best.aria }; }
      const label = best.label || best.aria;
      const c = await page.find({ text: [label] });
      if (c.many) { await answer({ kind: 'many', label, url: v.url }); if (!pressed) pressed = { before: v.text, label, url: v.url, own: true }; continue; }
      await press({ text: [label] }, {}, v);
    }
    end(pressed ? 'unsure' : 'stopped', 'too many pages without an end');
  }
  function rank(c, v, inside) {
    const label = c.label || c.aria;
    if (label.length > 90 || LEAVES_SESSION.test(norm(label))) return 0;
    const j = verdict(c, v.lang), m = meaning(label, v.lang);
    if (j.level === 'never' || m.bareDismiss) return 0;
    const offer = inside && statements(v.text, v.lang).offer.length > 0;
    const goalHit = goal === 'cancel' ? m.cancelPlan && !m.deleteAccount && !m.wd : goal === 'delete' ? m.deleteAccount || (inside && m.del) : m.wd;
    if (goalHit) return 80 + (m.confirm ? 10 : 0) + (inside && c.tag !== 'a' ? 5 : 0);
    if (goal === 'delete' && (m.cancelPlan || m.wd)) return 0;
    if (m.decline && offer) return 75;
    // "Send" on a form with an empty text box is a message to someone, not a way out.
    if (c.blank.length) return 0;
    if (inside && m.confirm && !m.del) return 60;
    if (inside && m.cont && !c.href) return 50;
    if (inside && m.cont && !m.acc && !m.obj) return 45;
    if (inside) return 0;
    if (m.del || m.wd || m.confirm || m.decline || !c.href) return goal !== 'delete' && m.obj && !m.del && m.cont ? 40 : 0;
    if (m.obj) return goal === 'delete' ? 10 : m.cont ? 40 : 35;
    if (m.acc) return 25;
    return m.cont && /\/(account|settings|profile|konto|compte|cuenta|ucet)/.test(c.href) ? 15 : 0;
  }

  try {
    if (flow) await byFile();
    else { const u = await page.url(); if (!hostOk(service, u ?? '')) await page.goto(service.home); await byMeaning(); }
  } catch (e) {
    if (e instanceof End) return e.result;
    return { state: pressed ? 'unsure' : 'stopped', reason: `${pressed ? `"${pressed.label}" was pressed, then` : 'nothing was pressed;'} the page could not be read: ${String(e.message ?? e).slice(0, 160)}` };
  }
}

const quote = (t) => `"${t?.text?.[0] ?? t?.css ?? ''}"`;
// The words around the button, so the person sees what the page itself says next to it.
function contextOf(text, label) {
  const lines = String(text).split('\n').map((s) => s.trim()).filter(Boolean), at = lines.findIndex((l) => norm(l) === norm(label));
  return (at < 0 ? [] : lines.slice(Math.max(0, at - 4), at)).filter((l) => l.length > 20 && l.length < 400).slice(-3);
}
