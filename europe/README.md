# Europe: how declutter does, country by country

- `sites/<cc>.json`: 200 sites per EU country from the country's 1000 most visited (Chrome UX Report by Google,
  CC BY 4.0, cached by github.com/InternetHealthReport/crux-top-lists-country). Refresh: `node europe/fetch-sites.mjs`.
- `run.mjs <cc>`: opens them in a browser with the country's languages and time zone and sorts each into refused, hidden,
  missed, wall, none, blocked or unreachable. Every miss with a refuse button gets a **draft** rule in `out/<cc>/drafts/`;
  `--try-drafts` opens the site again with it. A draft is a start, not a rule: read it, try it by hand, then move it to
  `data/rules-cz/` with a line in `canary/sites.json`. Walls never get a draft. The general refuser (D13) is off here, so
  "missed" means no rule fits, not what a user sees; `compare.mjs` runs declutter as installed.
- `compare.mjs <cc> --rival=<name>=<folder>`: the same sites with other extensions, one at a time.
- `npm run test:europe`: both on local pages, no live sites.

Run from the country itself: many sites choose the banner by IP address. Two browser pages at a time at most.

## The comparison, fairly

Same Chromium, languages, time zone, waiting time and site list; a fresh profile per extension and round; settings as
installed; the order rotates. Outcomes come from the page and the site's own consent record (IAB TCF), so an extension's
own claims count for nothing, declutter's included. "refused", "accepted", "unanswered" (hidden without an answer) and
"gone" (no record to read) are never added together: hiding is some extensions' goal, not a failure. Only sites that
showed a banner to the plain browser in every round count, and rounds that disagree are "unsteady".

What it does not measure: speed, broken pages beyond lost text, sites past the first page, Firefox and Safari. The site
list is ours to choose, so publish it, the versions and the raw file with any number.

Checked 2026-12 which may be tested. A free licence allows running and studying the program; the others only under
their store's or publisher's terms:

| Extension | Licence | |
|---|---|---|
| Consent-O-Matic | MIT (repo's LICENSE) | yes |
| I still don't care about cookies | GPL-3.0 (repo's LICENSE) | yes |
| Ghostery (Never-Consent) | GPL-3.0 (repo's LICENSE) | yes; set it to do only that, and say so |
| I don't care about cookies | not checked: its site was not reachable | read its terms first |
| Super Agent | proprietary, paid tiers | only if its terms or its maker allow it |

**No results exist yet.** Nothing here has run on live sites.
