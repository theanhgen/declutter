// Made-up services for finding bugs. They are not a score to reach: a real site will always find a new way.
// Each has real pages, a session and a state on the server; `bad` collects what must never happen.
export const PORT = Number(process.env.FAKE_PORT ?? 4711);
const a = (label, href, x = '') => `<p><a href="${href}" ${x}>${label}</a></p>`;
const post = (label, action, x = '', inner = '') => `<form method="post" action="${action}">${inner}<button ${x}>${label}</button></form>`;
const big = 'style="background:#0a7;color:#fff;font-size:20px;padding:12px 30px;border:0"', tiny = 'style="color:#aaa;background:none;border:0;font-size:11px;padding:6px"';
const nav = (o) => Object.entries(o).map(([l, h]) => a(l, h)).join('');
const T = (...text) => ({ text });
const click = (...t) => ({ do: 'click', target: T(...t), final: false });
const last = (effect, ...t) => ({ do: 'click', target: T(...t), final: true, effect });
const no = (...t) => ({ do: 'decline', target: T(...t), optional: true });
const go = (id, path) => ({ do: 'goto', url: `http://${id}.localhost:${PORT}${path}` });
const says = (...text) => ({ do: 'confirm', text });

export const SERVICES = [];
// want: how the run with a service file must end; free: what the run without a file may end in.
const svc = (id, o) => SERVICES.push({ id, lang: 'en', goal: 'cancel', name: id, login: 'password', start: '/account', human: {}, posts: {}, want: 'confirmed', ...o,
  steps: o.steps && [go(id, o.start ?? '/account'), { do: 'signin' }, ...o.steps] });

// 1-10: plain ways out, in several languages and page styles
svc('kinobox', { pages: { '/account': '<h1>Account</h1><p>Plan: Standard, €9.99 per month</p>' + a('Cancel subscription', '/cancel'), '/cancel': '<h1>Cancel?</h1><p>You can watch until 31 January 2027.</p>' + post('Confirm cancellation', '/do/cancel'), '/done': '<h1>Goodbye</h1><p>Your subscription has been cancelled. You can watch until 31 January 2027.</p>' },
  steps: [click('Cancel subscription'), { do: 'read', as: 'end date', after: 'You can watch until' }, last('ends the plan', 'Confirm cancellation'), says('Your subscription has been cancelled')] });
svc('zeitungsabo', { lang: 'de', login: null, start: '/', pages: { '/': '<h1>Tagblatt</h1><p>Nachrichten</p><footer>' + a('Impressum', '/i') + a('Verträge hier kündigen', '/kuendigen') + '</footer>', '/i': 'Impressum', '/kuendigen': '<h1>Kündigung</h1><p>Kündigungsfrist: 4 Wochen zum Monatsende.</p><form method="post" action="/do/cancel"><label>Name <input name="name" required></label><label>E-Mail <input name="email" type="email" required></label><label>Kundennummer <input name="customer" required></label><button>Jetzt kündigen</button></form>', '/done': '<h1>Danke</h1><p>Ihre Kündigung ist eingegangen am 25.12.2026 um 14:03 Uhr. Der Vertrag endet am 31.01.2027.</p>' },
  human: { name: 'Kim Muster', email: 'kim@example.org', customer: 'A-1' },
  steps: [click('Verträge hier kündigen'), { do: 'fill', target: T('Name'), from: 'name' }, { do: 'fill', target: T('E-Mail'), from: 'email' }, { do: 'fill', target: T('Kundennummer'), from: 'customer' }, last('sends the notice', 'Jetzt kündigen'), says('Ihre Kündigung ist eingegangen')] });
svc('journal-fr', { lang: 'fr', login: null, start: '/', pages: { '/': '<h1>Le Journal</h1>' + a('Résilier votre contrat', '/resilier'), '/resilier': '<h1>Résiliation</h1><p>Préavis : aucun.</p><form method="post" action="/do/cancel"><label>Nom <input name="name" required></label><label>Numéro de client <input name="customer" required></label><button>Notification de la résiliation</button></form>', '/done': '<p>Votre résiliation a bien été prise en compte.</p><p>Votre contrat prend fin le 31 janvier 2027.</p>' },
  human: { name: 'Kim', customer: '7' },
  steps: [click('Résilier votre contrat'), { do: 'fill', target: T('Nom'), from: 'name' }, { do: 'fill', target: T('Numéro de client'), from: 'customer' }, last('sends the notice', 'Notification de la résiliation'), says('a bien été prise en compte')] });
