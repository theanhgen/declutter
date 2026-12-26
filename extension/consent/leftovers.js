// After a rule hid a notice: a pop-up's grey layer and the locked scrolling stay behind when only its box is hidden, and the
// page cannot be used. Takes both away, and only what is plainly a leftover: an empty layer on top of the whole page.
const LAYER = /backdrop|overlay|modal|mask|dimm|curtain|shade|blocker/i;
const LOCK = /modal|no-?scroll|scroll-?(?:lock|block)|overflow|lock|fixed|popup|cookie|consent|gdpr/i;
const POINTS = [[0.5, 0.5], [0.04, 0.05], [0.96, 0.05], [0.04, 0.95], [0.96, 0.95]];

function layer() {
  const on = new Set(POINTS.map(([x, y]) => document.elementFromPoint(innerWidth * x, innerHeight * y)));
  const [el] = on;
  if (on.size !== 1 || !el || el === document.body || el === document.documentElement || el.shadowRoot) return null;
  const c = getComputedStyle(el), r = el.getBoundingClientRect();
  if (!/^(fixed|absolute)$/.test(c.position) || r.width < innerWidth * 0.95 || r.height < innerHeight * 0.95) return null;
  if (el.textContent.trim() || el.matches('img,video,canvas,iframe,a,button,input') || el.querySelector('img,video,canvas,iframe,object,svg,a,button,input') || c.backgroundImage !== 'none') return null;
  const alpha = Number(c.backgroundColor.match(/[\d.]+\)$/)?.[0].slice(0, -1));
  const grey = /^rgba/.test(c.backgroundColor) && alpha > 0 && alpha < 1 || Number(c.opacity) < 1 && c.backgroundColor !== 'rgba(0, 0, 0, 0)';
  return grey || LAYER.test(`${el.id} ${el.getAttribute('class') ?? ''}`) ? el : null;
}
// Something else is open in the middle of the page: the lock may be its own.
function busy() {
  for (let el = document.elementFromPoint(innerWidth / 2, innerHeight / 2); el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    const c = getComputedStyle(el);
    if ((c.position === 'fixed' || el.matches('dialog,[role=dialog],[aria-modal=true]')) && el.getBoundingClientRect().height > innerHeight * 0.2) return true;
  }
  return false;
}
function unlock(hadLayer) {
  if (!document.body || busy() || Math.max(document.documentElement.scrollHeight, document.body.scrollHeight) <= innerHeight + 40) return;
  for (const el of [document.documentElement, document.body]) {
    const c = getComputedStyle(el), byPopup = hadLayer || el.style.overflow === 'hidden' || el.style.overflowY === 'hidden' || LOCK.test(el.getAttribute('class') ?? '');
    if (!byPopup) continue;
    if (/^(hidden|clip)$/.test(c.overflowY)) el.style.setProperty('overflow-y', 'auto', 'important');
    if (c.position === 'fixed') el.style.setProperty('position', 'static', 'important');
  }
}
export async function clearLeftovers() {
  let last = null, had = false;
  for (const ms of [60, 400, 900, 1500]) { // a layer that is still there at the second look: pop-ups fade
    await new Promise((r) => setTimeout(r, ms));
    const el = layer();
    if (el && el === last) { el.style.setProperty('display', 'none', 'important'); had = true; last = null; } else last = el;
    if (!last) unlock(had);
  }
}
