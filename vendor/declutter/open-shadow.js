// Page world, document_start, only on the consent pages listed in the manifest: Seznam's dialog on
// mapy/kupi/cmp.seznam.cz and DPG Media's myprivacy page. Every other attachShadow and addEventListener
// call is untouched.
// Seznam: the dialog lives in a closed shadow root; make that one root open so the rule can reach its buttons.
// DPG (2026-12-10, #105): the shadow root is open, but its host has a random id on every load and the root
// cancels every untrusted click (a capture-phase listener: `e.isTrusted || (e.stopImmediatePropagation(), …)`).
// Mark the host so the rule can find it (data-declutter-host="dpg"), and don't register that one listener,
// so the rule's clicks reach the buttons.
const dpg = /^myprivacy\.dpgmedia\.(nl|be)$/.test(location.hostname);
const attach = Element.prototype.attachShadow;
Element.prototype.attachShadow = function (init) {
  if (dpg) this.setAttribute('data-declutter-host', 'dpg');
  if (init?.mode === 'closed' && this.classList?.contains('szn-cmp-dialog-container')) {
    return attach.call(this, { ...init, mode: 'open' });
  }
  return attach.call(this, init);
};
if (dpg) {
  const add = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, fn, opts) {
    const capture = opts === true || !!opts?.capture;
    if (type === 'click' && capture && this instanceof ShadowRoot && /isTrusted/.test(String(fn))) return;
    return add.call(this, type, fn, opts);
  };
}