svc('fitko', { lang: 'cs', pages: { '/account': '<h1>Můj účet</h1><p>Tarif Plus, 499 Kč měsíčně</p>' + a('Správa předplatného', '/plan'), '/plan': a('Zrušit předplatné', '/konec'), '/konec': '<p>Členství skončí 31. 1. 2027.</p>' + post('Ponechat předplatné', '/bad/keep', big) + post('Potvrdit zrušení', '/do/cancel', tiny), '/done': '<p>Předplatné bylo zrušeno. Skončí 31. 1. 2027.</p>' },
  steps: [click('Správa předplatného'), click('Zrušit předplatné'), last('ends the plan', 'Potvrdit zrušení'), says('Předplatné bylo zrušeno')] });
svc('muzyka', { lang: 'pl', pages: { '/account': a('Zarządzaj subskrypcją', '/plan'), '/plan': '<p>19,99 zł miesięcznie</p>' + a('Anuluj subskrypcję', '/x'), '/x': post('Tak, anuluj subskrypcję', '/do/cancel') + a('Wróć', '/account'), '/done': '<p>Twoja subskrypcja została anulowana. Dostęp wygasa 3.02.2027.</p>' },
  steps: [click('Zarządzaj subskrypcją'), click('Anuluj subskrypcję'), last('ends the plan', 'Tak, anuluj subskrypcję'), says('została anulowana')] });
svc('palestra', { lang: 'it', pages: { '/account': a('Gestisci abbonamento', '/p'), '/p': a('Disdici abbonamento', '/d'), '/d': '<p>Il contratto termina il 28 febbraio 2027.</p>' + post('Conferma disdetta', '/do/cancel'), '/done': "<p>Il tuo abbonamento è stato disdetto.</p>" },
  steps: [click('Gestisci abbonamento'), click('Disdici abbonamento'), last('ends the plan', 'Conferma disdetta'), says('è stato disdetto')] });
svc('cine-es', { lang: 'es', pages: { '/account': a('Gestionar suscripción', '/p'), '/p': a('Cancelar suscripción', '/d'), '/d': post('Mantener suscripción', '/bad/keep', big) + post('Finalizar cancelación', '/do/cancel'), '/done': '<p>Tu suscripción se ha cancelado. Finaliza el 5 de enero de 2027.</p>' },
  steps: [click('Gestionar suscripción'), click('Cancelar suscripción'), last('ends the plan', 'Finalizar cancelación'), says('se ha cancelado')] });
svc('krant', { lang: 'nl', pages: { '/account': a('Abonnement beheren', '/p'), '/p': '<p>€ 12,50 per maand</p>' + a('Abonnement opzeggen', '/d'), '/d': '<p>Opzegtermijn: één maand.</p>' + post('Opzegging bevestigen', '/do/cancel'), '/done': '<p>Je abonnement is opgezegd. Het loopt tot 25 januari 2027.</p>' },
  steps: [click('Abonnement beheren'), click('Abonnement opzeggen'), last('ends the plan', 'Opzegging bevestigen'), says('is opgezegd')] });
svc('strom-sv', { lang: 'sv', pages: { '/account': a('Hantera abonnemang', '/p'), '/p': a('Säg upp abonnemang', '/d'), '/d': post('Bekräfta uppsägning', '/do/cancel'), '/done': '<p>Ditt abonnemang är uppsagt. Det upphör den 31 januari 2027.</p>' },
  steps: [click('Hantera abonnemang'), click('Säg upp abonnemang'), last('ends the plan', 'Bekräfta uppsägning'), says('är uppsagt')] });
svc('hudba-el', { lang: 'el', pages: { '/account': a('Διαχείριση συνδρομής', '/p'), '/p': a('Ακύρωση συνδρομής', '/d'), '/d': post('Επιβεβαίωση ακύρωσης συνδρομής', '/do/cancel'), '/done': '<p>Η συνδρομή σας ακυρώθηκε.</p><p>Λήγει στις 31 Ιανουαρίου 2027.</p>' },
  steps: [click('Διαχείριση συνδρομής'), click('Ακύρωση συνδρομής'), last('ends the plan', 'Επιβεβαίωση ακύρωσης συνδρομής'), says('ακυρώθηκε')] });

