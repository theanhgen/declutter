// A copy of the repo to work on: only what the repair line needs, no git history, no docs, no built rule list.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const PARTS = ['extension', 'data', 'build.mjs', 'package.json', 'LICENSE', 'store/i18n', 'canary/sites.json', 'canary/reports-skip.json'];
export function copyRepo(root, name = 'repair-repo-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), name));
  for (const p of PARTS) { fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); fs.cpSync(path.join(root, p), path.join(dir, p), { recursive: true }); }
  fs.symlinkSync(fs.realpathSync(path.join(root, 'node_modules')), path.join(dir, 'node_modules'));
  return { dir, drop: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
export const grep = (dir, text) => { try { return execFileSync('grep', ['-rlF', '--exclude-dir=node_modules', '--', text, dir], { encoding: 'utf8' }).trim().split('\n').map((f) => path.relative(dir, f)); } catch { return []; } };
