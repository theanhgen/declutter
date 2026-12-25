# leave: how it is built

The code is public: branch `claude/leave` of `theanhgen/declutter` (owner, 25 December 2026). The owner's approval is needed for any
guide page, mail, store upload or legal request.

| Part | File |
|---|---|
| Engine: file steps, or finding the way by meaning | `extension/run/engine.js` |
| What a label or sentence means, 24 languages | `extension/lib/words.js`, `data/words.json` |
| Gate for service files | `extension/lib/validate.js` |
| Looks and presses inside the page | `extension/page/page.js` |
| Window that asks | `extension/run/` |
| Exit file, deadlines | `extension/lib/store.js`, `dates.js` |
| Rules of law with sources | `extension/lib/rules.js` |
| Letters | `data/letters/letters.txt`, `extension/lib/letters.js` |
| Made-up services | `test/fake/` |

Decisions
- **The question is asked in our own window**, not in the page: a page can't see, cover or press it. Presses must be `isTrusted`.
- **Labels beat data.** `verdict()` runs on the live button before every press. "never" wins over any service file. Every form or
  script button needs the person, also "Continue": some sites end or accept with it. Only a flow verified in the last 90 days
  may skip the question, only with `final: false`, and never if the words themselves end something.
- **Looked at, then pressed, in one go.** The button's fingerprint (words, form, address, ticked boxes) is compared at the moment
  of the press. Different = nothing is pressed.
- **Proof must be new.** A statement that was on the page before the press, a question, or an "if/when/not" sentence doesn't count.
  Pressed but no statement = `unsure`, which is not done.
- **Service files are data** (declutter D8). No regular expressions, no code, no other hosts, a press must name its words.
- **`verified: false`** until someone saw the flow work on the live site and wrote who, when, where. Drafts hold no steps.
- **Permission per site**, asked by the browser at the start. No site access at install.
- Pictures need the toolbar press (`activeTab`) in store builds; if refused, the exit file says so and offers "add a picture".

Service file: `schema, id, version, name, hosts, home, sources[], verified, flows.{cancel,withdraw,delete}.steps[]`.
Steps: `goto, signin, find, click, decline, fill, choose, user, read, already, confirm, check`. A flow must have a `confirm`.

Known limits: no work inside frames or closed shadow roots; sites that ignore script clicks need the person's own press; short words
can mean different things in a language we don't detect; letters and words were not read by native speakers; law texts were not opened.
