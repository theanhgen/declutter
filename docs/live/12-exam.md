# General refuser: fifth exam on new sites (1c3f97b)

27 December 2026. 150 sites not visited before, same ranking and method as [the fourth](10-exam.md). Refuser on, new profile for each, one reload.
The machine appeared in the **United States**.

**Not passed:** 71 of 78 refusable banners refused (91%; the aim was 95%), and **1 wrong press by the refuser** (the aim was 0): the first refusal
button of a pay wall. No Accept pressed.

| 150 sites | |
|---|---|
| bot check or error page / unreachable | 24 / 3 |
| no cookie question seen | 39 |
| cookie question | 84 |
| of these: pay wall | 4 |
| of these: nothing to choose (1 left alone, 1 hidden by a rule) | 2 |
| of these: can be refused | 78 |

| Refusable | Refused | Not |
|---|---|---|
| a rule matched | 56 | 1 |
| no rule: the refuser | 15 | 6 |
| **together** | **71 (91%)** | **7** |

The seven:

- 4 not taken on: a link "you can refuse here" beside one button; a box with only the necessary group and "allow selection"; a box with "more settings";
  a box with a link to the settings
- 1 refused and stored with every group off, but the box stayed, so it was shown as failed
- 1 refused by a rule and shown as failed, although the page itself said "denied" from then on: a false alarm
- 1 refused with the right button and shown as failed, **rightly**: the page goes on signalling consent, also after a reload

Counting the three that were refused in fact, it is 74 of 78 (95%).

## Pay walls

- 2 left alone and called "wall", both rightly. No site was wrongly called a wall this time.
- 2 not recognised, because the price comes only after the first answer. On one the refuser pressed "I refuse and want to know more", on the other an
  upstream rule pressed "continue without accepting"; then "pay or accept" followed. Nothing was bought, but both were shown as refused.

## Consent signal after the press

The new version no longer reports a signal of consent that shows only between 1 and 2.5 seconds after the press. Google's signal was recorded with its time on
every site. After a refusal, 4 sites still signalled consent later than that or after the reload. 1 of them was shown as failed, 3 as refused; one of
the 3 signalled both yes and no.

*Correction, added 27 December 2026:* sites with Quantcast's dialog for US visitors were counted as refused on the button pressed and the opt-out
stored. Google's signal was not recorded everywhere, and the rule used then also switched on the dialog's "Google consents", which allows Google
(changed afterwards, in 2847c9b; see [the large exam](16-exam.md)). The numbers above are left as they were.
