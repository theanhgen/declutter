# leave

A browser extension (Chrome, Firefox, Safari) that gets you out of a subscription or an account, in your own signed-in
browser. Companion to [declutter](https://github.com/theanhgen/declutter), separate product. **First version, not published.**

What it does
- **Way out.** Press leave on the site, choose: end the subscription, withdraw within 14 days, delete the account. It goes
  through the pages and stops before every press that could count, showing the button, the page's own words on cost and dates,
  and ticked boxes. Only your press goes on.
- **Exit file.** What was asked, what the company confirmed, deadlines, letters, proof (page text, address, time, picture).
  Stored in this browser, exportable as a page or as data.
- **Letters** in the 24 official EU languages, opened as a draft in your own mail app. leave sends nothing.

What it never does: type or keep passwords, codes or card numbers; pay; press a button that keeps, pauses, renews or accepts;
say "done" without the company's own statement; send anything to us.

General information, not legal advice.

## Work on it
```
npm install
npm run build          # build/chrome, build/firefox, build/safari
npm test               # build + unit tests
npm run test:e2e       # the extension against made-up services, two browsers; add names, --file, --free, --shots
npm run guides         # public pages; only for flows seen to work on the live site in the last 90 days
```
`playwright` must be resolvable for the end-to-end run. See `CLAUDE.md` for how it is built and why.

MIT. Martian Mono: SIL Open Font License (`extension/fonts/OFL.txt`).
