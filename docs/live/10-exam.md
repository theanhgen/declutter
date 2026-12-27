# General refuser: fourth exam on new sites (f2753e0)

27 December 2026. 150 sites not visited before, same ranking and method as [the third](9-exam.md), more of them from the countries with the
fewest cookie banners so far. Refuser on, new profile for each, one reload. The machine appeared in the **United States**.

**Just short of the aim:** 62 of 66 refusable banners refused (94%; the aim was 95%). **0 wrong presses by the refuser**, no Accept pressed.
One wrong press by an upstream rule, on a pay wall.

| 150 sites | |
|---|---|
| bot check or error page / unreachable | 22 / 3 |
| no cookie question seen | 53 |
| cookie question | 72 |
| of these: pay wall | 2 |
| of these: only "OK" or nothing to choose, left alone | 4 |
| of these: can be refused | 66 |

| Refusable | Refused | Not |
|---|---|---|
| a rule matched | 47 | 1 |
| no rule: the refuser | 15 | 3 |
| **together** | **62 (94%)** | **4** |

The four:

- 1 plain bar with "I do not agree", not taken for a cookie box
- 1 box that talks about data and partners and hardly about cookies, not taken for one; whether its details really hold a refusal was not checked
- 1 refused with the right button, but shown as failed because of a consent signal of the page (counting this one gives 63 of 66, 95%)
- 1 **wrongly called a wall** (below)

## Sites called "wall" (the guard is new)

- 1 rightly, left alone.
- 2 wrongly: an ordinary cookie box with switches and "accept selected", which could have been refused; and a newsletter pop-up with a discount, which
  has nothing to do with cookies.
- 1 missed: a pay wall whose refuse button carries the name of a paid subscription. An upstream rule pressed it and the subscription offer opened.

The refusals of the refuser that went through settings or a save button were checked in what the sites stored: all of them had the optional groups off
where that could be read.
