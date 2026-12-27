# declutter — kickstart

> Personal browser extension for desktop **Chrome + Safari (macOS)** that (1) hides YouTube Shorts and
> (2) answers cookie-consent banners, with Czech sites as the coverage target. One product, one extension.
> Firefox is nice-to-have. Working name, rename freely. Started 2026-09-21.

## Status (2026-11-24)

| | State |
|---|---|
| Version | **1.3.3 (build 17)**, submitted 2026-12-11/12: App Store macOS and iOS waiting for review (iOS again without the review recording, which is on Lansium; re-attach it next version); Firefox AMO approved and listed (version `6841344`, source attached); Chrome Web Store pending review (submitted 2026-12-12). 1.3.3 fixes the DPG Media consent page (#105). 1.3.2 (16) live on the App Store, Chrome and AMO. Details: `store/LISTING.md` → Submissions |
| Czech coverage | Top-200 CZ run (Tranco, 2026-11-23, `research/consent-run-2026-11-23/`): 110 refused, 28 no banner, 21 walls left alone, **31 misses + 10 unrecognised walls → rules and wall entries added** (`ea38b2d`), nothing accepted wrongly. 114 files in `data/rules-cz/`, 39 wall domains. The canary now also covers the other 87 top-200 sites with a banner or wall (`d661dc6`) |
| User reports | Insert-only Supabase table, checked with `scripts/reports.mjs --open`; `archive.sh` refuses while any are open. 3 open on 2026-11-24 (facebook.com, work.meta.com, app.revolut.com), being handled |
| Competitor check | Super Agent (super-agent.com, v4.7.4, read statically 2026-11-24): a remote hand-curated rule base, no CMP code, no walls, no Shorts, 10 banners/week free, then paid with an account. Czech UI since 2026-10-20. Takeaways went into #9, #18, #19, #33 and #10; "clear cookies" and a rule-authoring bridge were rejected in dual review |
| Open work (2026-11-24) | Bugs #50–#56 (from the dual review; read, not reproduced) and #31; 13 premium-UX PRs #37–#49 (all conflicting with main) plus branch `hig-fixes-2026-11` (10 commits, incl. #31) and `fix/23-per-site-settings`; premium-UX issues without a PR (#8–#32, incl. #24 visual language and #25 Czech UI); #57 Safari check of async `applyCategories` |
| Release plan | Two App Store releases, each submitted for review: bug fixes first, then the premium-UX batch. every release goes to the App Store, Chrome Web Store and AMO together (owner, 2026-12-02) |

## Status at first build (2026-09-24)

Built and passing in Chrome; Safari app built, signed and registered, **waiting on the manual Safari checks**
(see *Safari checklist*). One source tree, one data folder, one command per target:

| | Result |
|---|---|
| Chrome e2e (`npm run test:e2e`) | 16/16: Shorts hidden on search/sidebar/channel/watch, click + direct load → `/watch`, module toggle, 3 banners refused, Blesk wall left alone |
| Canary (`npm run canary`, 42 sites + YouTube) | 51/52 on the first clean run; the miss was a wrong expectation (kupi, see gotchas), since fixed |
| Czech coverage | **all 35 answerable sites** refused (target was 28 of 30); the 7 walls left alone |
| Remote data (`test/remote-data.mjs`) | a changed `data.json` on a URL changes both modules with no rebuild |
| Unit (`npm test`) | 9/9: pure helpers, rule schema, wall/rule overlap, CSS gating, manifests, Safari-safe regex |
| Safari (`npm run safari`) | app signed by team 28DMV2MR8T, installed to `~/Applications`, extension registered with Safari |
| iPhone (`npm run ios`) | iOS app + extension built, signed and installed on a physical iPhone via `devicectl` |
| Mobile YouTube (`npm run test:mobile`) | 7/7 on m.youtube.com: bottom-bar Shorts tab hidden, search Shorts hidden, direct + in-app `/shorts/` → `/watch` |
| International (CZ IP, 2026-09-24) | 8 more consent-or-pay walls on the wall list (lemonde, elpais, corriere, repubblica, spiegel, zeit, bild, heise) + metro.co.uk; bbc, nu.nl (DPG Media), airbnb fixed |
| Consent-O-Matic parity (2026-09-24) | 204 CoM rules: 65 match ours/autoconsent by selector; the ~69 site-specific ones were run live: 21 refused by autoconsent, 20 showed no banner, **27 gaps → 26 new rules** (LEGO's is an age gate, not a banner). CoM features: per-site choice, local report, counters, update-now, per-category choice (4 CMP adapters, D10), display hide/show, several rule-list URLs, per-CMP stats, dev flags added |

Research behind every claim here: `research/` (three reports + the scripts and raw results from the
2026-09-21 runs). Anything marked **unverified** has not been tested yet and is a milestone gate.

Brand and UI/UX references (2026-10-04): board https://claude.ai/artifact/HLAonFUjg8iZ9a2SW3H1Up (private, 16 images
from Are.na), findings and ranked recommendations in `research/arena-brand-ux-2026-10-04.md`.

## Why

- Shorts are the distraction. Mostly desktop; the YouTube iOS app is already deleted.
- Consent-O-Matic "doesn't really work on .cz pages". Measured: it cleared 13 of 39 Czech sites.
- Existing Shorts blockers either can't be reused (licenses) or don't cover Safari well. Owning it
  also avoids giving a third-party extension read access to all YouTube and all-site browsing.

## Decisions

| # | Decision | Status | Source |
|---|---|---|---|
| D1 | One combined extension (Shorts + consent), not two | **decided** by user 2026-09-21 | chat |
| D2 | Chrome + Safari macOS, **and Safari on iPhone** (added 2026-09-24 by user); Firefox later | **decided** | chat |
| D3 | Our own code, MIT. Do not fork any Shorts blocker | **decided** (licenses leave no choice) | `research/shorts.md` |
| D4 | Consent engine = DuckDuckGo **autoconsent** (MPL-2.0, npm dep, unmodified). Consent-O-Matic's CZ coverage is taken over by our CZ rule pack (bauhaus written fresh from the live page; rozhlas is already covered by autoconsent); CoM's engine is not bundled | **decided** by user 2026-09-24 | `research/consent.md` |
| D5 | Consent-or-pay walls (Seznam, Mafra, CPEx) are never refused or hidden (refusing is impossible — verified 2026-09-24, see *Walls*). On a wall domain only the `cz-wall-*` rules run, so nothing else on the page is touched | **decided** by user 2026-09-21, refined by D9 | chat |
| D10 | Per-site choice **refuse / accept / leave** (popup segmented control; settings lists). Plus Consent-O-Matic's **per-category choice** (A/B/D/E/F/X, settings "your choice"): all off = refuse, all on = accept, a mix is applied through the CMP's own API by `consent/categories.js` (Cookiebot, Didomi, OneTrust UI, cookieconsent v2/v3, consentmanager `__cmp`, Usercentrics `UC_UI`); any other CMP falls back to refuse-all and the popup says so | **built** 2026-09-24, user asked for CoM's options | chat |
| D11 | "Report this site" and counters are **local only** (settings shows them; copy the report list to get rules written). Since 2026-09-29 the popup can also **send** one report ("send to developer"), only when the user presses it after seeing the address; since 2026-11-20 that is one button, "send to developer: not handled right", which saves locally and sends (a save without the send did nothing for anyone): url, consent state, CMP, version, browser, into an insert-only Supabase table (`supabase/`). Nothing else is sent | **decided** 2026-09-24, send added 2026-09-29, one press 2026-11-20 | chat |
| D12 | **Accepting is checked on the page.** The compact rules every page gets have no accept steps, so on a site set to accept autoconsent only looks for the banner; the background then sends that one rule's steps (`__ACCEPT_STEPS__`, taken from the installed autoconsent at build time, corrected by `data/accept-fixes.json`). "cookies accepted" is said only once the banner is gone from the screen; otherwise "banner not accepted". At most 2 accepts per rule, tab and minute. A rule without accept steps says so and leaves the banner alone | **built** 2026-12-25 | `consent/accept.js`, `test/accept-rules.mjs`, `test/accept-truth.mjs` |
| D9 | Two wall modes (Settings): **Auto** (default since 2026-09-24, user's call) = click "Souhlasím" on walls only; **Manual** = detect the wall, show a **Kč** badge, accept only when the user presses "Accept this wall" in the popup. Tests and the canary run in manual so monitoring never consents. Loop guard: ≤2 automatic accepts per wall family per tab per minute, then fall back to manual. Walls no `cz-wall-*` rule knows, met by an ordinary refuse rule, are caught by the *pay guard* (2026-12-26): always manual | **decided** by user 2026-09-24 | chat |
| D13 | **General refuser** for banners no rule and no wall matched (`extension/consent/general*.js`): reads the banner's words in the 24 EU languages and 8 more, presses the refusal, checks that the banner went and stayed gone. Never presses accept; unsure = does nothing; a rule or a wall always wins. Reopens the 2026-10-03 rejection of a "generic banner detector", see *General refuser* | **built** 2026-12-25 on `claude/general-refuser`; **off by default**: on 600 pages it had never seen it refused 104 of 300 banners and pressed wrongly on 11 pages; whether it is ever on is the user's call | big-bets brief 03 |
| D14 | **Repair line** (`repair/`): a user report becomes a proposed rule with proof that the refusal is stored; **a person approves each one** (D7 stands: nothing is merged or published by itself). Every report ends as proven, refused though the site still sends data, nothing to refuse (with evidence), could not see the site, or needs a person (with the reason) | **built** 2026-12-25 on `claude/repair-line`, not yet run on live sites | `repair/`, *Repair line* |
| D6 | Selectors and CZ rules live in data (JSON), fetched at runtime with a bundled fallback, so a fix is a data edit, not a Safari rebuild | **built**; needs a hosting URL (open question below) | chat, autoconsent 16.41.0 source |
| D7 | Breakage detection = in-extension self-check + a daily canary on own hardware. **No auto-rewriting of selectors** | **built**; canary runs daily on the home Mac via launchd, Telegram not configured yet | chat |
| D8 | Page-world code (snippets for rules, the open-shadow patch) lives in the extension, never in `data/`. Remote data can reference a named snippet but cannot add code | **decided** 2026-09-24 | this build |

### D4: "can we use both?"

As **rule sources**, yes. As **two engines in one extension**, no:
- Both engines would act on the same banner at once. CoM's `unHideAll()` also un-hides after every run, so it can
  reveal what autoconsent hid.
- CoM brings its own webpack build and a mostly stalled upstream: master last changed 2025-11-07, 36 open PRs, and
  only 5 PRs merged in 12 months.
- In the 39-site run, CoM cleared exactly **one** site autoconsent missed (bauhaus.cz). A 10-minute ported rule
  covers that.
- autoconsent can't load CoM rules any more. v16.0.0 (2026-06-23) dropped that ("Drop support for
  consent-o-matic rules", PR #1393, confirmed in its CHANGELOG), so porting is by hand. It's only ~3 rules.

### D6: how rules reach autoconsent (verified 2026-09-23, source read, not run)

The rule bundle is **not** baked into the library. The content script constructs `AutoConsent`, sends
`{type:'init'}` to the background and waits; the background answers `{type:'initResp', rules, config}` and
that is what `initialize()` parses (`lib/web.ts:53-95`, `:619-627`; `lib/messages.ts:96-99` in
`@duckduckgo/autoconsent` 16.41.0). So **our background script owns the rule bundle per tab**: bundled pack
+ remotely fetched CZ rules, merged in memory, no fork and no rebuild. The reference MV3 background also
filters by domain before sending (`filterCompactRules(storageGet('rules'), {url, mainFrame})`) and ships
`rules.json`, `compact-rules.json` and a `rule-index.json` — mirror that shape so the remote payload stays small.

## Walls (D5, D9)

Tested 2026-09-24 in Chromium on Blesk: refusing everything keeps the wall (homepage, reload, articles);
"Potvrdit moje volby" stays disabled until "Vyžadované účely pro vstup bez omezení" is accepted; accepting only
that row records consent to all 11 IAB purposes and 58 of 74 vendors. So a wall is agree-or-pay, nothing between.

| Family | Sites | What shows | Accept |
|---|---|---|---|
| CPEx | blesk, e15, reflex, zive, aktualne, lupa, centrum | modal on the page | `#cpexSubs_consentButton` |
| Seznam | seznam, novinky, seznamzpravy, sreality, sport, super, firmy, lide, prozeny, stream | bottom bar (`szn-cwl`, no buttons); articles redirect to `cmp.seznam.cz/nastaveni-souhlasu` | bar → consent page → `cw-button-agree-with-ads` (closed shadow root, opened by `open-shadow.js`) |
| Mafra | idnes, lidovky, expres | bottom bar `a.cookie-info`; articles redirect to `/nastaveni-souhlasu` | bar → consent page → `DECLUTTER_DIDOMI_AGREE` (the link is a CSP-blocked `javascript:` URL), then back to `?url=` on the same site |

In manual mode, "Accept" on a Seznam/Mafra bar sets a 30 s hand-off so the consent page it opens accepts too.
Tests: `npm run test:walls` (both modes × 3 families, 12 checks).

**Pay guard** (2026-12-26, all rules; `consent/pay-guard.js`, `pay-words.js`). Upstream rules press by selector and do not
read: Didomi's pressed "Rechazar y pagar" on ideal.es. Before a rule's refuse press (or its call to a refuse function of
the page, as for Cookiebot) the content script sends the button, the banner's other buttons and its text to the background,
which has the word lists. No press when the button means paying or subscribing, when the banner's only choices are accept
and pay, or when the press has no words and "subscribe" is the only other way. Then the status is `wall`, the banner is
shown again (also a Sourcepoint frame, which `sourcepoint-top` hides), and "agree" in the popup runs that rule's accept
steps. It never agrees by itself, also not in Auto mode. Accept, refuse *and* subscribe side by side is no wall: the
refusal is pressed. Newsletter offers and prices outside the banner do not count. One question answers for all buttons of a banner. If the background gives no answer the
rule goes on as before. `content.js` grew by 6 KB (of 222); handing over to the refuser added 2 more.
The settings of a wall (accept, pay, settings, no refusal) are not opened: refusing in there leads back to the wall. At its
first press a rule's banner is read as a whole too, so a refusal in an already open settings layer is held to the same.
Sourcepoint's own pay button (`sp_choice_type_9`) makes its frame rule stop while `sourcepoint-top` hides the frame; the
guard reports that as a wall and shows the frame. With a refusal beside it, it is left as upstream has it (hidden).
Not covered: banners whose text the rule's own frame does not hold.
A free refusal means no wall (`freeRefusal` in `general-decide.js`): "continue without accepting" and "only necessary" always,
a plain "reject" unless a sentence sets paying against accepting or refusing ("accept, or subscribe for …"). A button with a
price on it counts as paying. A rule that says it is done although it pressed no answer is not believed: with the banner still
there, or only its settings opened, the status is `failed`, or `wall`; hiding a pay wall is undone.
Tests: `node test/pay-guard.mjs` (made-up walls in 10 languages behind Didomi, OneTrust, Cookiebot and Sourcepoint, with
ordinary banners beside them), `test/pay-words.test.mjs`. Measured against the build before it: of 268 real boxes only the two
Didomi walls changed; of 1,145 rules refusing on made-up pages none lost its refusal (`REFUSE=1 COMPARE=` in `accept-rules.mjs`).

## Architecture (as built)

```
declutter/
  build.mjs                  # esbuild → build/{chrome,safari}/ + build/data.json; per-browser manifest; icons
  extension/
    manifest.base.json
    lib.js                   # pure helpers (redirect target, host match, badge, data validation) — unit-tested
    background.js            # settings, data (bundled + remote), autoconsent init/eval, per-tab status, badge
    shorts/shorts.js         # redirect, remote selectors, self-check (css is generated from data/shorts.json)
    shorts/dnr-rules.json    # static /shorts/<id> → /watch redirect for full page loads
    consent/content.js       # AutoConsent in every frame
    consent/accept.js        # per-site accept: runs the rule's accept steps, then checks that the banner is gone (D12)
    consent/snippets.js      # our named page-world snippets (DECLUTTER_*), D8
    consent/open-shadow.js   # page world, Seznam consent pages + myprivacy.dpgmedia.*: opens Seznam's closed root; marks DPG's host
    options/                 # Settings page (Safari's "Settings" button): switches, wall mode, exceptions
    popup/                   # two toggles, this site's status, "leave banners alone on this site"
  data/                      # EVERYTHING that changes when a site changes (D6)
    shorts.json              # hide selectors + card containers for the self-check
    consent.json             # wall domains, disabled CMPs
    accept-fixes.json        # accept steps autoconsent has wrong (build time; not fetched)
    rules-cz/*.json          # 15 refuse rules (13 sites, Liferay generic, Seznam dialog) + 5 cz-wall-* accept rules
  safari/project.yml         # xcodegen: macOS + iOS container apps and extensions; run-script copies build/safari in
  scripts/ios.sh             # build + sign + install on the first paired iPhone
  scripts/safari.sh          # build + sign + install ~/Applications/Declutter.app
  scripts/canary-agent.sh    # install/remove the daily launchd job
  test/                      # unit (node --test), e2e.mjs (smoke), remote-data.mjs, lib.mjs (shared)
  canary/                    # run.mjs, sites.json (expectations), results/ + shots/ (gitignored)
```

Separate content scripts per module: the Shorts script matches `*://www.youtube.com/*` only, so a bug in
one module can't break the other. Each module gets its own on/off toggle.

Why esbuild and not WXT/Plasmo: neither generates the Safari wrapper app (the hard part). WXT is pre-1.0
and defaults Safari to MV2, and Plasmo's last release was 2025-05. autoconsent forces *some* bundling, so
use the smallest tool that does it.

## Shorts module: what we know

Selectors checked on the live site 2026-09-21 (logged-out Chromium), full list with sources in `research/shorts.md`:

| Surface | Selector | Live? |
|---|---|---|
| Search shelf | `ytd-search grid-shelf-view-model`, `grid-shelf-view-model:has(a[href^="/shorts/"])` | ✓ |
| Channel Shorts tab | `yt-tab-shape[tab-title="Shorts"]` | ✓ |
| Sidebar entry | `ytd-guide-entry-renderer:has(> a[title="Shorts"])` (no href; **title is localized**) | ✓ |
| Mini sidebar | `ytd-mini-guide-entry-renderer:has(> a[aria-label="Shorts"])` | ✓ |
| Home shelf | `ytd-rich-section-renderer:has(> #content > ytd-rich-shelf-renderer[is-shorts])`, `ytd-rich-section-renderer:has(a[href^="/shorts/"])` | needs login |
| Subscriptions | `ytd-rich-item-renderer:has(a[href^="/shorts/"])`, `ytd-reel-shelf-renderer` | needs login |
| Notifications | `ytd-notification-renderer:has(> a[href^="/shorts/"])` | needs login |
| Related column | `#related yt-lockup-view-model:has(a[href^="/shorts/"])` (a guess; `ytd-compact-video-renderer` is gone) | untested |

Facts that shape the code:
- Clicking a Short inside YouTube is **navigation within the page, not a new page load**
  (`yt-navigate-start` → `yt-page-data-updated` → `yt-navigate-finish`). A redirect rule (DNR) only
  catches direct loads and pasted links, so the content script does the real work.
- `/watch?v=<shortId>` plays in the normal player (verified live).
- Safari's redirect patterns accept less than Chrome's: no `|`, `{n}`, `\d`, `\w` or lookarounds, and ASCII only.
  Chrome replaces only the first match; WebKit replaces the whole URL. A regex that matches the whole URL behaves
  the same in both:
  ```json
  {"id":1,"priority":1,
   "action":{"type":"redirect","redirect":{"regexSubstitution":"https://www.youtube.com/watch?v=\\1"}},
   "condition":{"regexFilter":"^https://www\\.youtube\\.com/shorts/([A-Za-z0-9_-]+).*","resourceTypes":["main_frame"]}}
  ```
  Safari DNR redirects are reported unreliable (Apple forum 734207). Rely on the content script there.
- Safari has no `webNavigation.onHistoryStateUpdated`. Another reason to use `yt-navigate-finish`.
- A UI in Czech needs the Czech "Shorts" label for the text-based checks (sidebar, filter chip).

Reusable code, license-clean for MIT:
- `anaremore/eat-my-shorts` (MIT): redirect design, static DNR rule plus a `tabs.onUpdated` fallback.
- `gijsdev/ublock-hide-yt-shorts` and `i5heu/ublock-hide-yt-shorts` (MIT): selector ideas. They are also the
  **watch source** for selector changes.
- Ideas only, **no code**: Control Panel for YouTube (no license at all), No-YouTube-Shorts-Safari (PolyForm
  Noncommercial + trademark ban), and all GPL projects (BlockTube, Vulpelo, zevnda, ShortBlock).

## Consent module: what we know

Measured 2026-09-21 on 42 Czech sites (39 conclusive), headless Chromium, no extension vs CoM vs autoconsent.
Full table in `research/consent.md`, raw results in `research/consent-run-2026-09-21/`.

| Group | Sites | CoM | autoconsent | Our plan |
|---|---|---|---|---|
| Consent-or-pay walls | Seznam family (seznam, novinky, seznamzpravy, sreality, sport, super, firmy, lide, prozeny, stream), Mafra (idnes, lidovky, expres), CPEx (blesk, e15, reflex, zive, aktualne, lupa, centrum) | wall stays | wall stays | **Leave alone (D5).** Refusing the Didomi underneath is fine; don't click "Souhlasím", don't hide the wall |
| Seznam's own banner (shadow DOM) | mapy.com, kupi.cz | no | no | CZ rule (it isn't a pay wall; verify there's a free refuse) |
| Standard CMPs | Didomi, Funding Choices, Cookie-Script, OneTrust, Cookiebot, orestbida v2 | ✓ | ✓ | autoconsent as-is |
| CoM gaps | ceskatelevize (orestbida v3), rohlik + dm (Usercentrics in shadow DOM), o2 (consentmanager in shadow DOM), bazos (TermsFeed) | ✗ | ✓ | autoconsent as-is |
| bauhaus.cz | in-house | ✓ | ✗ | port the CoM rule |
| In-house banners | alza, czc, kosik, lekarna, cd, regiojet, ceskaposta, kb, vodafone, mironet, pilulka, bonprix | ✗ | ✗ | **write CZ rules**, the main work in M2 |
| Untested | heureka, notino (Cloudflare check), t-mobile (dialog in an iframe) | — | — | test manually |

Planned: ≈ 30 of 39. **Built (2026-09-24): all 35 non-wall sites in `canary/sites.json` pass** — autoconsent covers
the CMPs (incl. heureka/Didomi, notino/Usercentrics); `data/rules-cz/` covers the 12 in-house banners, bauhaus,
T-Mobile's iframe dialog, and Seznam's dialog on mapy.com/kupi.cz. The 7 walls in the canary are left alone.

## General refuser (D13)

How it works: `general-gate.js` takes at most 8 looks in the first 12 s that a page is visible (90 hit tests each, none if
nothing changed) and asks for the reader only when a box on screen mentions cookies or privacy. `general-decide.js` reads
the boxes; `onGeneral` in `background.js` gives one frame per tab the right to press, at most 3 times per site in 5 minutes.
Left alone on purpose: pay-or-consent and any box with a price, notices with only "OK", boxes with text fields, sites set to
accept or leave, "allow every category", and a page where a rule matched, even if that rule then failed.

The three objections of `research/notebooklm-2026-10-03.md`:
- *Misclicks*: made-up pages turned out to be the wrong teacher. Sets written by us or by another agent gave 35% to 96% refused and
  up to 31 wrong clicks, and said little about real pages: rounds 1 and 2 differ a lot on them and score the same on real
  banners. Since 26 Dec 2026 the measure is `test/general/real` (268 boxes from real front pages, labelled by hand in
  `dev.labels.json`), with the built extension: `node test/general/real.mjs <file.jsonl> <labels.json>`.

  | Version | Banners no rule knows, answered rightly (80) | Of these held out (16) | Wrong presses by the general refuser |
  |---|---|---|---|
  | round 1 (`0514626`) | 65 (81%) | 9 | 1 |
  | round 2 | 69 (86%) | 12 | 3 |
  | round 3 | 77 (96%) | 13 at first look; 15 after those three were looked at | 0 |

  "Rightly" includes opening the choices where the recording ends there. The other 187 boxes: banners without a refusal, walls,
  banners known to a rule, and 57 boxes that are no cookie banner.
  What made the difference: a long text about the site's own cookies outweighs stray words (contract, survey, task), Cookiebot's
  switches are read, numbered rows are no buttons, and nothing is pressed under a clear bar (`BAR` in `general-decide.js`): real
  banners score 8 to 23, real other boxes at most 3. The bar costs short made-up banners (about half are now left alone) and
  that is the price we want. Traps: 0 presses on 1,957 made-up look-alikes and on 114 mixed from real dialogs and real cookie
  sentences (`real-mixed.mjs`); without the word lists against traps the bar alone lets 11 of 1,012 through.
  Not the general refuser, but seen here: rules pressed wrongly on 3 boxes (`eu-cookie-law-popup` closed a terms notice on two
  school sites, which it now only hides; `cookiehub` a settings link on terveyskyla.fi). Two more, Didomi's "refuse and pay", stopped with the pay guard.
  Limits: collected from the United States, so banners shown only in the EU are missing; the copies have no scripts, so whether
  a real site keeps the refusal is not shown here.
- *Reader fixes from live sites* (2026-12-26): words handed in through a `<slot>` are read; short refusal words end at a word
  edge ("neka", not "nekategorizirane"); sentences ("you can … at any time"), category names, states ("switched off"), lines of
  the industry's purpose list and heads of rows that fold out are no buttons; "continue without consent" is a refusal in every
  language covered, also where "without" comes last or is an ending. Pages for each: `general-flow.mjs`.
- *Lists of categories* (2026-12-26): a button that names a category besides the necessary one ("necessary, statistics and
  marketing") is an accept; with a word no list knows it is nothing we press. Next to a button that says "only necessary", one
  that names more is never the refusal. Tested in 34 languages, both orders, with commas, "and", "&", "+" and "/".
- *What the page stored* (`consent/outcome.js`): looked at before "refused" is said and 3 seconds later, for rules too. Read are
  cookies, local storage (OneTrust, Cookiebot, TCF strings, other consent entries written since the press) and the consent mode
  in the addresses of Google's requests. A stored yes means "failed". Not readable without page-world code (D8), so not
  checked: `dataLayer`, `__tcfapi` and other functions of the page. Not looked at either: cookies closed to scripts, IndexedDB.
  No sign of a yes is no proof of a no.
- *Taking over from a rule*: when a rule ended (failed, or said "done") and pressed nothing that could have been its answer,
  the reader gets a turn in that frame. A switch or a way to the settings does not count as an answer; a page function that
  returned true, a hidden banner and any other press do. Never while the rule runs, after a pay wall, or once the person touched the page.
- *Under another popup*: a banner below a newsletter popup is found and refused. A link inside a sentence or for more
  information is pressed only when no button could be the refusal.
- *Pay walls*: one the refuser reads (accept or pay, no free refusal) gets the status `wall`, also when our own "continue
  without accepting" led there. No rule can agree on these, so the popup has no "agree" button for them. A rule that finds a
  banner later takes the tab over.
- *Dev boxes after this* (`dev.jsonl`, tuned on): no rule 78 of 80 right, known to a rule 95 of 109 (73 before), no wrong press by
  the refuser, 1 by a rule (`cookiehub`, a settings link on terveyskyla.fi). 12 of the 14 left are CookieYes boxes whose recording lost the attributes its rule presses by.
  Of 10 recorded pay walls 9 get the status `wall`; the tenth was recorded without its pay button.
- *After the exam of 270 new sites* (26 December 2026, `docs/live/6-exam.md`):
  - **One partner**: "reject Utiq now" refuses one partner, not the banner. What is left of a refusal after every word
    that belongs in one is taken as a name; next to a way to pay, or as a link in a sentence, it is never the refusal,
    and accept or pay is a wall. Checked in 32 languages. A plain "refuse" next to "refuse and pay" is not free either;
    "continue without accepting" is.
  - **After a refusal** only the same banner drawn again, a refusal, or a save or confirm button of that box (with no
    switch on; without switches only inside the settings, after 3 seconds) is pressed. Never a new way to settings or information.
  - **Notices with nothing to refuse** (`consent/notices.js`): 123 upstream rules whose "refusal" is the same press as
    their "accept" ("I understand", OK, a cross) now say "banner hidden", for everybody, not only with the refuser.
    Worked out from the rules at build time; autoconsent itself is unchanged. 60 only hide the notice: 2gis,
    asahi-interactive, blogger-cookie-notice, cookie-box-notice, dlibra, duda-cookie-notification, eu-cookie-law-popup,
    impress-co-jp, landgate, nyu-langone, pmc-privacy-banner, pubfactory, rambler, remove-cookie-notice,
    sachsen-cookiebar, sitepark-sitekit, soleil-sitevision-cookie-message, txxx-network, whitepages-gpc-banner,
    worldbank, aa-cookie-banner, aceodds.com, aslroma1-it, babylist, babylonbee, brainshare, bricklink, bringatrailer,
    buonmedico, concordia-ch, ctv-disneyonice, dijklander, dwaalzin.nu, ecoprivacy, eduardolosilla.es,
    ensembleartsphilly, fepblue.org, fuqer, gleeden, head-fi, ibanez, ipkobiznes.pl, kingrecords-co-jp, lieder.net,
    meduza, menti.com, nperf, ometv.pl, pekao24, pharmasave, poki, professoren-tum-de, rejestr.io, rwth-moodle,
    smile-insurances, sujetdebac.fr, thomsonlocal.com, tiresize.com, vd-ch, ynjn.
    63 still press the cross or button (a cross is no yes; or the page stays locked; or the rule knows no box to hide):
    bdirect-booking-engine, cookieinfo-zamknij, cookiesinfo-closecookies, cornerstone-brands, help-ch,
    intermedia-cms-fsi, jpmorgan-chase, nikkeibp, nnk-theme-cookie-bar, optum-legal-banner, qtip-jgrowl-cookies,
    rijksoverheid-notification-bar, sandstudio-cookie-tip, sankei-digital, securiti-gpc-flyout, shueisha-gigaviewer,
    shueisha-hpplus, zorginstituut-cookiewarning, zurich-cookies-notification-banner, amazon-pay, bing.com-notice,
    bt-com-au, capitalone-ca, casier-judiciaire-justice-gouv-fr, chomikuj, endeavorhealth, evozen.fr,
    fascicolosanitario-lombardia, fellow.pl, fis-data-exchange, fod-fujitv, fonts.google.com, fpl-com, givedirectly,
    greatschools, hsbc-au, io.no, iworks-footer-notice, kaggle, klimatabelle.com, luxmed, mainichi, massaggiamilano,
    massgeneralbrigham, newsbreak, nhsapp, optum, pfron-gov-pl, pornhub-compact-cookie-banner, posthog, puesc-gov-pl,
    qudosbank-com-au, restaurants.nl, reverb-gdpr-nag, san-tatsu.jp, schadefonds, solvhealth.com, synergy-net-au,
    telegram-im, texas.gov, theinfatuation, ub-hu-berlin, uhcprovider.
  - **Rules that find no refuse button** wait 4 seconds instead of 10 when the refuser is on, so it takes over in
    time.
  - **Links like `javascript:refuse()`**: the browser blocks them when a content script presses them. They are pressed
    in the page by the background (`consent/press.js`), for the refuser and for rules.
  - **TrustArc**: its rule does not wait for its own press, so a real refusal was shown as failed while the banner
    faded. The check now waits for the press.
- *After the second exam* (150 new sites, `docs/live/7-exam.md`):
  - **A rule that only hides** a box, or presses its cross, no longer does so when a button in it refuses ("only necessary"): the
    rule fails and the reader answers. With the reader off the box is hidden as before ("banner hidden"). Checked on the page, for every
    cosmetic upstream rule and every rule of `consent/notices.js` (`pay-guard.js`).
    A refusal the rule itself presses in another step does not count. `NOTICE=1 REFUSE=1 node test/accept-rules.mjs` shows that
    notices without a refusal are still hidden (without `NOTICE` its decoy "Reject everything" makes about 240 of them fail, rightly).
  - **After hiding**, a pop-up's empty grey layer over the whole page is taken away and scrolling unlocked (`consent/leftovers.js`),
    not while something else is open in the middle of the page.
  - **Real Cookie Banner**: its buttons sit in a footer that sticks to the box and names the plugin; the reader took that footer for a
    box about something else, so it never took over. A sticky part now belongs to its box. Reproduced with such a page; for Amasty's
    banner on Magento (dilios.bg) the cause is not known.
  - **"More information"**, link or button, never opens the settings: accept plus information is nothing to refuse.
  - **Switches that change a moment after the click** were switched on again by the second click. Now there is a wait in between.
  - **An element called "cookie-…"** with "no", settings and "allow all" is a banner even when its text is a joke.
  - **"I do not agree"** in 30 languages (`test/general/disagree.mjs`), with and without accents, in capitals: never an accept.
    "Accept non-necessary" where the "not" follows the verb (Danish, Dutch, German …) is an accept, never a refusal.
  - **Left alone**: settings whose only button is a plain "accept" (konzolkiraly.hu looks like that): that it would save the switches is
    not certain, and we never press accept.
  - **orestbida's cookie** (`vanilla-cookieconsent`): up to 2.8.0 only `level` exists; the later 2.x read `categories` and write `level` as
    a copy; 3.x has only `categories`. So `categories` with "analytics" in it is a stored yes, and "failed" is honest.
  - **Debug switch**: settings, "log each rule step to the page console". The page's console then has lines starting with
    `declutter refuser:` for every look, taking over, what each box was read as, and why the background said no. Off by default,
    sent nowhere.
- *After the debug run* (26 December 2026, evening):
  - **"View the cookies"** on a button ("Преглед на бисквитките", Amasty) is the way to the choices: a verb of showing, the cookies, and
    nothing else. Not on a link to a page, a button that names a page, or with "policy", "more" or "about" in it.
  - **A settings button that did nothing** within about a second is pressed once more with the pointer and mouse events of a real
    press (`pressHard`). Not when anything changed on the page, as that would close it again. Seen live on
    ibiblioteka.lt: a plain click does nothing there, these events open the panel.
  - **"A rule still keeps the banner hidden"** (gen-i.si) was no rule for that site: autoconsent hides every banner it knows for the first
    2 seconds of every page (`prehideTimeout`), and the reader waits for that. It is not why the settings there show nothing.
- *A refusal that costs an account* (larazon.es, 27 December 2026; every rule, refuser on or off):
  - **"Reject and register"**, "refuse and log in", "register to refuse" (all languages, `costsAccount`) is the paid side of a wall: not
    pressed, "wall". Only both in one label: "log in" or "register" on a button of its own means nothing. Also a refusal that is a link
    to a login, registration or subscription page.
  - **A refusal that leads away**: when the page after the press (within 8 seconds, the person having touched nothing) is such a page, the
    refusal is not counted, and in this browser session it is not pressed again on that site: "wall". The same after three loads of
    such a page in a minute that each came right after a press; a site that only forgets the answer is not meant. In the released version larazon.es looped like that: 14 presses in 18 seconds.
  - **A wall after the refusal**, on the same page or the next one of that site (amp. to www.), in the middle of the page: "wall", not
    "refused", also where no rule knows it.
- *After the third exam* (150 new sites, `docs/live/9-exam.md`):
  - **The page presses things too** (a slider on stych.fr): only a press of ours, or one inside the rule's banner, counts as the rule's
    answer. A rule that failed after pressing something that is neither yes nor no, with the banner still there, is taken over as well.
  - **OneTrust groups that are always on** (libraccio.it): a group that stood at 1 before the press is no stored yes when the refusal has
    targeting off. All groups still on, or one that was off before, stays "failed".
  - **A notice a rule could not take away**, or whose hidden button it pressed, is hidden by the rule's own selectors: "banner hidden".
    agentii.getsbet.ro itself could not be reproduced.
  - **Broken letters** ("Vain v�ltt�m�tt�m�t"): "�" stands for any letter, in a fixed list of banner words only (`general-text.js`).
  - **"Terms of contract"** (Hungarian and others) no longer makes a box about something else.
  - **An element called "cookie…"** with one "accept", one way to the settings and a word on necessary or use is a banner (averto.lv; its
    made-up copy was read before, too).
  - **Left alone**: "Accept Cookies / Manage Cookies Policy" (electroline.cy), as the second may be a document; primorskival.si, where
    "reject" was pressed and the box stayed.
- *After the live recheck of the third exam*:
  - "Learn more", "read more", "more information" are never an answer, in every language (`learnMore` in `general-words.js`, the list in
    `test/general/more.mjs`), also when they are about refusing ("En savoir plus sur le refus des cookies" was read as a refusal). The
    Romanian "mai multe" was read as "no", because "mai" is Italian for "never": on agentii.getsbet.ro the refuser pressed "Află mai
    multe" before the rule could hide the notice.
  - **Two buttons read as one** (averto.lv, tarskereso.ctk.hu): an element that holds two buttons is none itself, "button" in names like
    "button-info-text" or "…-buttons-wrapper" does not make one, nor does a sentence that ends in a colon or full stop. averto.lv's
    settings open now, but its switches say nothing of on or off, so nothing is saved there: "failed", not "refused".
- *After the fourth exam* (150 new sites, `docs/live/10-exam.md`):
  - **"profil PUR"** (www.profil.at): Didomi's "disagree" button was the paid side under a name of its own. The guard was asked and saw
    no price or word for paying on the button. Now a rule never presses a button we do not know as a refusal when the banner's text has a
    price per month or year, or a subscription with a price; nor one whose name stands beside a price in the text. "Wall".
  - **Two walls that were none**: a link to "#" on a login page counted as a link to a login page (netbank.nordea.dk); on such a page a
    link to one now says nothing. A newsletter pop-up with a price and a link to the privacy policy (kavehome.mt): a box is a wall only
    if it is about cookies, consent or tracking itself (`wallTopic`), and the page's header with "Subscribe" is none.
  - **"I do not agree / I agree"** under a short text that starts with what the site does with cookies (tavasriepas.lv, a made-up copy):
    enough, and a shop's words in it (basket, order, account) no longer count against it.
  - **Google's requests with a yes** (pt.comprainformada.pt): they count from 2.5 seconds after the press itself, or after 1 second when
    the one before said no; only the last one counts. Before, 1 second after the refuser's claim, opening the settings included.
  - **Left alone**: edupedu.ro (a frame with "accept all" and "learn more details"): nothing there says what the second one opens.
- *After the fifth exam* (150 new sites, `docs/live/12-exam.md`):
  - **"I refuse and want to know more"** (www.money.pl) is a first step, not a refusal: not pressed.
  - **Refusing leads to "pay or accept"**: after any press of the refuser, also on its way through the settings or after a reload, such a
    box ends it: nothing more is pressed, "wall", not counted, and not pressed again on that site in this browser session.
  - **The same after a rule's press** (marine.meteoconsult.fr): the look for a wall missed boxes inside a frame of the page (where
    AppConsent draws), boxes placed "absolute" and buttons that are DIVs. It now sees them, up to 8 seconds after the press or the reload.
  - **GPP strings are not read** (graspop.be): another format than the consent string, one section for each region.
  - **The page after a refusal** (www.shl.se, divaninr1.lv): 5 seconds in, once, its requests to Google are looked at. All of them "yes":
    "failed" (the existing words), and not counted as refused. One "no" among them (netkazan.hu), or none at all: it stays refused.
  - **Misses**: "allow selection" beside one ticked, locked box "necessary" is a refusal (ck-sportcenter.lu); so is the link "here" in "you can
    refuse … here", on the same page or to an address of the site that says "refuse" (dobrytextil.cz); a short notice with "allow all" and
    the settings side by side (e-latts.lv). When the refusal is stored (two or more optional kinds, all off) and the banner stays all the
    same, it is hidden as a leftover (gdprcookienotice, skillspass.org.mt).
- *After its recheck*:
  - **"I refuse and want to know more" beside "I accept and go to the site"**, and nothing else to press but a link in the text (money.pl,
    pudelek.pl): a wall at once. With a real refusal or a button for the settings beside it, it is none.
  - **Settings we opened and found no answer in are put away again**: their "back" button, else what the press changed in the page is taken
    back, else their cross (not where closing means yes). That site's settings are not opened again in this browser session.
  - **After a rule's refusal the refuser's reader looks too**, only to see a wall, never to press, in every frame with a box about cookies
    (marine.meteoconsult.fr). Only with the refuser on; off, the look at the middle of the page is all there is.
  - **Switches nobody can see** are read by the row of words they stand in; "allow selection" with all of them off is a refusal
    (ck-sportcenter.lu). A switch whose name says marketing is never "necessary". **Words drawn by the style** (`content: attr(…)`) are a
    button's words when it has no others (e-latts.lv).
  - **What a page sells in its own text is no wall** ("BUY KEY", "Direkt kaufen", "Rozpocznij subskrypcję"): it was shown as one, and kept a
    real cookie banner over it from being answered. A wall is laid over the page, or all there is on a page of its own, with words about
    cookies around its buttons. Nothing is pressed inside such an offer either.
- *After the sixth exam* (150 new sites, `docs/live/14-exam.md`):
  - **Only a box that asks for consent can be a wall** (ecipele.hr's floating header was one). Around the button that accepts, up to the box,
    stand both what pays and a sentence that says cookies are used or refused; menus and lists of links do not count. A shop's header, a
    newsletter, a club or a basket is none, floating or not. A button that refuses consent for money says as much as the word "cookies". In place of the banner just refused fewer words will do.
  - **A wall wins over a banner it lies on**, not over one beside it that is free to be pressed. `node test/general/walls.mjs`: 216 traps in ten
    languages, 60 walls.
  - **An answer for each group** (stockmann.ee: "Keeldu"/"Luba" three times, then "Kinnita kõik"): every "refuse" is pressed, and the button
    that confirms only when the page showed that each was heard. No single "refuse" of a group answers the banner. A checkbox in the group's
    row says it best (mup.gov.hr of the training pages, where one group's "refuse" used to count as the whole answer).
  - **Left alone**: settings with nothing but switches and one "accept" (eko.com.cy, konzolkiraly.hu). It may apply the switches or agree to
    everything, which nobody can tell before the press. Tried and taken out again: the refuser never presses a word that accepts.
  - "Go on browsing without accepting" (gumelider.com.hr) is a refusal in every language, also as a link; "Pristanak" is an accept.
- *After the large exam* (`docs/live/16-exam.md`; the 33 banners it missed are in `docs/live/dom/exam16`, replayed by
  `node test/general/exam16.mjs`, with `--busy` over a page full of buttons):
  - **Words**: "go on with the necessary settings" and "Afslå alle" refuse; "Manage consent" is a way to the settings, no accept; "Save & exit"
    saves; the German article "der" is no "yes", the Slovak "sem" (here) no "without"; "personalised ads and content" is the name of a row, no
    way to the settings. "We use information in files" (Polish) and a consent tool's own box name say as much as the word "cookies".
  - **A long list of partners** hid the button that saves: only the first 6,000 elements were read. Now 60,000, the buttons in the first and last
    3,000. More than 200 switches that are on are not switched off one by one: left alone.
  - **A page full of buttons** (a shop) used up the 60 boxes a look allows before the banner's turn. The page's own blocks now have a limit of their own.
  - **Switches**: an accordion's arrow is none; "object to legitimate interest" is no consent; `requiredCookies` is necessary by its id.
  - **Settings on a page of their own** (autoscout24): the page our press opened within 20 seconds on the same site is read as settings, also
    without a box: one clear refusal beside a clear accept, under a heading about privacy or cookies. Without one, back to the page before.
  - **What is left of a banner**: a refusal counts as stored in more forms ("rejected", only "necessary", a consent string without purposes). A banner
    that comes back after a stored refusal is hidden; without one it is refused again, and then said to have failed.
  - **"Log in or subscribe"** beside "accept" and "settings", in a box that says nothing of paying (lachainemeteo.be), is for those with an
    account: not pressed, and no wall. The rule that would press it fails, and the refuser takes over, in the banner's frame too.
  - **An answer for each group that is "refuse" from the start** (stockmann.ee) is taken as heard when the page marks it as the chosen one.
  - **Left alone**: ekvator.bg (only "accept" under the switches).
- *Heavy on iPhone*: not measured on an iPhone or in Safari. Chromium numbers: `node test/general-perf.mjs`.
- *No auto-rewriting* (D7): still true. It writes no rules and stores nothing about a site.

Not measured: live sites. `node test/general-live.mjs <sites.txt>` is ready for that and keeps before/after screenshots.

## Repair line (D14)

`node repair/fix.mjs <host>` visits the site in separate new profiles: one visitor answers nothing, one accepts, one has the
extension with the proposed rule. "Proven" needs all of these: the banner comes back without an answer (so it is not one that shows
once), our rule pressed the refusal and nothing else, the banner stays gone after a reload and on a second page in a new tab
**with the extension switched off** (so hiding does not count), and what the site stored is a refusal that differs from what an
accept stores, with no tracking started. Anything unclear goes to a person. It presses "accept" once per site, in a throwaway
profile, to know what a yes looks like there.

How a stored answer is read (`repair/judge.mjs`):
- **By its words**: "rejected", `analytics: false`, a list without the optional groups. One visit of each kind is enough.
- **By contrast**, when it is only numbers (`1|0|0` against `1|1|1`), groups with unknown names, or a yes that exists only after an
  accept. Then the refusal and the accept are each done twice, in new profiles; what is not the same both times is no evidence.
  A single 0 or 1 needs a name about consent.
- **Whatever is on after the refusal and is not named as necessary blocks the proof**, wherever it stands (another key, a list, a group
  inside a group, "no_partners: false"). Names are taken apart into words, and every word has to be known. Excused is one bare word that
  only says there was an answer (`consent`, `action`, `status`, `accepted`), once in a value; beside it, values without a telling name
  prove nothing. In `1|0|0` the first place may be the necessary one. The page's own settings (dark, compact) count for nothing.
- Harmless when it is the same after both answers and another value says no: marks that somebody answered (`preference_set = 2`), the
  necessary group in short, what the site offers (`availableConsents`), which group a Google setting belongs to, an address, a player's own
  settings. What was sent half a second or more before the first press is no answer; an address that says "accept" gives way to a body with
  every group off. `preferences = 7` can be a mask with every group on: a person decides.
- `100` against `111`, one digit for each group, counts by contrast when only the first is on, and nothing about consent says otherwise.
- Another service's cookie or a timer neither blocks nor proves: a value has to speak of consent, or belong to one that does.
- The second page is a page with content: never one for signing in, paying, giving or contact, nor one that leads there.
- `repair/test/random.mjs` makes up tens of thousands of answers where it is known whether a group stayed on: none may be called refused.
- One number for all groups (1 against 31) counts by contrast when the refusal leaves only the first group. Settings that are "no" from
  the start count when an accept turns them into a yes, the banner returns for a visitor without an answer, and the refusal left a mark.
- **A code nobody can read** (2 after a no, 1 after a yes; never a level, type or mode) counts only together with tracking that starts after an accept alone.
- A banner that shows only once by itself proves nothing by staying away: there the stored answers must differ, twice.
- No answer: long texts, form labels, newsletters, chats, names of settings, lists of earlier answers. A request's wording gives way
  only to a refusal the site keeps in its own words.
- The name of a group (a tab, a row that opens, the text beside a switch) is never taken for the refusal. In the settings up to three ways
  are tried in turn, the next one only when the banner stayed, nothing was stored, or a yes was stored. If only a real mouse press
  works, a rule cannot do it, and the report says so.
- Without an accept button, the visitor who accepts turns every switch on and saves. Behind a bot check, another page or a later
  reload is used; when the site cannot be seen again, nothing is proven.
- "The banner is gone" means gone from the picture: see-through, cut off, moved off the window, behind the page, or in a frame that is.
  Only the banner from before counts, or another one laid over the page that asks about cookies or wants money instead of a yes; what the
  page itself sells or asks for does not. Half transparent, half moved away or under another layer is still there (`repair/test/gone.mjs`, one page per way).
- Reports never show values that could tell visitors apart; they appear as `#`.

Outcomes beside "proven":
- **Refused; the site still sends data**: the same proof holds, but the site tracks a visitor who refused. Only when the stored
  refusal can be shown. It is never called proven, and it waits for approval like every change.
- **Could not see the site**: a bot check, an error, an almost empty page, or no banner although the reporter's extension met one.
- **Nothing to refuse** needs the banner's settings opened and read, if it has any, and every button accounted for.

When the general refuser is not certain, the line may try up to three likely buttons, because the proof decides afterwards. Never in
a box that has anything to do with paying, signing in or a form.

Limits:
- **Safari is never checked**, and every result says so. WebKitGTK cannot load the extension, so it would show neither
  Safari's site permission nor its background page stopping. "Works in Chromium" on a report from Safari goes to a person.
- Closed shadow roots, frames without an address, sites that store something nobody can read, or that only remember a
  refusal within one tab: a person.
- The line and the canary watch each other (`repair/alarm.mjs`). If the machine is off, both are silent.

Needs from the owner: `DECLUTTER_REPORTS_KEY` in the environment, an always-on machine with open network access and a Czech address,
the Telegram token and chat (else alarms only reach the log), and `node repair/line.mjs serve` where the owner can open it (it listens
on that computer only).

## Keeping it working

1. **Selectors YouTube rarely changes.** Target `a[href^="/shorts/"]` and the card around it, and the `/shorts/`
   URL. YouTube's internal element names change often, so they're only a backup.
2. **Self-check inside the extension.** After hiding, count visible `/shorts/` links. If any are left, hide them with
   the generic rule and turn the toolbar icon red. For consent: a banner is still showing after N seconds and it's
   not a known wall → mark the icon.
3. **Daily canary on own hardware** (built: `canary/run.mjs`, launchd on the home Mac at 07:30; the always-on Mac later if
   the home Mac's sleep makes it unreliable). The EU consent wall, bot checks on
   datacenter IPs and the logged-out view all change what YouTube serves. The canary loads the built
   extension in Chrome for Testing (branded Chrome dropped `--load-extension` in 137):
   - YouTube: search, sidebar, click + direct load of a Short, watch page, channel tab (logged out; the
     home/subscriptions checks need a throwaway logged-in account, not set up)
   - the 42 Czech sites, each with an expectation (`done` / `clear` / `wall`)
   - Telegram message when the set of failing checks changes (token: Keychain `declutter-telegram-token`,
     chat: `DECLUTTER_TELEGRAM_CHAT_ID`). Without them it prints the alert to the log.
4. **Fixes ship as data** (D6). An edit to the remote JSON reaches both browsers with no Xcode rebuild.

A scraper that rewrites selectors on its own was **rejected**: it can tell that something broke but not
reliably what the new element is, and a wrong guess hides the wrong content without anyone noticing.

## Milestones

As of 2026-11-24 all four are shipped: Chrome, Firefox and Safari (Mac + iPhone) builds have been in the stores since 1.0, and rule fixes ship as data through GitHub Pages. The table below is the original plan with its 2026-09-24 state. The canary's Telegram alert code exists (`canary/alert.mjs`); it is not configured on the canary host (checked 2026-12-23), so failures only reach the log.

| M | Scope | Done when | State 2026-09-24 |
|---|---|---|---|
| M0 | Scaffold: esbuild, manifest merge, xcodegen container app, signing on team 28DMV2MR8T | A no-op extension loads in Chrome (unpacked) and in Safari (signed), and **stays enabled after quitting Safari** | Chrome ✓. Safari built, signed, registered; **enable + restart check is yours** |
| M1 | Shorts module: CSS + redirect + self-check badge | No Shorts on search/channel/sidebar/watch in both browsers; clicking a Short opens `/watch`; Czech UI works | Chrome ✓ (cs-CZ UI). Safari: checklist |
| M2 | Consent module: autoconsent + CZ pack (bauhaus, 12 in-house, 2 Seznam banners) + wall policy | ≥28 of the 30 reachable sites clear in Chrome; walls untouched; same run in Safari by hand | Chrome ✓ 35/35, walls untouched. Safari: checklist |
| M3 | Canary + remote data | Daily run on own hardware, Telegram alert on regression, one data-only fix shipped end to end | Canary daily ✓. Remote data proven against a local URL; needs a hosting URL + Telegram chat |

## Safari checklist (manual; nothing automates Safari extensions)

1. Safari → Settings → Extensions: turn **Consent-O-Matic off**, turn **Declutter on**, and in its permissions
   choose **Always Allow on Every Website**.
2. youtube.com: search "minecraft" → no Shorts shelf, no Shorts in the sidebar; paste a `/shorts/<id>` link →
   opens `/watch?v=<id>`; click a Short somewhere → `/watch`.
3. alza.cz, o2.cz, mapy.com: banner refused (toolbar popup says "Refused cookies"). o2 and mapy exercise the
   page-world parts (`world: MAIN` eval and the open-shadow script), the M2 Safari gate.
4. blesk.cz: the wall stays with a **Kč** badge; "Accept this wall" in the popup gets you in. Optionally switch
   Settings → walls to Auto and open a novinky.cz article: it should open directly after one hop.
5. **Quit Safari (⌘Q), reopen: Declutter is still enabled** — the M0 gate. Repeat after a reboot once.

If step 5 fails, the fallback is Developer ID signing + notarization (needs the paid program's Developer ID
certificate; the team already has one for App Store work).

## Open questions / unverified (gates)

- **Safari keeps a build signed with team 28DMV2MR8T across restarts.** Signing verified
  (`codesign --verify --deep --strict`), registration verified (`pluginkit`); restart survival is checklist step 5.
- **autoconsent in Safari** (`scripting.executeScript({world:'MAIN'})`) and the manifest `world: MAIN`
  content script (Safari 18+): checklist step 3. Fallback: autoconsent's `isMainWorld: true` mode.
- ~~**Where remote data is hosted** (D6).~~ **Decided 2026-10-03**: GitHub Pages,
  `https://theanhgen.github.io/declutter/data.json`, built from `data/` by `.github/workflows/pages.yml` on every
  push that changes it. Store builds (`--store`) bake it in; personal builds don't. Users can remove it in settings.
  First store version with it: the one after 1.0.0.
- ~~**Which tip link**~~ **Safari: decided**, a StoreKit tip jar in the container apps, live since 1.1.1 (build 8). The web tip link is #26. Original note: (`DECLUTTER_TIP_URL`). Parked 2026-09-24: fee research and leaning in
  `research/tip-fees.md` (Revolut Business or Stripe link + Czech QR). Not decided.
- ~~Can autoconsent take extra rules at runtime from our background script (for D6)?~~ **Answered
  2026-09-23**: yes, via the `initResp` message. See D6 above.
- The second Mac: a development-signed build may not run there. The documented routes are Developer ID +
  notarization, or TestFlight.
- Home, subscriptions and notifications selectors need a logged-in check (canary account not set up).
- ~~Firefox: deferred.~~ Shipped: listed on AMO since 1.0 (1.2.1 listed, 1.2.2 submitted 2026-11-23).

## Gotchas

- **The Mac App Store Consent-O-Matic 1.1.3 is installed** (`/Applications/Consent-O-Matic.app`). Disable it in
  Safari, or both extensions will answer the same banners.
- Safari "Allow unsigned extensions" resets when Safari quits. Don't rely on it; sign the build.
- Safari runs content scripts only after the user grants site access in the toolbar popover. The consent
  module needs a one-time "Always Allow on Every Website".
- Branded Chrome 137+ ignores `--load-extension`. Automated runs use Playwright's Chromium (`channel: 'chromium'`).
- **Headless tests lie unless they look like a person:** without a desktop UA many CMPs show nothing
  ("HeadlessChrome"), and without `--disable-blink-features=AutomationControlled` (`navigator.webdriver`)
  orestbida banners don't show and **Seznam switches its dialog to an open shadow root** — so a rule can pass in
  the test and fail for you. `test/lib.mjs` sets both.
- **Seznam's consent dialog uses a closed shadow root** for real browsers. `consent/open-shadow.js` (page world,
  mapy/kupi only) opens that one root; walls are on the wall list and never reach it.
- **DPG Media's consent page (nu.nl) ignores untrusted clicks** (2026-12-10, #105): its shadow root (open) has a
  random-id host and a capture-phase click listener that cancels any event with `isTrusted` false. `open-shadow.js`
  marks the host `data-declutter-host="dpg"` and skips registering that listener; the rule selects the marked host.
- **Seznam shares the choice across its sites**: refusing on mapy.com also clears kupi.cz in the same browser.
- Some sites **reload after the choice** (T-Mobile); the background keeps "done" for the same host for 60 s.
- **Alza's reject link is `href="javascript:…"`**, which Alza's CSP blocks when an extension clicks it. The rule calls
  the page's own `Alza.Web.Cookies.rejectAllCookies()` through the `DECLUTTER_ALZA_REJECT` snippet (D8).
- **Codesign fails on ~/Desktop** ("resource fork, Finder information, or similar detritus not allowed"): iCloud
  adds xattrs. `scripts/safari.sh` builds in `~/Library/Developer/Xcode/DerivedData/declutter` and the copy phase
  runs `xattr -cr`.
- **autoconsent's code-based rules** (Sourcepoint-frame, Onetrust, TrustArc-top, … `lib/cmps/*.ts`) are always
  loaded, whatever rule bundle we pass. On wall sites they're switched off via `disabledCmps: BUILTIN_CMPS`
  (unit-tested against the installed version); before that, the generic Sourcepoint rule sometimes grabbed
  Spiegel's wall frame first (intermittent, ~1 in 2).
- **Visibility traps:** KB and Seznam hide their banners with `visibility: hidden` and leave them in the page;
  autoconsent's visible check ignores `visibility`. Match a class/inline style that only exists while shown,
  or an auto-accept rule will loop (it did on Novinky before the fix and the loop guard).
- `pensieve/project.yml` is the xcodegen reference (one app + extension targets, team 28DMV2MR8T).