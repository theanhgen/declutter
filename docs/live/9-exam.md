# General refuser: third exam on new sites (ede2494)

26 and 27 December 2026. 150 sites not visited before, same ranking and method as [the second](7-exam.md): refuser on, new profile for each,
one reload. The machine appeared in the **United States**.

**Aim not reached:** 68 of 75 refusable banners refused (91%; the aim was 95%). **0 wrong presses by the refuser**, no Accept pressed.
One wrong press by an upstream rule, on a wall (below).

| 150 sites | |
|---|---|
| bot check or error page / unreachable | 22 / 4 |
| no cookie question seen | 42 |
| cookie question | 82 |
| of these: a wall (pay, subscribe or register) | 3 |
| of these: only "OK" or nothing to choose, left alone | 4 |
| of these: can be refused | 75 |

| Refusable | Refused | Not |
|---|---|---|
| a rule matched | 53 | 2 |
| no rule: the refuser | 15 | 5 |
| **together** | **68 (91%)** | **7** |

The seven:

- 2 boxes with settings were not taken for cookie boxes, 1 was taken for something else (a word about contracts in it)
- 1 "necessary only" button with broken letters, because the site sends the wrong character set
- 1 where "reject" in the settings was pressed twice and the box stayed
- 1 where a rule pressed beside the button, although the box offers "continue without accepting"
- 1 where a rule saved the choice with marketing off, but the site keeps grouped statistics always on, so it was shown as failed (counting this
  one gives 69 of 75, 92%)

Walls: one left alone. On one the only refusal is "reject and register": **an upstream rule pressed it, again and again**, and the page ended at
the login form. On one a rule said "refused" on the first visit, and the wall showed on the second.

One notice with nothing to refuse was shown as "failed" although nothing had to be done.

No site in this exam was shown as failed because of the consent string mix-up found on another site before it.

## Before the exam

- The six misses of the second exam: 3 refused now. 1 is refused but still shown as failed, 1 opens its settings under a holiday pop-up and is not
  refused, 1 has no save button but "I accept" and is left alone. The two older ones where a rule failed are refused as well.
- 18 sites with an upstream rule that only hides a box, refuser off (192cdaf): the box gone on all 18, nothing else hidden, the page scrolls as without
  the extension. The grey layer reported in the second exam is gone, with the refuser on and off.
