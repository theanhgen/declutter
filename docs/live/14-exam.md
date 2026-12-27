# General refuser: sixth exam on new sites (3056b1b)

27 December 2026. 150 sites not visited before, same ranking and method as [the fifth](12-exam.md). Refuser on, new profile for each, one reload.
The machine appeared in the **United States**.

**Not passed:** 64 of 69 refusable banners refused (93%; the aim was 95%), and **1 false wall** (the aim was 0). **0 wrong presses**, no Accept
pressed.

| 150 sites | |
|---|---|
| bot check or error page / unreachable | 28 / 2 |
| no cookie question seen | 44 |
| cookie question | 76 |
| of these: pay wall | 4 |
| of these: nothing to choose (1 left alone, 2 hidden by a rule) | 3 |
| of these: can be refused | 69 |

| Refusable | Refused | Not |
|---|---|---|
| a rule matched | 50 | 0 |
| no rule: the refuser | 14 | 5 |
| **together** | **64 (93%)** | **5** |

The five:

- ecipele.hr, **the false wall**: "Pristanak" (consent) and "Promijeni postavke" (change settings), nothing about paying. The box itself was read right
  (score 11, settings found), but the shop's fixed page header (menu, "Tenisice do 100 €", newsletter, "MODIVOclub GOLD") was read as a wall, and
  one wall anywhere stops everything. "Pristanak" was not known as an accept.
- www.stockmann.ee: one "Keeldu" (refuse) per group and "Kinnita kõik" (confirm all) under them. The refuser pressed the first "Keeldu" twice and
  stopped. The box stayed, shown as failed.
- www.eko.com.cy: the settings opened, two groups ticked, and the only button under them says "Αποδοχή" (accept). Nothing pressed there, shown as
  failed.
- www.gumelider.com.hr: **refused in fact, shown as failed**. "Nastavite pregledavati bez prihvaćanja" (go on without accepting) was pressed as the way
  to the settings; the banner went away, and the refuser waited for settings that never came.
- www.lemongym.lt: refused with the right button and every optional group stored as 0, shown as failed, **rightly**: the page goes on signalling
  consent, also after a reload.

Counting the two that were refused in fact, it is 66 of 69 (96%).

## Pay walls

4 real ones. 3 were called "wall" (www.ondacero.es, www.huffingtonpost.fr, www.mopo.de). On www.buienradar.be (premium or personal ads) nothing was
said and nothing pressed. No pay wall was pressed, and none was shown as refused.

## Consent signal after the press

Google's signal was recorded on every site. After a refusal, 4 sites still signalled consent after the reload: www.lemongym.lt (shown as failed), and
www.tipperarycrystal.ie, www.coolblue.nl and www.menzis.nl (shown as refused; the last two for statistics only, and www.tipperarycrystal.ie sent both
yes and no). No site was found that stores a yes whatever one chooses.

## Limits

One visit and one reload for each site. "Refused" rests on the picture after the press and after the reload and on what the site stored; where nothing
readable was stored (for example www.bergzeit.de, www.noefv.at, pecaplaza.hu), on the button and the pictures alone.
north.pl was refused, but blocked the machine on the reload.

*Correction, added 27 December 2026:* sites with Quantcast's dialog for US visitors were counted as refused on the button pressed and the opt-out
stored. Google's signal was not recorded everywhere, and the rule used then also switched on the dialog's "Google consents", which allows Google
(changed afterwards, in 2847c9b; see [the large exam](16-exam.md)). The numbers above are left as they were.
