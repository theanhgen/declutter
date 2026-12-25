import { hostOk, SCHEMA, validate } from './validate.js';
const api = globalThis.browser ?? globalThis.chrome;
let cache;
export async function services() {
  if (cache) return cache;
  const list = await (await fetch(api.runtime.getURL('services.json'))).json();
  return cache = list.filter((s) => { const e = validate(s, { local: __TEST__ }); if (e.length) console.warn(s.id, e); return !e.length; });
}
// A site without a file still gets a record: its own host and nothing claimed about it.
export function plain(url) {
  const u = new URL(url), host = u.hostname.replace(/^www\./, '');
  return { schema: SCHEMA, id: host.replace(/[^a-z0-9]+/g, '-'), version: 1, name: host, hosts: [host], home: `${u.origin}/`, verified: false, sources: [], flows: {} };
}
export async function forUrl(url) {
  if (!/^https?:/.test(url ?? '')) return null;
  return (await services()).find((s) => hostOk(s, url)) ?? plain(url);
}
export const byId = async (id, x) => (await services()).find((s) => s.id === id) ?? (x ? { ...plain(x.service.home), ...x.service } : null);