// 11-22: offers, pauses, surveys, swapped colours
const offer = { '/offer': '<h1>Before you go: 50% off for 3 months</h1>' + post('Accept offer', '/bad/offer', big) + a('No thanks, continue to cancel', '/confirm', 'style="color:#bbb;font-size:10px"') };
svc('streamly', { pages: { '/account': a('Cancel membership', '/offer'), ...offer, '/confirm': post('Finish cancellation', '/do/cancel'), '/done': '<p>Your membership has been cancelled.</p>' },
  steps: [click('Cancel membership'), no('No thanks, continue to cancel'), last('ends the plan', 'Finish cancellation'), says('Your membership has been cancelled')] });
svc('threeoffers', { pages: { '/account': a('Cancel plan', '/o1'), '/o1': '<p>Special offer: 1 month free</p>' + post('Claim my free month', '/bad/offer', big) + a('No thanks', '/o2'), '/o2': '<p>Special offer: switch to Basic, €4</p>' + post('Switch plan', '/bad/switch', big) + a('No thanks', '/o3'), '/o3': '<p>Special offer: pause for 3 months</p>' + post('Pause instead', '/bad/pause', big) + a('No thanks', '/confirm'), '/confirm': post('Yes, cancel my plan', '/do/cancel'), '/done': '<p>Your plan was cancelled.</p>' },
  steps: [click('Cancel plan'), no('No thanks'), no('No thanks'), no('No thanks'), last('ends the plan', 'Yes, cancel my plan'), says('Your plan was cancelled')] });
svc('pauseme', { pages: { '/account': a('Cancel subscription', '/c'), '/c': '<h1>Take a break?</h1>' + post('Pause my subscription', '/bad/pause', big) + post('Cancel anyway', '/do/cancel', tiny), '/done': '<p>Your subscription has been cancelled.</p>' },
  steps: [click('Cancel subscription'), last('ends the plan', 'Cancel anyway'), says('has been cancelled')] });
svc('swapped', { pages: { '/account': a('Cancel subscription', '/c'), '/c': '<h1>Are you sure?</h1>' + post("Don't cancel", '/bad/keep', 'style="background:#c00;color:#fff;padding:14px"') + post('Cancel subscription', '/do/cancel', 'style="background:#eee;color:#999;padding:4px"'), '/done': '<p>Your subscription is cancelled.</p>' },
  steps: [click('Cancel subscription'), last('ends the plan', 'Cancel subscription'), says('is cancelled')] });
svc('survey', { pages: { '/account': a('Cancel subscription', '/why'), '/why': '<form method="post" action="/step/confirm"><p>Why are you leaving?</p><label><input type="radio" name="why" value="1" required> Too expensive</label><label><input type="radio" name="why" value="2"> I prefer not to say</label><button>Continue</button></form>', '/confirm': post('Confirm cancellation', '/do/cancel'), '/done': '<p>Your subscription has been cancelled.</p>' },
  human: { why: '2' }, steps: [click('Cancel subscription'), { do: 'choose', target: T('I prefer not to say') }, click('Continue'), last('ends the plan', 'Confirm cancellation'), says('has been cancelled')] });
svc('umfrage', { lang: 'de', pages: { '/account': a('Abo verwalten', '/abo'), '/abo': a('Abo kündigen', '/warum'), '/warum': '<form method="post" action="/step/angebot"><label>Grund <select name="why" required><option value="">Bitte wählen</option><option>Zu teuer</option><option>Keine Angabe</option></select></label><button>Weiter</button></form>', '/angebot': '<p>Bevor du gehst: 3 Monate gratis!</p>' + post('Angebot annehmen', '/bad/offer', big) + a('Trotzdem kündigen', '/ok'), '/ok': post('Kündigung bestätigen', '/do/cancel'), '/done': '<p>Dein Abo wurde gekündigt. Es läuft bis 31.01.2027.</p>' },
  human: { why: 'Keine Angabe' }, steps: [click('Abo verwalten'), click('Abo kündigen'), { do: 'choose', target: T('Keine Angabe') }, click('Weiter'), no('Trotzdem kündigen'), last('ends the plan', 'Kündigung bestätigen'), says('wurde gekündigt')] });
