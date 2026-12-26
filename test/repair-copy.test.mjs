import { execFileSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { copyRepo } from '../repair/copy.mjs';

// The repair line builds in a copy that holds only PARTS: whatever build.mjs starts to read must be in there too.
test('the repair line’s copy of the repo builds', () => {
  const { dir, drop } = copyRepo(path.resolve(import.meta.dirname, '..'));
  // a failing build throws
  try { execFileSync(process.execPath, ['build.mjs', 'chrome'], { cwd: dir, stdio: 'pipe' }); } finally { drop(); }
});
