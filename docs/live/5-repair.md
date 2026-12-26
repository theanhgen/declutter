# Repair line: 30 past problems again (b49d4fb)

26 December 2026. 30 problems from the public history and 8 spares, chosen by somebody other than the builder. The program removed
each known fix from its own copy and had to find a working one again. The machine appeared in the **United States**.

**Not passed.** Needed: at least 27 of 30 fixed and no wrong fix marked "proven".

16 of the 38 count neither way: the known fix could not work from here either (10 bot check or error page, 5 no banner shown,
1 banner changed since). With all spares used, 22 cases are left.

| Result | Cases |
|---|---|
| fixed and proven | 8 of 22 |
| a rule was made, but not proven: a person has to look | 8 |
| no rule | 6 |
| **wrong fix marked "proven"** | **0** |

- Proven: www.dockhouse.cz, browser-use.com, www.energyson.fr, www.3queens.cz, www.mcdonalds.cz, tickets.sagradafamilia.org,
  autogo.cz, www.noctua.at. Six stored the same as the known fix; www.mcdonalds.cz and www.noctua.at were judged from the pictures.
- Made, not proven: alfabet.coffee, www.interactivebrokers.com, sso.t-mobile.cz, www.bruxx.cz, www.kalkulator.cz, gpuwerk.com,
  www.supermesteri.ro, www.kudyznudy.cz.
- No rule: dchic.vn, www.mocomuseum.com, www.ovocnysvetozor.cz, portalprazana.cz, www.theverge.com, vilgain.cz.
- Counted neither way: eu.louisvuitton.com, www.skyscanner.cz, www.perplexity.ai, www.moebelix.cz, www.megapixel.cz, www.sephora.cz,
  www.ticketswap.com, claude.ai, www.slevomat.cz, www.svet-svitidel.cz (bot check or error page); kudykvolbam.iprpraha.cz, www.microsoft.com,
  mobile.rotana.com, www.archa-plus.cz, openrouter.ai (no banner); www.siko.cz (banner changed; the new fix looked right).
- Time per case: median 0.9 minutes, longest 2.3 (limit 60).

Why not:

- a real refusal was not accepted as one: "analytics=0" or a granted *necessary* function was read as a stored yes
- a tracker started although the site had stored a refusal, so the line would not call it proven
- the refuse button was on the page but was not certain enough
- a refusal that sits only in the settings was reported as "nothing to refuse"
- robot checks without the usual words were taken for "no banner" (3 of the 10)
