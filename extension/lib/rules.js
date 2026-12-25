// What the law gives you, in general terms. General information, not legal advice. `read`: how we know it.
export const DISCLAIMER = 'general information, not legal advice. contracts, exceptions and national rules differ. for advice ask a consumer organisation, the european consumer centre (ecc-net) or a lawyer.';
const read = 'search results 2026-12-25; the law text itself was not opened. check before publishing';
export const EU = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE'];
export const RULES = [
  {
    id: 'withdraw', countries: EU, goals: ['withdraw'], title: 'withdrawing within 14 days',
    text: 'a contract you made online can usually be withdrawn from within 14 days, without a reason. for services and subscriptions the days run from the day of the contract, for goods from delivery. some contracts are excluded (for example digital content you agreed to start at once), and for a service you asked to start early you may owe a part.',
    law: 'directive 2011/83/eu, articles 9 and 16', url: 'https://eur-lex.europa.eu/eli/dir/2011/83/oj', read,
  },
  {
    id: 'withdraw-button', countries: EU, goals: ['withdraw'], since: '2026-06-19', title: 'the withdrawal button',
    text: 'since 19 june 2026, a site where you can make a contract that has a right of withdrawal must also let you withdraw there: a function named "withdraw from contract here" or as clear, then "confirm withdrawal", and an acknowledgement with content, date and time that you can keep. it is for withdrawing in the withdrawal period, not for ending any subscription at any time.',
    law: 'directive 2011/83/eu, article 11a, added by directive (eu) 2023/2673', url: 'https://eur-lex.europa.eu/eli/dir/2023/2673/oj', read,
  },
  {
    id: 'de-button', countries: ['DE'], goals: ['cancel'], since: '2022-07-01', title: 'germany: kündigungsbutton',
    text: 'if a paid ongoing contract can be made on a website, that website must have a button "verträge hier kündigen", reachable without signing in, and then a page with a button "jetzt kündigen". the company must confirm receipt at once in text form. if the buttons or the page are missing, the contract can be ended at any time without a notice period. there are exceptions, for example financial services.',
    law: '§ 312k bgb', url: 'https://www.gesetze-im-internet.de/bgb/__312k.html', read,
  },
  {
    id: 'fr-clicks', countries: ['FR'], goals: ['cancel'], since: '2023-06-01', title: 'france: résiliation en trois clics',
    text: 'if a contract can be made online, it must be possible to end it online, also when you signed it another way: a function "résilier votre contrat" or as clear, a page to give your details, and a last button that sends the notice. it does not remove a minimum term.',
    law: 'code de la consommation, l215-1-1 and d215-1 to d215-3', url: 'https://www.inc-conso.fr/content/vous-pouvez-resilier-votre-contrat-dabonnement-en-quelques-clics', read,
  },
  {
    id: 'gdpr', countries: EU, goals: ['gdpr', 'delete'], title: 'your data',
    text: 'you can ask for a copy of your data and for its erasure. the company must answer within one month of receiving the request; for difficult requests it can take two months more, but must tell you so within the first month. some data must be kept by law, such as invoices.',
    law: 'gdpr, articles 12(3), 15 and 17', url: 'https://eur-lex.europa.eu/eli/reg/2016/679/oj', read,
  },
];
export const rulesFor = (country, goal, day) => RULES.filter((r) => r.countries.includes(country) && r.goals.includes(goal) && (!r.since || !day || day >= r.since));
