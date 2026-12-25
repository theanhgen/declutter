# What this service is built from

Our own code is not licensed to anyone yet (`UNLICENSED`). It uses, unmodified:

| Part | Licence | Used for | Commercial use |
|---|---|---|---|
| [@duckduckgo/autoconsent](https://github.com/duckduckgo/autoconsent) 18.3.0 | MPL-2.0 | recognising and answering consent tools (inside `vendor/engine.js`) | yes; if we ever change its files **and** hand the result to others, the changed files must be published |
| [declutter](https://github.com/theanhgen/declutter), commit in `vendor/declutter/COMMIT` | MIT | 131 extra site rules, wall list, page snippets; the banner reader in `vendor/declutter/general/` (unmodified) | yes, keep the notice |
| [EasyPrivacy and EasyList](https://easylist.to/) domain rules | CC BY-SA 3.0+ or GPLv3+ (their choice of two) | which hosts are trackers | yes, with credit; if we hand out a changed list, it must carry the same licence |
| [third-party-web](https://github.com/patrickhulett/third-party-web) | MIT | company names and kinds of service | yes |
| [Open Cookie Database](https://github.com/jkwakman/Open-Cookie-Database) | Apache-2.0 | what a cookie name stands for | yes |
| [tldts](https://github.com/remusao/tldts) | MIT | which addresses belong to one site | yes |
| [Playwright](https://github.com/microsoft/playwright) | Apache-2.0 | driving Chromium | yes |

Licence texts are in `licenses/`. Left out on purpose because they forbid commercial use (CC BY-NC-SA): DuckDuckGo
Tracker Radar, Disconnect, Ghostery TrackerDB.

Not checked at the source: the EasyList licence page (easylist.to) was not reachable from the build machine. The terms
above are the ones the project has published for years; open https://easylist.to/pages/licence.html once before selling.

`data/lists/easylist-*.txt` are extracts of the EasyList files (whole-domain rules only) and stay under CC BY-SA 3.0.
Test sites run published packages (vanilla-cookieconsent MIT, klaro BSD-3-Clause, cookieconsent MIT, tarteaucitronjs
MIT); they are development dependencies and not part of the service.
