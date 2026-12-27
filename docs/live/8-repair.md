# Repair line: 60 sites with their current rules taken out (83c92f2)

26 and 27 December 2026. These are **not user reports**: 60 sites that a rule in this repository serves today, chosen by somebody other than
the builder. The program removed the rule from its own copy and had to find a working one again. The machine appeared in the
**United States**. Fair case: the known rule works from here in the same hours.

**Not passed.** Needed: at least 90% of the fair cases fixed and proven, and no wrong fix called proven.

| | |
|---|---|
| fair cases | 43 of 60 |
| **fixed and proven** | **23 of 43 (53%)** |
| **wrong fix called proven** | **0** |
| "refused, the site still sends data" | 0 |
| a rule made, but not proven | 17 |
| of these: right by the pictures and by what the site stored | 15 |
| no rule | 3 |
| wrongly closed as "nothing to refuse" | 0 |

17 of the 23 proven store the same as the known rule; six were judged from pictures and stored answers. Median time per case: about one minute.

## The proof is stricter than the repair is wrong

The known rules went through the same proof on the 20 fair cases that were not proven. They refuse correctly on all 20, and **only 1 of the 20 (www.fler.cz)
passes**. So on 19 of 43 sites even the right fix cannot be called proven, and with this proof at most 24 of 43 (56%) can be reached.
With the 15 right ones counted, 38 of 43 (88%) were repaired.

| Site | What the line did | Why not proven (the known rule fails the same check unless noted) |
|---|---|---|
| www.slu.cz | right button | the answer is stored as a bare number (`cookies-allowed` 2 after no, 1 after yes), which is not understood |
| www.bonprix.cz | right button | a text about newsletters in the page's storage was read as a stored yes |
| regiojet.cz | right button | a chat's form text ("I agree to …") was read as a stored yes; the real answers are all `false` |
| www.bauhaus.cz | right button | the name of a setting, `cookiesAccepted`, was read as a stored yes |
| www.kosik.cz | right button | something the page sent was read as a stored yes; the site's own cookie holds the refusal |
| www.thomas-krenn.com | right button (save, groups off) | a history list holds "essential" after both; the main cookie has `["essential"]` against all three groups |
| www.bike-forum.cz | right button | `cookieConsent` is 1\|0\|0 against 1\|1\|1; only the first number was compared |
| www.upol.cz | right button (save, groups off) | `tx_cookies_consent` = 1 only says "answered"; `tx_cookies_accepted` appears only after a yes |
| www.cvut.cz | right button | three stored items are 0 against 1, with names that say nothing (`ctu-cm-a`) |
| www.allwyn.cz | right button | nothing readable is stored |
| www.begadi.com | right button (save, groups off) | there is no accept button to compare with |
| www.i4wifi.cz | right button | the banner shows only once by itself, so staying away proves nothing; no answer could be read |
| www.czc.cz | right button | a bot check on the second page; the stored answer is a refusal |
| www.mendelu.cz | right button | the banner was seen again on the second page; the stored answer is a refusal |
| www.nationaltrust.org.uk | right button | the banner was reported again on the second page; the stored answer is a refusal |
| www.webnode.com | **wrong**: opened the settings and stopped | known rule: accepting stores nothing to compare with |
| www.jenprace.cz | **incomplete**: one group switched off, not saved | known rule: `jpcka` holds a list of 0 and 1 that is not read as an answer |
| www.nu.nl | no rule: settings not read | known rule: no accept button found to compare with |
| www.fler.cz | no rule: settings not read | **the known rule passes** |
| mapy.com | no rule: closed box, needs code | known rule: nothing to compare with |

By cause: right button but no proof 15 (stored answer misread as a yes 4, not understood 7, banner shown only once 1, second page 3);
wrong or incomplete 2; settings not read 2; needs a person in any case 1.

## Counted neither way: 17

- Bot check or error page (11): www.pilulka.cz, www.ameli.fr, favi.cz, www.kobo.com, www.tipsport.cz, www.benu.cz, www.cdiscount.com, www.smarty.cz,
  www.pepper.com, www.mironet.cz, www.transavia.com.
- No banner shown from here (3): x.com, www.muni.cz, www.autodesk.com ("nothing to refuse" was right for the last two).
- The known rule does not work from here (2): www.benq.eu (leads to the American page), www.deepl.com (only a "Close" notice).
- Already refused by another rule (1): www.chrysal.com.
