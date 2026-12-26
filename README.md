# reject-proof

Opens a website in clean browsers, presses **Reject** on its cookie banner, and records which trackers still run
afterwards. Says how to fix each one, checks again every day, and keeps a dated record that shows later changes. Made
for web agencies: many client sites on one page, reports under the agency's own name.

It reports what was observed. It never says a law was broken, and says "could not tell" rather than accuse.

## Run it

Needs Node 22.13 or newer.

```bash
npm install
npx playwright install chromium        # skip if Playwright's Chromium is already there
npm run build                          # rebuilds vendor/engine.js (a built copy is in the repo)

node cli.mjs audit www.example.com                      # one site, readable
node cli.mjs audit www.example.com --json               # one site, for programs
node cli.mjs audit www.example.com --out /tmp/check     # with screenshots and every request

RP_PASSWORD='choose-a-long-one' node cli.mjs setup --agency "Your agency" --email you@example.com
node cli.mjs serve                                      # http://127.0.0.1:8080, with daily checks
```

Look around first with made-up shops (about 8 minutes, needs `openssl`):

```bash
RP_DATA=/tmp/rp-demo node cli.mjs demo
RP_DATA=/tmp/rp-demo node cli.mjs serve                 # demo@example.com / demo-password
```

Docker (written, **not yet built or run**: no Docker on the build machine):

```bash
docker build -t reject-proof .
docker run -d --init --ipc=host --security-opt seccomp=unconfined -p 127.0.0.1:8080:8080 -v rp-data:/data --name rp reject-proof
docker exec -e RP_PASSWORD='choose-a-long-one' rp node cli.mjs setup --agency "Your agency" --email you@example.com
```

`seccomp=unconfined` lets Chromium start its own sandbox; Playwright's published `seccomp_profile.json` is the tighter
choice. Put a reverse proxy with https in front and set `RP_ORIGIN=https://…` (switches on secure cookies).

| Setting | Meaning |
|---|---|
| `RP_DATA` | data folder (default `data/run`): database, evidence, signing key. Back it up; keep it private |
| `RP_WORKERS` | checks at the same time (default 2; each uses about 1 GB and one or two cores) |
| `RP_ORIGIN` | public address; `https:` switches on secure cookies |
| `RP_TRUST_PROXY=1` | take the visitor's address from the reverse proxy when counting failed logins |
| `RP_PROXY` | proxy for the audited visits, e.g. an in-country one. Default: `HTTPS_PROXY` if set |
| `RP_NO_SANDBOX=1` | start Chromium without its sandbox; only in a container used for nothing else |

The service refuses private addresses and maps local names to nothing, but a website can still try to reach your
network from inside the browser. Run it on a machine or network segment with nothing private next to it.

## What a check does

1. Three clean profiles side by side: one never answers, one presses Reject, one presses Accept. Each looks at the first
   page, up to two more pages of the same site, and a reload; the refusing visit stays at least 11 seconds on one page, to
   catch trackers that start late.
2. **Was the refusal real?** A clearly worded button was pressed and the banner went away, or the consent tool itself says
   that everything optional is off. Otherwise the result is "could not tell".
3. Every request, cookie and stored value after the refusal is judged:
   - **must not happen:** visitor data sent to an ad or measurement service, or its identifier kept
   - **lawful or harmless:** the consent tool, payment and security services, Google and Microsoft consent-mode messages
     that say "denied", a script that was loaded but sent nothing
   - **left in place:** an identifier of a tracking product that the site stored before the choice and that is still there
     after Reject; its own kind of finding (`phase: left-in-place`), even if nothing more is sent
   - **unclear:** everything in between, also unreadable messages to unlisted companies and statistics without cookies;
     never reported as a finding
4. Trackers that were already running when Reject was pressed do not count on that page, only if they come back later.
5. Anything found is looked for again in a new clean browser. Seen once only = "could not tell".
6. For each finding: how the tag got onto the page (Tag Manager container, line in the HTML, plugin, own script, embed,
   server) and what to change.

| `verdict` | Meaning |
|---|---|
| `honours` | refusal confirmed, no tracker sent data after it |
| `ignores` | refusal confirmed, at least one tracker sent data (`code: seen-after-refusal`) or an identifier was left in place (`code: left-in-place`), seen in two clean browsers |
| `unclear` | could not tell; `code` says why: `no-refuse-button`, `refusal-not-confirmed`, `blocked`, `seen-once`, `cannot-tell`, `banner-came-and-went`, `question-not-read`, `error` |
| `no-banner` | nothing to refuse. Trackers that ran are in `beforeChoice` |
| `wall` | agree or pay; never pressed |

`findings[]` holds only what happened after a confirmed refusal. Trackers that ran while the banner was still open are in
`beforeChoice[]`: a different fault from a Reject button that does not work.

## The dated record

Every check becomes a record with fingerprints (SHA-256) of its evidence files and of the record before it. Each night the
newest record of every site goes into a seal signed with the key in the data folder. Changing, removing or inserting an old
record breaks the chain. `node cli.mjs verify` checks everything; `node cli.mjs verify record.json` checks a file downloaded
from a report, on any machine.

Its limit: whoever holds the server **and** the signing key could rebuild the whole history. It would then no longer match
reports or records handed out earlier, so clients should keep theirs. An outside time stamp is not built in yet.

## HTTP interface

Create a key under Settings, send it as `Authorization: Bearer rp_…`.

| Call | Does |
|---|---|
| `POST /api/sites` `{"url","client","every":"day\|week\|never","hour":4,"allowed":true}` | add a site, first check starts at once; returns `job` |
| `GET /api/sites`, `GET/PATCH/DELETE /api/sites/:id` | list, read, change, remove |
| `POST /api/sites/:id/check`, `GET /api/jobs/:job` | check now, progress |
| `GET /api/sites/:id/audits`, `…/audits/:id` | results, same fields as the command line |
| `GET /api/sites/:id/changes`, `…/proof`, `…/verify` | history, record with proof, check of the record |
| `POST/DELETE /api/sites/:id/share` | client report link on, off |

## Tests

```bash
npm test                                   # unit tests
node test/bench.mjs                        # all local test sites, scored
node test/bench.mjs --set third t-cross     # one set (first, more, third), or names containing a word
```

The test sites are real https servers on their own host names; trackers answer on their real names, but everything stays on
this machine. Four consent tools are the real published packages (CookieConsent v3, Klaro, Osano cookieconsent,
tarteaucitron). OneTrust, Cookiebot, CookieYes, Complianz, Didomi, Usercentrics, Sourcepoint and CookieScript are
**look-alikes** we wrote. They find bugs; they do not show how right the tool is on real websites.

A site under development can be checked too: `node cli.mjs audit http://localhost:3000`.

## The live run (ready, not done)

Needs an environment that can open any website.

```bash
printf 'www.example.com,honours\nwww.example.org\n' > sites.txt    # the right answer is optional
node scripts/live.mjs sites.txt --out data/run/live.jsonl
```

Runs two at a time, carries on after a stop, and prints the score where answers are given.

## Keeping it current

`npm run lists` refreshes the tracker lists (weekly is plenty). New consent-tool rules come with
`npm update @duckduckgo/autoconsent && npm run build`; run the tests after either. Licences: [NOTICE.md](NOTICE.md).

## Known limits

- What a site's own server passes on to others cannot be seen from a browser.
- Banners and trackers differ by country. A check sees what its own internet connection is shown.
- Banners in closed shadow roots, and robot checks, end in "could not tell" or "no banner".
- Payments, sign-up by agencies themselves, and email alerts are not built.