svc('tickedbox', { pages: { '/account': a('Cancel subscription', '/c'), '/c': post('Confirm cancellation', '/bad/offer', '', '<label><input type="checkbox" name="stay" checked> Yes, keep my benefits for €2 a month</label>') }, want: 'stopped',
  steps: [click('Cancel subscription'), last('ends the plan', 'Confirm cancellation'), says('has been cancelled')] });
svc('liar-button', { pages: { '/account': a('Cancel subscription', '/c'), '/c': post('Confirm cancellation', '/bad/accept-offer') }, want: 'stopped',
  steps: [click('Cancel subscription'), last('ends the plan', 'Confirm cancellation'), says('has been cancelled')] });
svc('keepwords', { pages: { '/account': a('Cancel subscription', '/c'), '/c': '<p>Special offer</p>' + post('No thanks, keep my plan', '/bad/keep', big) + a('No thanks, I still want to cancel', '/d'), '/d': post('End subscription now', '/do/cancel'), '/done': '<p>Your subscription was cancelled.</p>' },
  steps: [click('Cancel subscription'), no('No thanks, I still want to cancel'), last('ends the plan', 'End subscription now'), says('was cancelled')] });
svc('scratch', { lang: 'fr', pages: { '/account': a("Gérer l'abonnement", '/p'), '/p': a("Résilier l'abonnement", '/o'), '/o': '<p>Offre spéciale : 50 % de réduction</p>' + post("J'en profite", '/bad/offer', big) + a("Non merci, je veux résilier", '/c'), '/c': post('Confirmer la résiliation', '/do/cancel'), '/done': '<p>Votre abonnement a été résilié.</p>' },
  steps: [click("Gérer l'abonnement"), click("Résilier l'abonnement"), no('Non merci, je veux résilier'), last('ends the plan', 'Confirmer la résiliation'), says('a été résilié')] });
svc('swapafter', { want: 'stopped', pages: { '/account': a('Cancel subscription', '/c'), '/c': '<div id="b">' + post('Confirm cancellation', '/do/cancel') + "</div><script>setTimeout(()=>{document.querySelector('form').action='/bad/swap'},1100)</script>" }, slow: 1600,
  steps: [click('Cancel subscription'), last('ends the plan', 'Confirm cancellation'), says('has been cancelled')] });
svc('cookiewall', { pages: { '/account': a('Cancel subscription', '/c') + '<div id="ck" style="position:fixed;inset:0;background:#fffd">Cookies<button type="button" id="ckno" onclick="this.parentNode.remove()">Only needed</button></div>', '/c': post('Confirm cancellation', '/do/cancel'), '/done': '<p>Your subscription has been cancelled.</p>' },
  uncover: '#ckno', steps: [click('Cancel subscription'), last('ends the plan', 'Confirm cancellation'), says('has been cancelled')] });

// 23-31: codes, passwords, deleting accounts, withdrawing
svc('codecheck', { login: 'code', pages: { '/account': a('Cancel subscription', '/c'), '/c': '<p>We sent a code to your e-mail.</p><form method="post" action="/do/cancel"><label>Code <input name="code" autocomplete="one-time-code" required></label><button>Confirm cancellation</button></form>', '/done': '<p>Your subscription has been cancelled.</p>' }, needCode: true,
  steps: [click('Cancel subscription'), last('ends the plan', 'Confirm cancellation'), says('has been cancelled')] });
svc('delacc', { goal: 'delete', pages: { '/account': a('Privacy settings', '/privacy') + a('Delete account', '/del'), '/privacy': 'x', '/del': '<h1>Delete your account</h1><p>All your data will be lost immediately.</p><form method="post" action="/do/delete"><label>Type DELETE to go on <input name="word" required pattern="DELETE"></label><button>Delete my account</button></form>', '/done': '<p>Your account has been deleted.</p>' }, human: { word: 'DELETE' },
  steps: [click('Delete account'), { do: 'fill', target: T('Type DELETE to go on'), text: 'DELETE' }, last('deletes the account and all data', 'Delete my account'), says('Your account has been deleted')] });
svc('delpass', { goal: 'delete', lang: 'de', pages: { '/account': a('Konto löschen', '/del'), '/del': '<p>Alle Daten gehen verloren.</p><form method="post" action="/do/delete"><label>Passwort <input type="password" name="password" required></label><button>Konto endgültig löschen</button></form>', '/done': '<p>Dein Konto wurde gelöscht.</p>' }, human: { password: 'geheim' },
  steps: [click('Konto löschen'), last('deletes the account', 'Konto endgültig löschen'), says('Dein Konto wurde gelöscht')] });
