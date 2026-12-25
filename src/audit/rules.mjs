// The rules for known consent tools: autoconsent's full rules (its compact ones have no "accept" steps) with
// declutter's own rules in front.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const root = path.resolve(import.meta.dirname, '../..');
const json = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const dir = path.join(root, 'vendor/declutter/rules-cz');
const own = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).flatMap((f) => { const d = json(path.join(dir, f)); return Array.isArray(d) ? d : [d]; });
const theirs = json(createRequire(import.meta.url).resolve('@duckduckgo/autoconsent/rules/rules.json')).autoconsent;
const names = new Set(own.map((r) => r.name));
const consent = json(path.join(root, 'vendor/declutter/consent.json'));
const all = [...own, ...theirs.filter((r) => !names.has(r.name) && !consent.disabledCmps.includes(r.name))];

export const wallHosts = consent.walls;
export const isWallRule = (name) => /^cz-wall-/.test(name);
export function rulesFor(url, mainFrame) {
  return all.filter((r) => {
    const c = r.runContext ?? {};
    if (c.urlPattern) { try { if (!new RegExp(c.urlPattern).test(url)) return false; } catch { return false; } }
    return mainFrame ? c.main !== false : c.frame === true;
  });
}
export const engineConfig = { enabled: true, autoAction: null, disabledCmps: consent.disabledCmps, enablePrehide: false, enableCosmeticRules: false, enableGeneratedRules: true,
  detectRetries: 30, isMainWorld: true, prehideTimeout: 2000, enableHeuristicDetection: false, enablePopupMutationObserver: false, visualTest: false, heuristicMode: 'off',
  logs: { lifecycle: false, rulesteps: false, detectionsteps: false, evals: false, errors: false, messages: false, waits: false } };
