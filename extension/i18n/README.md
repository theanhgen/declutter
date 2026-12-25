# The extension's words

One file per language: the 24 official languages of the EU. `en.json` is the original; every other file has the same
keys in the same order (`test/i18n.test.mjs` checks keys, slots and plural forms).

- `{name}` is a value the code fills in; `{0}`, `{1}`… are child elements of the page (a link, a switch), kept in place.
- Counted words: `{n, plural, one {click} other {clicks}}`, with the forms the language has in CLDR (Polish needs `one`,
  `few`, `many`, `other`). `{n}` prints the number the language's way.
- No `$` (a placeholder mark in `_locales`), no leading or trailing spaces.
- The voice: lowercase, short, plain. Say what declutter does. Never promise less tracking: it answers banners.
- Keep the on/off and refuse/accept words short: they stand in one narrow column. `npm run test:i18n` opens every page
  in every language at popup width and fails if anything is cut off or overlaps.

The build turns each file into `_locales/<lang>/messages.json` (Portuguese: `pt_PT`; key characters outside
`A-Za-z0-9_` become `_`). No browser has a Maltese UI, and Chrome no Irish one, so those two are read from
`i18n/<lang>.json` when they are the person's first preferred language.

The website's words are in `site/i18n/`, the store listings' in `store/i18n/`, the Safari apps' in
`safari/Shared/Localizations/`.