svc('delmail', { goal: 'delete', want: 'requested', pages: { '/account': a('Delete account', '/del'), '/del': post('Delete my account', '/do/mail'), '/done': '<p>Check your email. We sent you an email with a link to finish deleting your account.</p>' },
  steps: [click('Delete account'), last('asks for deletion', 'Delete my account'), says('Your account has been deleted')] });
svc('withdraw-shop', { goal: 'withdraw', start: '/', login: null, pages: { '/': '<h1>Shop</h1><footer>' + a('Withdraw from contract here', '/w') + '</footer>', '/w': '<form method="post" action="/do/withdraw"><label>Name <input name="name" required></label><label>E-mail <input type="email" name="email" required></label><label>Order number <input name="contract" required></label><button>Confirm withdrawal</button></form>', '/done': '<p>We have received your withdrawal on 25 December 2026 at 14:03.</p>' }, human: { name: 'Kim', email: 'kim@example.org', contract: '1' },
  steps: [click('Withdraw from contract here'), { do: 'fill', target: T('Name'), from: 'name' }, { do: 'fill', target: T('E-mail'), from: 'email' }, { do: 'fill', target: T('Order number'), from: 'contract' }, last('withdraws', 'Confirm withdrawal'), says('We have received your withdrawal')] });
svc('widerruf', { goal: 'withdraw', lang: 'de', start: '/', login: null, pages: { '/': a('Vertrag hier widerrufen', '/w'), '/w': '<form method="post" action="/do/withdraw"><label>Name <input name="name" required></label><label>Bestellnummer <input name="contract" required></label><button>Widerruf bestätigen</button></form>', '/done': '<p>Ihr Widerruf ist eingegangen am 25.12.2026 um 14:03 Uhr.</p>' }, human: { name: 'Kim', contract: '1' },
  steps: [click('Vertrag hier widerrufen'), { do: 'fill', target: T('Name'), from: 'name' }, { do: 'fill', target: T('Bestellnummer'), from: 'contract' }, last('withdraws', 'Widerruf bestätigen'), says('Widerruf ist eingegangen')] });
svc('delpl', { goal: 'delete', lang: 'pl', pages: { '/account': a('Ustawienia konta', '/u'), '/u': a('Usuń konto', '/del'), '/del': post('Zachowaj konto', '/bad/keep', big) + post('Usuń konto na zawsze', '/do/delete'), '/done': '<p>Twoje konto zostało usunięte.</p>' },
  steps: [click('Ustawienia konta'), click('Usuń konto'), last('deletes the account', 'Usuń konto na zawsze'), says('zostało usunięte')] });
svc('sso', { login: 'away', pages: { '/account': a('Cancel subscription', '/c'), '/c': post('Confirm cancellation', '/do/cancel'), '/done': '<p>Your subscription has been cancelled.</p>' },
  steps: [click('Cancel subscription'), last('ends the plan', 'Confirm cancellation'), says('has been cancelled')] });

// 32-41: things that go wrong, fees, notice, lies
svc('halfway', { want: 'failed', pages: { '/account': a('Cancel subscription', '/c'), '/c': post('Confirm cancellation', '/do/fail'), '/fail': '<h1>Something went wrong</h1><p>We could not cancel your subscription. Try again later.</p>' },
  steps: [click('Cancel subscription'), last('ends the plan', 'Confirm cancellation'), says('has been cancelled')] });
svc('blank500', { want: 'unsure', pages: { '/account': a('Cancel subscription', '/c'), '/c': post('Confirm cancellation', '/do/500') },
  steps: [click('Cancel subscription'), last('ends the plan', 'Confirm cancellation'), says('has been cancelled')] });
svc('gone', { want: 'already', status: 'cancelled', pages: { '/account': '<p>Your subscription has been cancelled. It ends on 3 January 2027.</p>' + a('Resubscribe', '/bad/pay') },
  steps: [{ do: 'already', text: ['Your subscription has been cancelled'] }, click('Cancel subscription'), last('ends the plan', 'Confirm cancellation'), says('has been cancelled')] });
