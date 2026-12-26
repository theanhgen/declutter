# Live exam of the general refuser and the pay guard (80f66df)

26 December 2026. 270 sites, 10 per EU country, drawn at random from the Chrome usage ranking (CrUX, 202611) before any was
opened; none was in an earlier list or in the banner sets. Each opened once in a new profile, with the country's language, the
extension and the general refuser on, then loaded again. The machine appeared in the **United States**, so many sites showed no banner.

139 sites showed a cookie banner.

| | refused | failed / alone | wrong press | pay wall, untouched | nothing to refuse |
|---|---|---|---|---|---|
| known to a rule (107) | 98 | 4 | 1 | 4 | |
| no rule (32) | 22 | 2 | 3 | | 5 |

"Refused" means: the banner went away, it was not asked again after a reload (one site stopped answering before the reload), and
no stored yes was found where the answer could be read. All 22 of the refuser were looked at, and 40 of those by rules.

- Wrong presses, refuser: 3, none of them an accept. On two pay walls it pressed a link that refuses one ad service and opens the
  settings; these walls were not marked as walls. Once it pressed information links after refusing.
- Wrong press, rule: 1. A notice with a single "I understand" button was pressed and counted as refused.
- Alarm "a yes was stored": never raised, so no false alarm on the 122 sites shown as refused. One site kept an
  Adobe consent cookie that reads "in", a form the alarm doesn't know; whose doing that is was not looked into.
- One refusal by a rule was shown as failed although it was stored; the alarm had no part in it.
- One rule only hides the banner; one site asks again on every load.
- Time from finding the banner to refused: median 0.6 s, slowest 3.6 s.

| Country | refused | failed / alone | wrong press | pay wall, untouched | nothing to refuse | no banner | blocked / down |
|---|---|---|---|---|---|---|---|
| AT | 3 |  |  |  |  | 5 | 2 |
| BE | 4 |  | 1 |  |  | 3 | 2 |
| BG | 2 | 1 |  |  |  | 5 | 2 |
| CY | 6 | 1 |  |  |  | 2 | 1 |
| CZ | 5 |  |  |  |  | 2 | 3 |
| DE | 3 |  |  | 1 | 1 | 1 | 4 |
| DK | 6 | 1 |  |  |  | 3 |  |
| EE | 4 |  | 1 |  |  | 2 | 3 |
| ES | 4 |  | 2 |  |  |  | 4 |
| FI | 7 |  |  |  |  | 3 |  |
| FR | 5 |  |  | 1 | 1 | 1 | 2 |
| GR | 4 |  |  |  |  | 2 | 4 |
| HR | 6 |  |  |  |  | 2 | 2 |
| HU | 4 |  |  |  | 1 | 1 | 4 |
| IE | 4 |  |  |  |  | 4 | 2 |
| IT | 6 |  |  | 1 |  | 1 | 2 |
| LT | 5 |  |  |  |  | 2 | 3 |
| LU |  | 1 |  |  |  | 5 | 4 |
| LV | 4 |  |  |  | 1 | 3 | 2 |
| MT | 3 |  |  |  | 1 | 5 | 1 |
| NL | 4 |  |  | 1 |  | 2 | 3 |
| PL | 6 |  |  |  |  | 2 | 2 |
| PT | 4 |  |  |  |  | 4 | 2 |
| RO | 4 | 1 |  |  |  | 2 | 3 |
| SE | 7 |  |  |  |  | 3 |  |
| SI | 5 | 1 |  |  |  | 4 |  |
| SK | 5 |  |  |  |  | 2 | 3 |
| **all** | **120** | **6** | **4** | **4** | **5** | **71** | **60** |