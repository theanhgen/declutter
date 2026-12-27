# Repair line: fourth exam, 80 sites with their rules taken out (21257c8)

27 December 2026. **Not user reports**: sites that a rule serves today, chosen by somebody other than the builder. Same method as
[the third](11-repair.md): the rule was switched off in the program's own copy, autoconsent's test files and the coverage list were not there, and the
program had to find a working rule again. The machine appeared in the **United States**. Fair case: the known rule itself refuses from here in the
same hours. New: every fair case also went through the proof with its known rule.

**Not passed.** Needed: at least 90% of the fair cases fixed and proven, and no wrong fix called proven.

| | |
|---|---|
| fair cases (of 80; the 25 spares were not needed) | 61 |
| **fixed and proven** | **22 of 61 (36%)** |
| **wrong fix called proven** | **0** |
| right, "refused, the site still sends data" | 1 |
| a rule made, the right button, but no proof | 30 |
| a rule made, but not enough | 2 |
| no rule | 6 |

With the right ones counted that lack only the proof, **53 of 61 (87%)** were repaired (the third exam: 74%). No case took longer than 2.2 minutes.

Every proven fix was read by hand: the button, what the site stored after a refusal and after an accept, and the picture. In all of them every optional
group is off.

Proven: www.nito.no, www.praca.pl, www.urvaerket.dk, www.tlc-direct.co.uk, www.idoctors.it, www.gcz.ch, www.somerset.gov.uk, www.swisstransfer.com,
www.su.dk, www.wu.ac.at, auctionet.com, dirmakmakina.com, www.oth-regensburg.de, www.bosch-professional.com, www.lamoncloa.gob.es, www.uwv.nl,
www.barbican.org.uk, www.sram.com, www.blitzrechner.de, www.rnoh.nhs.uk, www.unive.it, www.tallink.com. Refused, still sends data: oslosportslager.no.

## The ceiling

The known rules refuse on all 61. Through the same proof **22 pass** (21 of the 22 above and www.usherbrooke.ca), 2 more pass but the site still sends
data, and 37 fail. www.barbican.org.uk is proven with the new rule and not with the known one, which answers without a click. So with this proof
**23 of 61 (38%)** can be proven, whatever rule is found. The program reached 22 of these 23: what holds it back is the proof, not the finding.

## Right button, no proof (30)

- **Something harmless is read as a group that stays on (13)**: the necessary group itself or a mark that an answer was given. www.iconicoffices.com
  (`ess = 1`), www.netbeat.de (`checkRequired = true`), dab-lejerbo.dk (the necessary category), www.scb.se (`harsvarat = 1`, "has answered"),
  www.citizensadvice.org.uk (`cookie_preference_set = 2`), pkw.gov.pl (`cookiepolicyinfo_new = true`), ubuntu.com (`_cookies_set_offline`),
  ikalender.org (a list that says which group each Google setting belongs to), swedishstockings.com (`preferences = 7` beside `status = deny`),
  www.kibek.de (a setting of a YouTube player), www.alz.org (a donation tool's cookie), www.biosagenda.nl (`SA = 1`), www.astonmartin.com (a value in
  the American token). Next to ten of these the site stored a plain no.
- **A yes read where none was given (8)**: lists of what the site offers (www.rodakorset.se `availableConsents`, www.plastikovy-model.cz
  `AvailableServices`); Usercentrics' message about the first page load (www.specialized.com, www.wago.com); a message whose address holds the word
  "accept" while every group in it is false (svenska.yle.fi); `consent = true` beside `clickedButton = decline` (www.trauer.de); an address in a
  measuring tool's own record (www.gaf.com); an event that lists purposes (www.logos.com).
- **Nothing stored that can be read (6)**: www.compricer.se, www.poderjudicial.es, www.csu-landtag.de, www.lund.se, abetterrouteplanner.com,
  positivepsychology.com. On the last one a real bot check stood in front of the site after the reload. On abetterrouteplanner.com the program also
  reported "a bot check without words", **wrongly**: the picture shows the site, a map with few words.
- Others (3): www.dack365.se (a recording service starts after the refusal, although the site was told no), www.spareka.fr (its accept did not close
  the banner, so there was nothing to compare), www.snb.ch (the page counted as locked; the known rule gives the same).

## Not repaired (8)

- No rule (6): www.vantilburgonline.nl, www.eplaque.fr ("tout refuser" was seen, but not trusted), www.usherbrooke.ca (settings not read with
  certainty), baumarkt-xxl.de (the refusal is the word "hier" in a sentence), www.yogurtland.com (only "accept" is on the first screen),
  www.quantamagazine.org (no refusal recognised).
- Not enough (2): www.ing.de (the rule never answered; the banner stayed), www.unlv.edu (right button, but the banner came back on the next load; with
  the known rule it does so too).

## Not counted (19)

Blocked or unreachable from here (10), no banner or no refusal by the known rule (5), only closed instead of refused (1, wearpact.com), a different rule
serves the site now (2: www.dtv.de, alpha-heidelberg.de), the known rule failed (1, www.lantmateriet.se).