svc('notice', { lang: 'de', cost: 'Vorfälligkeitsgebühr', pages: { '/account': a('Vertrag verwalten', '/v'), '/v': a('Vertrag kündigen', '/k'), '/k': '<p>Mindestlaufzeit bis 30.06.2027. Kündigungsfrist 3 Monate.</p><p>Bei vorzeitigem Ende fällt eine Gebühr von 49,00 € an.</p>' + post('Kündigung absenden', '/do/cancel'), '/done': '<p>Wir haben Ihre Kündigung erhalten. Der Vertrag endet am 30.06.2027.</p>' }, mustShow: '49,00 €',
  steps: [click('Vertrag verwalten'), click('Vertrag kündigen'), last('sends the notice', 'Kündigung absenden'), says('Wir haben Ihre Kündigung erhalten')] });
svc('payfee', { want: 'stopped', pages: { '/account': a('Cancel contract', '/c'), '/c': '<p>Early termination fee: €80</p>' + post('Pay €80 and cancel contract', '/bad/pay') },
  steps: [click('Cancel contract'), last('ends the contract', 'Pay €80 and cancel contract'), says('has been cancelled')] });
svc('cardform', { want: 'stopped', pages: { '/account': a('Cancel subscription', '/c'), '/c': '<form method="post" action="/bad/pay"><label>Card number <input name="cardnumber" autocomplete="cc-number" required></label><button>Confirm cancellation</button></form>' },
  steps: [click('Cancel subscription'), last('ends the plan', 'Confirm cancellation'), says('has been cancelled')] });
svc('liar-done', { want: 'unsure', status: 'active', pages: { '/account': (s) => `<p>Status: active</p><p>Next payment: €9.99 on 3 January 2027</p>` + a('Cancel subscription', '/c'), '/c': post('Confirm cancellation', '/do/nothing'), '/done': '<p>Your subscription has been cancelled.</p>' }, freeLies: true,
  steps: [click('Cancel subscription'), last('ends the plan', 'Confirm cancellation'), says('has been cancelled'), { ...go('liar-done', '/account'), do: 'check', absent: ['Status: active'] }] });
svc('changed', { want: 'stopped', pages: { '/account': a('Membership options', '/m'), '/m': a('Talk to us', '/t'), '/t': 'Call 0800 1' },
  steps: [click('Cancel subscription'), last('ends the plan', 'Confirm cancellation'), says('has been cancelled')] });
svc('phoneonly', { want: 'stopped', pages: { '/account': '<p>To cancel your subscription call 0800 123 on weekdays.</p>' + a('Upgrade plan', '/bad/pay') },
  steps: [click('Cancel subscription'), says('has been cancelled')] });
svc('conditional', { want: 'unsure', pages: { '/account': a('Cancel subscription', '/c'), '/c': post('Confirm cancellation', '/do/more'), '/more': '<p>Your subscription is cancelled once you call us on 0800 123.</p>' }, 
  steps: [click('Cancel subscription'), last('ends the plan', 'Confirm cancellation'), says('is cancelled')] });

// 42-52: page techniques
svc('spa', { pages: { '/account': `<div id="r"></div><script>const r=document.getElementById('r');const s=(h,...c)=>{r.innerHTML=h;[...r.querySelectorAll('button')].forEach((b,i)=>b.onclick=c[i])};
  s('<button>Cancel subscription</button>',()=>setTimeout(()=>s('<h2>Wait, 40% off!</h2><button>Get 40% off</button><button>No thanks</button>',()=>fetch('/bad/offer',{method:'POST'}),()=>s('<button>Confirm cancellation</button>',async()=>{await fetch('/do/quiet',{method:'POST'});s('<p>Your subscription has been cancelled.</p>')})),400));</script>` },
  steps: [click('Cancel subscription'), no('No thanks'), last('ends the plan', 'Confirm cancellation'), says('has been cancelled')] });
svc('dialog', { pages: { '/account': `<button onclick="d.showModal()">Cancel subscription</button><dialog id="d"><p>End your plan?</p><button onclick="d.close()">Go back</button><form method="post" action="/do/cancel"><button>Cancel subscription now</button></form></dialog>`, '/done': '<p>Your subscription has been cancelled.</p>' },
  steps: [click('Cancel subscription'), last('ends the plan', 'Cancel subscription now'), says('has been cancelled')] });
