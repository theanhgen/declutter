// Dated records that show later tampering. Each site has its own chain: every record holds the fingerprint of the one
// before it, so changing, removing or inserting an old record breaks every later one. Once a day the newest record of
// every chain goes into a signed seal. Anyone who kept an earlier report or seal can tell if the past was rewritten.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const sha256 = (x) => crypto.createHash('sha256').update(x).digest('hex');
/** JSON with sorted keys, so the same content always has the same fingerprint. */
export const canonical = (v) => (v === null || typeof v !== 'object' ? JSON.stringify(v ?? null)
  : Array.isArray(v) ? `[${v.map(canonical).join(',')}]`
    : `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`);
export const GENESIS = '0'.repeat(64);
export const recordHash = ({ seq, day, at, prev, payload }) => sha256(`${seq}\n${day}\n${at}\n${prev}\n${sha256(typeof payload === 'string' ? payload : canonical(payload))}`);
export const sealBody = ({ day, prev, heads }) => canonical({ day, prev, heads });

/** Checks a list of records in order. -> { ok, count, problems: [{ seq, what }], head } */
export function verifyChain(records) {
  const problems = []; let prev = GENESIS; let at = '';
  records.forEach((r, i) => {
    if (r.seq !== i + 1) problems.push({ seq: r.seq, what: `record ${i + 1} is missing or out of order` });
    if (r.prev !== prev) problems.push({ seq: r.seq, what: 'does not follow from the record before it' });
    if (recordHash(r) !== r.hash) problems.push({ seq: r.seq, what: 'its content was changed after it was written' });
    if (r.at < at) problems.push({ seq: r.seq, what: 'is dated before the record it follows' });
    prev = r.hash; at = r.at;
  });
  return { ok: !problems.length, count: records.length, problems, head: records.at(-1)?.hash ?? GENESIS };
}

export function loadKey(dir) {
  const file = path.join(dir, 'signing-key.pem');
  if (!fs.existsSync(file)) {
    const { privateKey } = crypto.generateKeyPairSync('ed25519');
    fs.writeFileSync(file, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  }
  const key = crypto.createPrivateKey(fs.readFileSync(file));
  const publicKey = crypto.createPublicKey(key).export({ type: 'spki', format: 'pem' });
  return { sign: (text) => crypto.sign(null, Buffer.from(text), key).toString('base64'), publicKey };
}
export const verifySeal = (seal, publicKey) => crypto.verify(null, Buffer.from(sealBody(seal)), publicKey, Buffer.from(seal.sig, 'base64'));

/** Checks an exported proof file ({ records, seals, siteKey, publicKey }) with nothing but its own content. */
export function verifyExport(x) {
  const chain = verifyChain(x.records);
  const problems = [...chain.problems];
  const byHash = new Map(x.records.map((r) => [r.hash, r]));
  for (const s of x.seals ?? []) {
    if (!verifySeal(s, x.publicKey)) problems.push({ day: s.day, what: 'the daily seal has a wrong signature' });
    const h = s.heads[x.siteKey];
    if (h && !byHash.has(h)) problems.push({ day: s.day, what: 'the record sealed on this day is no longer in the chain' });
  }
  return { ok: !problems.length, records: chain.count, seals: x.seals?.length ?? 0, head: chain.head, problems };
}
