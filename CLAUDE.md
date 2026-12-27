# declutter

## Tech Stack

MV3 WebExtension, vanilla JS, bundled with esbuild (`build.mjs`; autoconsent is an npm package). Safari wrapper
app generated with xcodegen (team `28DMV2MR8T`). Tests and canary: Playwright's Chromium. See `PROJECT.md`.

## Architecture

- `data/`: everything that changes when a site changes — `shorts.json` (selectors), `consent.json` (walls),
  `rules-cz/*.json` (autoconsent rules). Bundled into the extension and fetched remotely (D6).
- `extension/shorts/`: generated CSS + content script on `www.youtube.com`; redirect + self-check.
- `extension/consent/`: unmodified autoconsent in every frame; `snippets.js` holds our page-world snippets;
  `chip.js` is the note on the page saying what was done (text chosen by `chipFor` in `lib.js`); `accept.js` accepts on
  sites set to accept and checks that the banner is really gone.
- `extension/consent/general*.js`: the general refuser, for banners no rule and no wall matched. `general-gate.js` (cheap, in
  every frame, inside `content.js`) asks the background to put `general.js` into the frame; `general-find.js` finds boxes,
  `general-words.js` has the words, `general-decide.js` decides, `onGeneral` in `background.js` says who may press.
- `extension/background.js`: settings, data merge, autoconsent `init`/`eval`, per-tab status, badge.
- `safari/project.yml`: container app + extension; a run-script copies `build/safari` into the appex.
- `repair/`: the repair line (D14): `fix.mjs` turns one reported site into a proposed rule with proof, `judge.mjs` decides whether
  what the site stored is a refusal, `line.mjs` works the queue, `approve.mjs` is the approval page. `reader.js` reuses `general-*.js`.
- `canary/`: daily full run (`sites.json` holds per-site expectations), launchd job on the home Mac.

## Commands

- Build: `npm run build` (both targets) · `node build.mjs chrome` · `node build.mjs --data-only` (just `build/data.json`, the
  rule list GitHub Pages publishes; store builds fetch it)
- Unit: `npm test` (builds first)
- E2E smoke (live sites): `npm run test:e2e` · walls: `npm run test:walls` · features: `npm run test:features` · posts: `npm run test:posts` · playables: `npm run test:playables` · mobile dates: `npm run test:dates` · popup states (local page): `npm run test:states` · remote data: `node test/remote-data.mjs`
- Per-site accept, no network needed: `npm run test:accept` (all 1,145 autoconsent rules with accept steps on made-up pages,
  about 5-10 minutes; name rules to run only those) · `npm run test:truth` (slow, dead, reloading banners) · size and time per page:
  `node test/consent-cost.mjs`. On real sites: `node test/accept-live.mjs [--refuse] <sites.txt | host …>`
- General refuser on **real** boxes (the score that counts): `node test/general/real.mjs test/general/real/dev.jsonl
  test/general/real/dev.labels.json --list`, `--fast` for decisions only · traps from real parts: `node test/general/real-mixed.mjs`
- General refuser, made-up pages (for traps, not for tuning banners): `node test/general.mjs --dir <folder>` scores a folder of cases · `node test/general/make-cases.mjs` writes
  the development set to `build/general-dev`, `corpus.mjs` (npm downloads) then `make-varied.mjs` the varied one to
  `build/general-varied` · `node test/general/fast.mjs` decisions only · `node test/general-flow.mjs` who gets
  the last word · `node test/general-perf.mjs` cost · `node test/general-live.mjs <sites.txt>` live sites
- Repair line: `node repair/fix.mjs <host>` (one site; writes `repair/out/…/report.html` and `change/`) · `node repair/line.mjs run
  --from <reports.json> [--watch 10]` · `serve` (approve or turn down; approving only commits to the local branch `repair/approved`) ·
  `check` (alarm) · `list` · `node repair/replay.mjs <reports.json>` replays past reports with their fixes removed
- Repair line tests: `node repair/test/run.mjs [name …]` (190 made-up sites, about 50 minutes, half with `--workers 4`; "proven but wrong" must be 0) ·
  `node repair/test/flow.mjs` (queue and replay) · `node repair/test/gone.mjs` (is a banner still on the screen; a minute) ·
  `node repair/test/random.mjs 20000` (made-up answers for `judge.mjs`; none wrongly called refused)
