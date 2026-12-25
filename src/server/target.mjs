// Which addresses may be checked: public websites only, never the network this service runs in.
import dns from 'node:dns/promises';
import net from 'node:net';

const blocked = new net.BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4]]) blocked.addSubnet(a, n, 'ipv4');
for (const [a, n] of [['::', 127], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['64:ff9b::', 96]]) blocked.addSubnet(a, n, 'ipv6');
export const isPrivate = (ip) => { const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)?.[1]; const a = v4 ?? ip; return blocked.check(a, net.isIPv6(a) ? 'ipv6' : 'ipv4'); };

/** -> clean address, or throws an Error with a message for the person who typed it. */
export function cleanUrl(input) {
  const text = String(input ?? '').trim();
  let u; try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/]+:\d+/.test(text) ? text : `https://${text}`); } catch { throw new Error(`"${text.slice(0, 80)}" is not a web address.`); }
  if (!/^https?:$/.test(u.protocol)) throw new Error('Only http and https addresses can be checked.');
  if (u.username || u.password) throw new Error('Leave out the user name and password.');
  if (u.port) throw new Error('Leave out the port number.');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host) || !host.includes('.') || /\.(local|localhost|internal|lan|home|corp|arpa)$/i.test(host)) throw new Error('Only public website names can be checked.');
  u.hash = '';
  return u.href;
}
export async function checkPublic(url, { viaProxy = false } = {}) {
  if (viaProxy) return; // the proxy looks up names and guards its own network
  const { hostname } = new URL(url);
  const found = await dns.lookup(hostname, { all: true }).catch(() => []);
  if (!found.length) throw new Error(`No website was found at ${hostname}.`);
  if (found.some((a) => isPrivate(a.address))) throw new Error('This name points into a private network and cannot be checked.');
}
