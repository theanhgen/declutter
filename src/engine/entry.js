// Bundled by scripts/build-engine.mjs into vendor/engine.js and injected into every frame of the audited page.
// autoconsent (MPL-2.0) is used unmodified; declutter's page snippets (MIT) are registered beside its own.
import AutoConsent, { evalSnippets } from '@duckduckgo/autoconsent';
import { declutterSnippets } from '../../vendor/declutter/snippets.js';

if (!window.__rpReceive) {
  Object.assign(evalSnippets, declutterSnippets);
  const send = (m) => Promise.resolve(window.__rpSend?.(JSON.parse(JSON.stringify(m)))).catch(() => {});
  const engine = new AutoConsent(send, null, { autoconsent: [] });
  Object.defineProperty(window, '__rpReceive', { value: (m) => Promise.resolve(engine.receiveMessageCallback(m)), enumerable: false });
}
