// Small conveniences; every page also works without this file, except choosing a logo.
const watch = document.body.dataset.watch;
if (watch) {
  let first = null;
  setInterval(async () => {
    try {
      const { state } = await (await fetch(watch)).json();
      if (first !== null && state !== first && !document.activeElement?.matches('input, textarea, select')) location.reload();
      first ??= state;
    } catch { /* try again next time */ }
  }, 3000);
}
document.querySelector('[data-print]')?.addEventListener('click', () => { document.querySelectorAll('details.other').forEach((d) => { d.open = true; }); print(); });
document.querySelector('[data-copy]')?.addEventListener('focus', (e) => e.target.select());
document.querySelector('[data-logo]')?.addEventListener('change', (e) => {
  const f = e.target.files[0]; if (!f) return;
  const r = new FileReader(); r.onload = () => { e.target.form.elements.logo.value = r.result; }; r.readAsDataURL(f);
});