- Canary: `npm run canary` (all) · `node canary/run.mjs <host> …` (subset, no alert)
- Xcode: `safari.sh`/`ios.sh` use 27.2 beta; `scripts/archive.sh` (App Store) uses release Xcode, since beta builds are rejected
- Safari: `npm run safari` (build, sign, install `~/Applications/Declutter.app`)
- iPhone: `npm run ios` (build, sign, install on a paired iPhone; `IPHONE=<udid>` to pick one) · mobile test: `npm run test:mobile`
- Load in Chrome: `chrome://extensions` → Developer mode → Load unpacked → `build/chrome`
- App Store release: `UPLOAD=1 scripts/archive.sh`, then the `app-store-submit` skill (version, What's New, review notes + recording, build, submit)
- Store: `npm run store` (store build: walls default manual; zips + 1280x800 screenshots in `dist/`); listing, permission justifications, checklist: `store/LISTING.md`
- Canary job: `scripts/canary-agent.sh install|remove`; log `/tmp/declutter-canary.log`. It runs from the checkout you
  install it from and updates it first (`git pull --ff-only`, `npm install`), so use a separate clone on `main`, outside iCloud
- Usage numbers (Chrome users, AMO, App Store analytics; no telemetry in the extension): `node scripts/usage.mjs [--raw]`
- User reports: `node scripts/reports.mjs [days]` (all) · `--open` (unhandled only, exit 1). Check them at the start of
  every declutter session and before every build; `scripts/archive.sh` checks first and refuses to build while any are
  open (`REPORTS_OK=1` overrides). Handled = rule + host in `canary/sites.json`, or host → `{ reason, through: <date> }` in `canary/reports-skip.json` (reports after that date are open again).
- Installed copies: `scripts/installed.sh` (one declutter per browser, no dev copy; exit 1 otherwise)

## Testing in the user's browsers

The user's own Safari and Chrome must end every session with exactly one working declutter: the store version.
Two copies answer every banner twice and fight over settings.
- Test in Playwright's Chromium (`npm run test:*`, canary) or a throwaway profile. Don't Load unpacked into the user's
  Chrome profile or the agent Chrome.
- `npm run safari` puts a dev app at `~/Applications/Declutter.app` next to the App Store one in `/Applications`.
  When the test is done (passed or failed), delete it, re-register the store app
  (`lsregister -f /Applications/Declutter.app`), and check Safari has the store extension enabled.
- `npm run ios` replaces the store app on the phone; reinstall from the App Store afterwards.
- Before ending the session: `scripts/installed.sh` must print OK. Tell the user if a browser needs a manual step
  (enabling the extension in Safari settings, a Chrome prompt).

## Conventions

- MIT. Before copying any code from another project, check its license (`research/shorts.md` has the table).
- Selectors, walls and CZ rules are data. Page-world code is never data (D8): a rule may call a named
  `DECLUTTER_*` snippet from `extension/consent/snippets.js`.
- A new CZ rule: add `data/rules-cz/<site>.json`, add the site to `canary/sites.json`, run
  `node canary/run.mjs <host>`. Make `optOut` end with a `waitForVisible … "check": "none"` so a click that did
  nothing reports failure instead of "done".
- Redirect regexes must use the Safari-safe subset: no `|`, `{n}`, `\d`, `\w` or lookarounds; match the whole URL
  (unit-tested).
- A word added to `general-words.js` must not raise a click on a look-alike: rerun the development set, and count a click on
  anything that is not a cookie banner as worse than a banner left alone. When unsure the refuser does nothing.
- The repair line may say "proven" only when every check in `repair/prove.mjs` holds. When a new way of being fooled turns up, add a
  site for it to `repair/test/sites.mjs` first. Never loosen `judge.mjs` to get one more site through: unclear goes to a person.
- Never add a wall domain's host to a refuse rule's `urlPattern`; wall rules are `cz-wall-*`, accept-only (`optOut: []`) (unit-tested).

## Key Patterns

- YouTube navigates in-app: react to `yt-navigate-finish` or a capture-phase click. DNR only catches
  full page loads.
- Prefer URL/`href`-based selectors over YouTube's internal element names.
- Automated runs must look like a person (desktop UA, `--disable-blink-features=AutomationControlled`) or
  CMPs behave differently — see Gotchas in `PROJECT.md`.
