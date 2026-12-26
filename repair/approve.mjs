// The approval page: what the line found, with pictures, and one tap to approve or turn down. Listens on this computer
// only. Approving makes one commit on the local branch repair/approved (in a worktree of its own, so the checkout you
// work in is not touched). It never pushes, merges or publishes: that stays with a person.
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { decisionsOf, readJson, writeJson } from './line.mjs';
import { CSS, esc, NAMES, reportBody } from './report.mjs';
import { checkRule, filesOf, read, rulesOf, writeFiles } from './rule.mjs';

export const BRANCH = 'repair/approved';
export function approve({ repo, result }) {
  if (!['proven', 'sends', 'nothing'].includes(result.outcome) || !result.change) throw new Error('there is no change to approve');
  const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const has = (...a) => { try { git(repo, ...a); return true; } catch { return false; } };
  // Earlier approvals that are not merged yet stay on the branch; once merged, it starts from the present again.
  const fresh = !has('rev-parse', '--verify', '-q', BRANCH) || has('merge-base', '--is-ancestor', BRANCH, 'HEAD');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repair-approve-'));
  git(repo, 'worktree', 'add', '-q', '--detach', dir, fresh ? 'HEAD' : BRANCH);
  try {
    const { change } = result;
    if (change.rule) {
      const mine = `data/rules-cz/${change.rule.file}`;
      const others = rulesOf(dir).filter((r) => `data/rules-cz/${r.file}` !== mine).map((r) => r.rule.name);
      const bad = checkRule(change.rule.json, { data: read(dir, 'data/consent.json'), others, closing: false });
      if (bad.length) throw new Error(`the rule breaks the repo's limits: ${bad.join('; ')}`);
    }
    writeFiles(dir, filesOf(dir, change));
    git(dir, 'add', '-A', 'data', 'canary');
    if (!git(dir, 'status', '--porcelain')) throw new Error('nothing would change');
    git(dir, 'commit', '-q', '-m', change.rule ? `Rule for ${result.host} (user report)${result.outcome === 'sends' ? ': refused; the site still sends data' : ', proven by the repair line'}\n\n${result.why}. ${result.choice.why}.\nNot checked: Safari, iPhone.` : `Close the report of ${result.host}: nothing to refuse\n\n${change.skip.reason}`);
    const commit = git(dir, 'rev-parse', 'HEAD');
    git(repo, 'update-ref', `refs/heads/${BRANCH}`, commit);
    return { branch: BRANCH, commit };
  } finally { git(repo, 'worktree', 'remove', '--force', dir); }
}

export function serve({ state, repo, port = 0 }) {
  const token = crypto.randomBytes(18).toString('hex');
  const page = (title, body) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title><style>${CSS}a{color:inherit}</style><body>${body}</body></html>`;
  const server = http.createServer(async (req, res) => {
    const send = (code, text, type = 'text/html; charset=utf-8', more = {}) => { res.writeHead(code, { 'content-type': type, 'x-frame-options': 'DENY', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; script-src-attr 'unsafe-inline'; form-action 'self'", ...more }); res.end(text); };
    // Another website cannot reach in through a name that points here.
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host ?? '')) return send(403, 'no');
    const { jobs } = readJson(path.join(state, 'queue.json'), { jobs: [] });
    const decisions = decisionsOf(state);
    const [, id = '', file] = new URL(req.url, 'http://x').pathname.split('/');
    const job = jobs.find((j) => j.id === id);
    if (req.method === 'POST') {
      let b = '';
      for await (const d of req) if ((b += d).length > 2000) return send(413, 'too much');
      const form = new URLSearchParams(b);
      if (form.get('token') !== token) return send(403, 'open the page again');
      if (!job || job.status !== 'ended' || decisions[id]) return send(409, 'already answered, or not there');
      const what = form.get('what');
      let more = {};
      if (what === 'approved') {
        try { more = approve({ repo, result: readJson(path.join(job.folder, 'result.json')) ?? {} }); } catch (e) { return send(409, page('Not approved', `<h1>Not approved</h1><p>${esc(String(e.message).split('\n')[0])}</p><p><a href="/">Back</a></p>`)); }
      } else if (what !== 'turned down') return send(400, 'approve or turn down');
      writeJson(path.join(state, 'decisions', `${id}.json`), { what, at: new Date().toISOString(), host: job.host, ...more });
      return send(303, '', 'text/plain', { location: '/' });
    }
    if (!id) {
      const row = (j) => `<li><a href="/${j.id}">${esc(j.host)}</a> <span class="tag ${esc(j.outcome ?? '')}">${esc(NAMES[j.outcome] ?? j.status)}</span> ${j.reports.length > 1 ? `${j.reports.length} reports` : ''} ${decisions[j.id] ? `<b>${esc(decisions[j.id].what)}</b>` : ''}</li>`;
      const waiting = jobs.filter((j) => j.status === 'ended' && !decisions[j.id]), running = jobs.filter((j) => j.status !== 'ended'), answered = jobs.filter((j) => decisions[j.id]);
      return send(200, page('Repair line', `<h1>Waiting for you: ${waiting.length}</h1><ul>${waiting.map(row).join('') || '<li>nothing</li>'}</ul>${running.length ? `<h2>In work</h2><ul>${running.map(row).join('')}</ul>` : ''}${answered.length ? `<h2>Answered</h2><ul>${answered.reverse().map(row).join('')}</ul>` : ''}`));
    }
    if (!job) return send(404, 'not there');
    if (file) {
      if (!/^[a-z-]+\.png$/.test(file) || !job.folder || !fs.existsSync(path.join(job.folder, file))) return send(404, 'not there');
      return send(200, fs.readFileSync(path.join(job.folder, file)), 'image/png');
    }
    const result = job.folder && readJson(path.join(job.folder, 'result.json'));
    const b = (what, label, cls) => `<button class="${cls}" name="what" value="${what}">${label}</button>`;
    const buttons = decisions[id] ? `<p><b>${esc(decisions[id].what)}</b> ${decisions[id].branch ? `on the branch ${esc(decisions[id].branch)}, not merged` : ''}</p>` : job.status !== 'ended' ? '<p>Still in work.</p>'
      : `<form method="post"><input type="hidden" name="token" value="${token}">${result?.change ? b('approved', ['proven', 'sends'].includes(result.outcome) ? 'Approve' : 'Approve closing it', 'yes') : ''}${b('turned down', result?.change ? 'Turn down' : 'Mark as seen', 'no-b')}</form>`;
    return send(200, page(job.host, `<p><a href="/">All reports</a></p>${buttons}${result ? reportBody(result, `/${id}/`) : `<h1>${esc(job.host)}</h1><p>${esc(job.reason ?? '')}</p>`}`));
  });
  return new Promise((r) => { server.listen(port, '127.0.0.1', () => r({ url: `http://127.0.0.1:${server.address().port}/`, token, close: () => { server.closeAllConnections(); server.close(); } })); });
}
