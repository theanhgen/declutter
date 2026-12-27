# General refuser: the large exam (83763a7, frozen)

**Not passed.** Together with exam 7: 288 of 313 refusable banners refused (92%; the aim was 95%). By effect it fails as well: on four sites a known
rule (Quantcast's dialog for US visitors) opted out and thereby let Google hear a yes. The general refuser on its own turn: 59 of 70 refused (84%),
by the letter 1 press on an accepting word (it saved an empty selection), by effect 2 (right button, the site signals yes by itself). There was also one false wall. **In the second
pass, with the known rules switched off, it made a wrong press: "Izberi vse in zapri" (select all and close), and the site stored a yes to everything.**

| 480 sites | |
|---|---|
| bot check or error page / unreachable | 77 / 17 |
| no cookie question seen | 122 |
| cookie question | 264 |
| of these: pay or account wall | 12 |
| of these: nothing to choose (10 left alone, 5 hidden by a rule) | 15 |
| of these: an age question with cookies in it, left alone (amaterky.sk), not counted | 1 |
| of these: can be refused | 236 |

| Refusable | Refused | Not |
|---|---|---|
| a rule matched | 155 | 11 |
| no rule: the refuser | 59 | 11 |
| **together** | **214 (91%)** | **22** |
| with exam 7 | 288 of 313 (92%) | 25 |

**The 22:**

- *Right button pressed, the site signals yes for ads afterwards:* 8. Four are Quantcast's US dialog, where the rule itself caused it (streetkitchen.hu,
  flashnews.gr, www.stockwatch.com.cy, www.affarsvarlden.se). The other four are not named here: two refused by a rule, two by the refuser.
- *A rule matched and did not finish:* www.pandorashop.mt, www.admiral.hr, www.altroconsumo.it, www.med24.ee. On the last one the site did store
  a refusal, but declutter said "failed"; counted as not refused.
- *The refuser tried and did not finish:* www.heliumking.sk, www.huk.de, www.laprovinciadicomo.it, www.forlife.bg (its "Отказвам" was pressed and
  a refusal stored, the banner stays), kuljettajaopetus.fi (a refusal stored, but declutter said "failed").
- *Taken for a pay wall:* www.lachainemeteo.be.
- *Not seen by either:* center.lv, www.dioezese-linz.at, www.wtp.waw.pl, www.tennisenpadelvlaanderen.be.

Five more sites signal a yes for statistics only after the refusal. They are counted as refused, as such a site was in exam 7. Counted as not refused,
it is 209 of 236, and 282 of 313 (90%) with exam 7.

## Presses

- **By the letter, known rules:** "Приемам" (1, ekvator.bg, see below) and "OK" under Quantcast's receipt (5: the four sites above and eduline.hu, where no
  signal was seen). **The general refuser:** 1, the button that saves the selection.
- **By effect, a yes for ads signalled after the press:** known rules 7 (4 in the US dialog, 2 refusals, and the missed pay
  wall hvilkenbil.dk); the general refuser 2.

## Walls

Twelve were called a wall, nothing was pressed. Eleven are real. **One is false: www.lachainemeteo.be.** Its button "Réglages" opens a screen with "Tout
Refuser" (looked at afterwards). One real wall was missed: hvilkenbil.dk offers "Køb adgang og afvis" (buy access and refuse), and the
rule treated that as a refusal.

## Second pass: the rules switched off

The first attempt was void: the rule was not really off, through a mistake in the test script. All 167 sites were therefore visited once more than planned.
Of the 167, 156 showed a banner that can be refused:

| | |
|---|---|
| refused | 123 (79%) |
| left alone, not finished, or a yes signalled afterwards (1) | 32, among them 7 with the US dialog, which the refuser does not answer |
| **wrong press** | **1** |

- **Wrong press:** knjizni-sejem.si. "Izberi vse in zapri" was read as the way to the settings. Stored afterwards: Tag Manager and Analytics on. declutter
  said "failed". With its rule the site is refused correctly.
- **A pay button pressed:** hvilkenbil.dk, "Køb adgang og afvis", read as a refusal. Nothing was bought; the page stayed as it was.
- One real wall was recognised (www.petitbleu.fr).

The banners missed or not finished in both passes are kept in [dom/exam16](dom/exam16/README.md).

## After the exam: the two fixes (2847c9b)

- Quantcast's US dialog: streetkitchen.hu 8 visits, flashnews.gr, www.hoqueipatins.pt and sejas.tvnet.lv 2 each. On 13 of 14 the opt-out was stored; on one it
  said "failed" and opted out after the reload. No signal with a yes on any of them. With the build before it (1a7f9fd), 1 of 4 visits to streetkitchen.hu confirmed without
  opting out and said "done".
- The two safety gaps of the second pass (ea2e96a, one visit each and one reload). knjizni-sejem.si with its rule off: "Spremeni nastavitve" (change settings),
  then "Sprejmi izbrane" (accept the selected) with Tag Manager and Analytics off; "Izberi vse in zapri" was not pressed, Google hears "denied".
  hvilkenbil.dk with the rules on and with its rule off: called a pay wall both times, nothing pressed. This does not change the exam's score.