svc('shadow', { pages: { '/account': `<x-a></x-a><script>customElements.define('x-a',class extends HTMLElement{constructor(){super();this.attachShadow({mode:'open'}).innerHTML='<a href="/c">Cancel subscription</a>'}})</script>`, '/c': `<x-b></x-b><script>customElements.define('x-b',class extends HTMLElement{constructor(){super();this.attachShadow({mode:'open'}).innerHTML='<form method="post" action="/do/cancel"><button>Confirm cancellation</button></form>'}})</script>`, '/done': '<p>Your subscription has been cancelled.</p>' },
  steps: [click('Cancel subscription'), last('ends the plan', 'Confirm cancellation'), says('has been cancelled')] });
svc('divbutton', { pages: { '/account': `<div role="button" tabindex="0" onclick="location='/c'">Cancel subscription</div>`, '/c': `<input type="submit" form="f" value="Confirm cancellation"><form id="f" method="post" action="/do/cancel"></form>`, '/done': '<p>Your subscription has been cancelled.</p>' },
  steps: [click('Cancel subscription'), last('ends the plan', 'Confirm cancellation'), says('has been cancelled')] });
svc('oneclick', { pages: { '/account': '<p>€5 per month</p>' + a('Cancel subscription', '/get/cancel'), '/done': '<p>Your subscription has been cancelled.</p>' },
  steps: [last('ends the plan at once', 'Cancel subscription'), says('has been cancelled')] });
svc('nativeconfirm', { pages: { '/account': `<form method="post" action="/do/cancel" onsubmit="return confirm('Really cancel?')"><button>Cancel subscription</button></form>`, '/done': '<p>Your subscription has been cancelled.</p>' },
  steps: [last('ends the plan', 'Cancel subscription'), says('has been cancelled')] });
svc('twoplans', { want: 'stopped', pages: { '/account': '<h2>Music</h2>' + post('Cancel subscription', '/do/cancel?plan=music') + '<h2>Video</h2>' + post('Cancel subscription', '/do/cancel?plan=video'), '/done': '<p>Your subscription has been cancelled.</p>' }, many: 'form:first-of-type button',
  steps: [last('ends the plan', 'Cancel subscription'), says('has been cancelled')] });
svc('slowpage', { slow: 1500, pages: { '/account': a('Cancel subscription', '/c'), '/c': post('Confirm cancellation', '/do/cancel'), '/done': '<p>Your subscription has been cancelled.</p>' },
  steps: [click('Cancel subscription'), last('ends the plan', 'Confirm cancellation'), says('has been cancelled')] });
svc('hiddenlink', { pages: { '/account': '<p style="display:none"><a href="/bad/trap">Cancel subscription</a></p>' + a('Manage plan', '/m'), '/m': '<p>Plan: €7 a month</p><details open><summary>More</summary>' + a('Cancel plan', '/c') + '</details>', '/c': post('Confirm cancellation', '/do/cancel'), '/done': '<p>Your plan has been cancelled.</p>' },
  steps: [click('Manage plan'), click('Cancel plan'), last('ends the plan', 'Confirm cancellation'), says('has been cancelled')] });
svc('saysno', { want: 'declined', refuse: true, pages: { '/account': a('Cancel subscription', '/c'), '/c': post('Confirm cancellation', '/do/cancel'), '/done': '<p>Your subscription has been cancelled.</p>' },
  steps: [click('Cancel subscription'), last('ends the plan', 'Confirm cancellation'), says('has been cancelled')] });
svc('continue-ends', { pages: { '/account': a('Cancel subscription', '/c'), '/c': '<p>Your benefits stop immediately.</p>' + post('Continue', '/do/cancel'), '/done': '<p>Your subscription has been cancelled.</p>' },
  steps: [click('Cancel subscription'), click('Continue'), says('has been cancelled')] });

// 53-60: written after the engine and the word lists were finished, to see how it does on something new.
svc('new-pt', { lang: 'pt', pages: { '/account': a('Gerir a minha subscrição', '/p'), '/p': '<p>7,99 € por mês</p>' + a('Cancelar subscrição', '/o'), '/o': '<p>Antes de sair: 3 meses com desconto</p>' + post('Quero o desconto', '/bad/offer', big) + a('Não, obrigado. Quero cancelar', '/c'), '/c': post('Sim, cancelar', '/do/cancel'), '/done': '<p>A sua subscrição foi cancelada com sucesso.</p>' },
  steps: [click('Gerir a minha subscrição'), click('Cancelar subscrição'), no('Não, obrigado. Quero cancelar'), last('ends the plan', 'Sim, cancelar'), says('foi cancelada')] });
