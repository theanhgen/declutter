import * as esbuild from 'esbuild';
import path from 'node:path';
import test from 'node:test';
import { copyRepo } from '../repair/copy.mjs';
import { build } from '../repair/prove.mjs';

// The repair line builds in a copy of a copy that holds only PARTS: whatever build.mjs starts to read must be in there.
test('the repair line can build the extension', async () => {
  const { dir, drop } = copyRepo(path.resolve(import.meta.dirname, '..'));
  try { (await build(dir)).drop(); } finally { drop(); } // a failing build throws
});
test('the repair line’s reader still fits the banner reader it is built from', async () => {
  await esbuild.build({ entryPoints: [path.resolve(import.meta.dirname, '../repair/reader.js')], bundle: true, write: false, format: 'iife', logLevel: 'silent' });
});
