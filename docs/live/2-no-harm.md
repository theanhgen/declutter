# No harm: live suites, 2026-12-26 (US address)

First on claude/all-jobs of 25 December plus the part 1 fixes; five suites repeated after merging the all-jobs of 26 December
(marked *). Every suite with a failure was also run on origin/main.

| Suite | This branch | origin/main | Failures |
|---|---|---|---|
| e2e* | 17 of 19 | 17 of 19, same two | bazos.cz shows no banner here; alza.cz shows a bot check |
| walls* | 14 of 15 | 13 of 15 | idnes.cz (Mafra), see below |
| features* | 16 of 19 | 16 of 19, same three | all three are the missing bazos.cz banner |
| categories* | 6 of 6 | not run | |
| remote-data* | 3 of 3 | not run | |
| mobile | 9 of 10 | 9 of 10, same one | alza.cz bot check |
| dates | 1 of 3 | 1 of 3, same two | YouTube sent this machine to its "sorry" page; so the full-load dates are **not tested** |
| posts | 10 of 10 | not run | |
| playables | 11 of 11 | not run | |

No fault of ours found. In the first e2e run three YouTube checks failed too, two of them on the "sorry" page; all passed in the repeat.

**idnes.cz, on both versions:** the wall is opened, but accepting often leaves the browser on `/nastaveni-souhlasu`. "auto" failed in
all 3 runs, "manual" in 2 of 3. So it is not new; whether it also happens from Czechia is not known. Worth a check there.
