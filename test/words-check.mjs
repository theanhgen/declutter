// Lists words of the "never press" kinds that would not be refused. Used while editing data/words.json.
import fs from 'node:fs';
import { verdict } from '../extension/lib/words.js';
const w = JSON.parse(fs.readFileSync('data/words.json', 'utf8'));
for (const [l, o] of Object.entries(w)) for (const k of ['keep', 'accept', 'pause', 'pay', 'resume']) for (const x of o[k].split('|')) {
  const v = verdict({ label: x.replace('*', ''), tag: 'button', method: 'post', action: 'https://x.eu/a', checked: [] }, l);
  if (v.level !== 'never') console.log(l, k, x, v.level);
}
