# Europe, first sample, 2026-12-26

`node europe/run.mjs <cc> --limit=10 --try-drafts` for cz, de, fr, pl, it, es, nl, se. General refuser off, as the script does.
**US address**: 25 of 80 sites showed no banner, so this is not what a visitor in Europe gets.

| | cz | de | fr | pl | it | es | nl | se | all |
|---|---|---|---|---|---|---|---|---|---|
| refused | 3 | 3 | 3 | 6 | 5 | 5 | 5 | 6 | **36** |
| missed | 2 | 1 | 1 | 1 | 0 | 2 | 2 | 0 | 9 |
| hidden only | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| wall | 0 | 0 | 0 | 0 | 1 | 1 | 0 | 0 | 2 |
| no banner | 4 | 4 | 5 | 2 | 3 | 2 | 2 | 3 | 25 |
| blocked, unreachable | 0 | 2 | 1 | 1 | 1 | 0 | 1 | 1 | 7 |

Refused: 36 of 48 sites with a banner (75%). Two misses are really pay-or-agree walls (login.kleinanzeigen.de,
www.diariodesevilla.es); without the four walls it is 36 of 44 (82%). The samples are small: ten sites a country.

Misses, from the screenshots:
- no rule fits: 4 (www.jcted.cz, www.service-public.gouv.fr, www.gall.nl, www.lijstje.nl); on www.portalosk.pl the settings layer is open
- no refuse button on the first layer: grapp.spravazeleznic.cz
- refused, and then the site asks again, "register or accept": www.divinity.es (declutter says refused, which is so, but the page stays shut)

Drafts: 6 written, 3 worked (www.service-public.gouv.fr, www.gall.nl, www.lijstje.nl). Of the other 3, two were for walls and one pressed without effect.

Fixed: a button "Rechazar y pagar" (reject and pay) counted as a refusal, so the wall got a draft, and trying it pressed that
button once on www.diariodesevilla.es (nothing was filled in or bought). It now counts as a pay button.
Still open: login.kleinanzeigen.de is a wall whose pay button only says "Mehr erfahren".

Also found: www.gov.uk said "not refused" from the second page on, with the default settings, on origin/main as well. The banner
stays in the page, hidden, and upstream's rule does not look whether it shows. Own rule `data/rules-cz/gov.uk.json`; two pages each
checked on www.gov.uk and data.gov.uk, refusing and accepting.