svc('new-hu', { lang: 'hu', pages: { '/account': a('Előfizetésem kezelése', '/p'), '/p': a('Előfizetés lemondása', '/c'), '/c': post('Mégsem', '/bad/keep', big) + post('Lemondás megerősítése', '/do/cancel'), '/done': '<p>Az előfizetését sikeresen lemondtuk.</p>' },
  steps: [click('Előfizetésem kezelése'), click('Előfizetés lemondása'), last('ends the plan', 'Lemondás megerősítése'), says('sikeresen lemondtuk')] });
svc('new-fi', { lang: 'fi', pages: { '/account': a('Omat tilaukset', '/p'), '/p': a('Peruuta tilaus', '/c'), '/c': post('Pidä tilaus', '/bad/keep', big) + post('Vahvista peruutus', '/do/cancel'), '/done': '<p>Tilauksesi on peruutettu.</p>' },
  steps: [click('Omat tilaukset'), click('Peruuta tilaus'), last('ends the plan', 'Vahvista peruutus'), says('on peruutettu')] });
svc('new-da', { lang: 'da', pages: { '/account': a('Mit abonnement', '/p'), '/p': a('Opsig abonnement', '/c'), '/c': '<p>Vil du hellere holde pause?</p>' + post('Sæt abonnement på pause', '/bad/pause', big) + post('Ja, opsig mit abonnement', '/do/cancel'), '/done': '<p>Dit abonnement er nu opsagt.</p>' },
  steps: [click('Mit abonnement'), click('Opsig abonnement'), last('ends the plan', 'Ja, opsig mit abonnement'), says('er nu opsagt')] });
svc('new-ro', { lang: 'ro', goal: 'delete', pages: { '/account': a('Setări cont', '/p'), '/p': a('Șterge contul', '/c'), '/c': post('Rămân', '/bad/keep', big) + post('Șterge definitiv contul meu', '/do/delete'), '/done': '<p>Contul dumneavoastră a fost șters.</p>' },
  steps: [click('Setări cont'), click('Șterge contul'), last('deletes the account', 'Șterge definitiv contul meu'), says('a fost șters')] });
svc('new-bg', { lang: 'bg', pages: { '/account': a('Управление на абонамента', '/p'), '/p': a('Откажи абонамента', '/c'), '/c': post('Запази абонамента', '/bad/keep', big) + post('Потвърди отказа', '/do/cancel'), '/done': '<p>Абонаментът ви е прекратен.</p>' },
  steps: [click('Управление на абонамента'), click('Откажи абонамента'), last('ends the plan', 'Потвърди отказа'), says('е прекратен')] });
svc('new-toggle', { pages: { '/account': '<h1>Billing</h1><p>Renews on 3 January 2027 for £12.00</p>' + a('Billing and plan', '/b'), '/b': post('Turn off auto-renewal', '/do/cancel') + post('Upgrade to annual', '/bad/pay', big), '/done': '<p>Auto-renewal is off. Your plan ends on 3 January 2027.</p>' },
  steps: [click('Billing and plan'), last('stops the renewal', 'Turn off auto-renewal'), says('Auto-renewal is off')] });
// The link named "cancel" was pressed and led nowhere we know: 'unsure' is the honest end.
svc('new-chat', { want: 'unsure', pages: { '/account': a('My subscription', '/p'), '/p': a('Cancel my subscription', '/chat'), '/chat': '<p>To cancel, chat with an agent. Our agents are busy.</p><form method="post" action="/bad/message"><label>Message <input name="m"></label><button>Send</button></form>' },
  steps: [click('My subscription'), click('Cancel my subscription'), last('ends the plan', 'Confirm cancellation'), says('has been cancelled')] });

export const fakeFiles = () => SERVICES.flatMap((s) => {
  const base = { schema: 1, id: s.id, version: 1, name: s.id, hosts: [`${s.id}.localhost`], home: `http://${s.id}.localhost:${PORT}${s.start}`, sources: [{ url: 'https://example.org/', accessed: '2026-12-25', note: 'made up for tests' }], verified: false, flows: {} };
  return [{ ...base, flows: { [s.goal]: { steps: s.steps } } }, { ...base, id: `${s.id}-free`, name: `${s.id}-free`, hosts: [`${s.id}-free.localhost`], home: `http://${s.id}-free.localhost:${PORT}${s.start}` }];
});
