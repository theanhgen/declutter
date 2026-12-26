# Real banners, development half

`dev.jsonl`: one box per line, collected 26 Dec 2026 on public front pages taken from the 27 lists in `europe/sites`, by a plain
browser without the extension. The machine appeared in the **United States**, so sites that ask only visitors from the EU are missing.

268 boxes from 236 sites: 211 cookie banners (96 that no rule of ours or autoconsent's recognised, 104 with their second layer),
32 other dialogs (newsletter, notifications, app, age, country, login), 19 fixed bars and menus, 6 US "Do Not Process" opt-out dialogs.

| Field | Meaning |
|---|---|
| `kind` | `cookie`, `dialog`, `bar` or `optout`. Dialogs and bars were sorted by hand; cookie banners were labelled by script, only the doubtful ones by hand |
| `rule` | the rule that recognised a banner on that visit, or null |
| `lang`, `country` | the page's own language (may be empty or wrong), the list the site came from |
| `where` | `page`, `shadow` or `frame` |
| `text`, `buttons` | visible text (at most 1,500 characters); `guess` is the collector's word match, **not a checked label** |
| `html` | trimmed copy without scripts and pictures; `data-r` = position and size (x,y,width,height) or `hidden`, `data-pos` = CSS position |
| `ancestors`, `style` | what the box sits in, and where it is on the screen |
| `settingsPressed`, `second` | the settings button that was pressed, and what it opened (nothing was saved); its `html` only when no rule matched |

Email addresses and phone numbers are replaced. The texts belong to the sites and are here only as test material.
A second half, split off at random by site (sister sites stay together), is kept out of the repository for the final score.
