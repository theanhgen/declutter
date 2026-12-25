// Public how-to-leave pages, one per service, goal and language, made from the same files the extension runs.
// It refuses everything that was not seen to work on the live site in the last 90 days. There is no switch to force it.
// node scripts/guides.mjs [--data=dir] [--out=dir]
import fs from 'node:fs';
import path from 'node:path';
import { readServices } from '../build.mjs';
import { FRESH_DAYS, GOALS, isVerified } from '../extension/lib/validate.js';

const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const out = opt('out', 'site/guides'), T = {
  en: { cancel: 'How to cancel {s}', withdraw: 'How to withdraw from a contract with {s}', delete: 'How to delete your {s} account', goto: 'Open {x}', signin: 'Sign in.', press: 'Press "{x}".', final: 'Press "{x}". This is the step that counts.', fill: 'Fill in "{x}".', choose: 'Choose "{x}".', confirm: 'The site says: "{x}". Keep a copy of that page.', offer: 'If there is an offer to stay, press "{x}".', seen: 'Seen to work on {d}, with the site in {l}.', legal: 'General information, not legal advice.' },
  de: { cancel: '{s} kündigen: so geht es', withdraw: 'Vertrag mit {s} widerrufen: so geht es', delete: '{s}-Konto löschen: so geht es', goto: 'Öffnen: {x}', signin: 'Anmelden.', press: 'Auf „{x}“ klicken.', final: 'Auf „{x}“ klicken. Dieser Schritt zählt.', fill: '„{x}“ ausfüllen.', choose: '„{x}“ auswählen.', confirm: 'Die Seite meldet: „{x}“. Die Seite als Beleg speichern.', offer: 'Falls ein Angebot zum Bleiben kommt: auf „{x}“ klicken.', seen: 'Zuletzt erfolgreich geprüft am {d}, Sprache der Website: {l}.', legal: 'Allgemeine Informationen, keine Rechtsberatung.' },
  fr: { cancel: 'Comment résilier {s}', withdraw: 'Comment se rétracter d\'un contrat avec {s}', delete: 'Comment supprimer son compte {s}', goto: 'Ouvrir {x}', signin: 'Se connecter.', press: 'Cliquer sur « {x} ».', final: 'Cliquer sur « {x} ». C\'est l\'étape qui compte.', fill: 'Remplir « {x} ».', choose: 'Choisir « {x} ».', confirm: 'Le site affiche : « {x} ». Garder une copie de cette page.', offer: 'Si une offre pour rester s\'affiche, cliquer sur « {x} ».', seen: 'Vérifié avec succès le {d}, langue du site : {l}.', legal: 'Informations générales, pas un conseil juridique.' },
  es: { cancel: 'Cómo darse de baja de {s}', withdraw: 'Cómo desistir de un contrato con {s}', delete: 'Cómo eliminar la cuenta de {s}', goto: 'Abrir {x}', signin: 'Iniciar sesión.', press: 'Pulsar «{x}».', final: 'Pulsar «{x}». Este es el paso que cuenta.', fill: 'Rellenar «{x}».', choose: 'Elegir «{x}».', confirm: 'La página dice: «{x}». Guardar una copia de esa página.', offer: 'Si aparece una oferta para quedarse, pulsar «{x}».', seen: 'Comprobado con éxito el {d}, idioma de la web: {l}.', legal: 'Información general, no asesoramiento jurídico.' },
  it: { cancel: 'Come disdire {s}', withdraw: 'Come recedere da un contratto con {s}', delete: 'Come eliminare l\'account {s}', goto: 'Aprire {x}', signin: 'Accedere.', press: 'Premere "{x}".', final: 'Premere "{x}". Questo è il passo che conta.', fill: 'Compilare "{x}".', choose: 'Scegliere "{x}".', confirm: 'Il sito dice: "{x}". Conservare una copia della pagina.', offer: 'Se compare un\'offerta per restare, premere "{x}".', seen: 'Verificato con successo il {d}, lingua del sito: {l}.', legal: 'Informazioni generali, non consulenza legale.' },
  cs: { cancel: 'Jak zrušit {s}', withdraw: 'Jak odstoupit od smlouvy se službou {s}', delete: 'Jak smazat účet {s}', goto: 'Otevřete {x}', signin: 'Přihlaste se.', press: 'Klikněte na „{x}“.', final: 'Klikněte na „{x}“. Tento krok rozhoduje.', fill: 'Vyplňte „{x}“.', choose: 'Vyberte „{x}“.', confirm: 'Stránka hlásí: „{x}“. Uložte si její kopii.', offer: 'Pokud se objeví nabídka, abyste zůstali, klikněte na „{x}“.', seen: 'Naposledy úspěšně ověřeno {d}, jazyk webu: {l}.', legal: 'Obecné informace, ne právní rada.' },
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const put = (t, o) => esc(t.replace(/\{(\w)\}/g, (_, k) => o[k]));
let made = 0; const refused = [];
for (const s of readServices(opt('data', undefined))) for (const g of GOALS) {
  if (!isVerified(s, g)) { if (g === 'cancel' || s.flows?.[g]) refused.push(`${s.id} ${g}: ${!s.verified ? 'not verified on the live site' : s.verified.goals.includes(g) ? `last check ${s.verified.date} is older than ${FRESH_DAYS} days` : 'this way out was not checked'}`); continue; }
  for (const [lang, t] of Object.entries(T)) {
    const steps = s.flows[g].steps.map((x) => {
      const l = x.target?.text?.[0] ?? x.text?.[0];
      const k = { goto: 'goto', signin: 'signin', click: x.final ? 'final' : 'press', decline: 'offer', fill: 'fill', choose: 'choose', confirm: 'confirm' }[x.do];
      return k ? put(t[k], { x: x.url ?? l }) : x.do === 'user' && lang === 'en' ? esc(x.say) : null;
    }).filter(Boolean);
    const title = put(t[g], { s: s.name }), f = path.join(out, lang, `${s.id}-${g}.html`);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, `<!doctype html>\n<html lang="${lang}">\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${title}</title>\n<style>body{font:14px/1.6 "Martian Mono",ui-monospace,monospace;max-width:640px;margin:48px auto;padding:0 16px}</style>\n<h1>${title}</h1>\n<p>${put(t.seen, { d: s.verified.date, l: s.verified.locale })}</p>\n<ol>\n${steps.map((x) => `<li>${x}</li>`).join('\n')}\n</ol>\n<p>${esc(t.legal)}</p>\n${s.sources.map((x) => `<p><a href="${esc(x.url)}">${esc(new URL(x.url).hostname)}</a> (${esc(x.accessed)})</p>`).join('\n')}\n</html>\n`);
    made++;
  }
}
console.log(`${made} guides made, ${refused.length} refused`); for (const r of refused) console.log(`  refused ${r}`);