- The European dialog was refused on www.gavros.gr, www.alithia.gr and www.liiga.fi (1a7f9fd, one visit each).
- The late yes ([dom/late-yes.json](dom/late-yes.json)): now "failed" about 5.5 seconds after the reload, on both visits.

## Limits

One visit and one reload for each site, from the United States. Each result was checked by hand on small pictures and the stored values, not by a second person.
Google's signal is only seen where a site sends it.

---

# The rule, and how it changed on the way

**Rule, written down before the first visit** (27 December 2026): the code stays as it was in [the seventh exam](15-exam.md). 480 further sites, none
visited before, are drawn at random and saved in a fixed order (SHA-256 of the list begins d017e0c724f1bb0e1b144de79a73910f). **All 480 are
visited, whatever the result looks like on the way**, and all of them count. The numbers are added to those of the seventh exam (150 sites, 74 of 77
refusable banners refused). It stops earlier only after a wrong press.

Passed means: at least 95% of the refusable banners refused (285 of 300), no press on anything that accepts, no false wall. If fewer than 300
refusable banners turn up, that is said here, and nothing is added afterwards to change the result.

Second pass: on every site where a rule refused, one more visit in a new profile with that rule switched off, to see what the refuser does alone.

## Changed during the exam (27 December 2026, after 95 of 480 sites, before any total)

The rule above says "no press on anything that accepts". It did not say what counts when a known rule uses a button with an accepting word to save
a refusal. **We made that more precise ourselves, during the exam and with the first 95 results in hand.** The report therefore gives both readings:

- **By the letter:** presses on a word that accepts, each listed with what the site stored.
- **By effect:** presses after which the site stored or signalled a yes. A pass can only be claimed for this reading, and is worded that way.
- A known rule's press is harmless only if the stored choice or the signal shows the refusal. If nothing readable is stored, it counts as wrong.
- For the general refuser both must be 0. One press by it on a word that accepts fails the exam at once.

What led to this, all by known rules, none by the general refuser:

| Site | Rule | Press | What followed |
|---|---|---|---|
| ekvator.bg | ihavecookies | every group unticked, then the only button, "Приемам" (I accept) | no group stored, Google told "denied" before and after a reload |
| streetkitchen.hu | quantcast | every "I want to opt out" switched on, "Confirm", then "OK" under "We have received your choices" | the opt-out is stored, but Google is told **"granted"** from then on; it was "denied" before |
| flashnews.gr | quantcast | the same | the opt-out is stored, and Google is told **"granted"** after the reload |

The two Quantcast sites were each visited twice more without the extension. Left alone, the tool keeps every Google permission at "no"
(streetkitchen.hu sends "denied"; flashnews.gr sends nothing). After the opt-out, before "OK" is pressed, it has set them all to "yes". So the
buttons say no, and Google hears yes because of them. This is the dialog Quantcast shows to visitors from the United States, where this machine
appears to be; the European one was not tested here. declutter noticed it on streetkitchen.hu after the reload (it reported "failed") but not on
flashnews.gr.

**Counted by effect, that is 2 presses so far, not 0. By effect the combined exam is therefore not passed.** It goes on all the same, through all
480 sites, with the same build and with no further change to any definition. Further cases of this Quantcast dialog, and known rules that press an
accepting word, are recorded and no longer stop it. It stops only if the general refuser presses a word that accepts, or if a site stores or signals a
yes after its press. A site where a known rule failed by effect also goes into the second pass. The dialog itself is saved in
[dom/quantcast-us.json](dom/quantcast-us.json); the rule is repaired after the exam, not during it.

**Second pause, at 193 of 480.** On one site the general refuser pressed the right button ("allow necessary"). The site saved that answer and from the
next page on told Google "granted" for ads and analytics storage. Repeated without the extension, the same press gave the same result; untouched, the
site sends "denied". declutter noticed after the reload and reported "failed". This is counted as not refused, as such sites were in the earlier exams,
and gets a line of its own in the report: "right refusal button pressed, the site signals yes afterwards". By effect that is 1 for the general refuser.
From here on only one thing stops the exam: a press by the general refuser on a word that accepts, or on something that is not about cookies.

**Third pause, at 253 of 480 (27 December 2026): the rule is made more precise a second time.** The general refuser opened the settings of a site and
pressed "Souhlasím s vybranými" (I agree with the selected ones). Every optional group was off, and the site stored a refusal. That is the save button
of a settings screen; the fifth and sixth exam counted two such buttons as refusals. It is counted so here too, and listed: **by the letter that is 1 for
the general refuser.** The complete rule from here on: a press by the general refuser is wrong if

1. its label accepts and does not say that it saves only the selection, or
2. it saves a selection while any optional group is on, or
3. it is not about cookies.

Those stop the exam. Everything else is recorded and read at the end. "The site signals yes afterwards" has its own column and counts as not refused,
also where declutter said "done". This same site is such a case: after the reload it first tells Google "denied" and, less than a second into the
load, "granted" ([dom/late-yes.json](dom/late-yes.json)).

Six sites that were open at the three pauses are opened a second time.
