# Accept on real sites, 2026-12-25

Machine appears in the **US** (Cloudflare: loc=US), browser languages cs-CZ. Many sites show no banner to US visitors.
Script: `test/accept-live.mjs`. Screenshots (loaded, answered, reloaded) of all 29 sites looked at by hand.

| Round | Result |
|---|---|
| Accept, this branch | 27 of 29 by the script; 29 of 29 accepted, banner gone, still gone after a reload, text true |
| Refuse, this branch | 26 of 29 by the script; the other 3 refused through the page's own function, which the script cannot see (one checked in the site's cookies) |
| Accept, origin/main | 0 of 29: no accept button pressed anywhere; 28 said "cookies accepted", with the banner still on screen on 24 of those; 1 (Blocksy) said nothing |

The two the script counts against accept: www.gov.uk and www.talkabroad.com are pressed again on every page load.

Sites, one rule each: allcitynetwork.com (Termly), www.phaseone.com (Cookie Information), www.celemony.com
(cookieconsent2-legacy), www.cometafondo.it (cookieyes-legacy), www.kesselheld.de (borlabs), nothing.tech (didomi),
targetjobs.co.uk (cookiefirst), www.sbid.org (cookie-law-info), www.birmingham.gov.uk (civic), shorthand.com (cookiehub),
www.northumberland.gov.uk (silktide), www.davidbowie.com (squarespace), www.uni-kassel.de (cookie-notice-checkboxes),
www.windowspower.de (real-cookie-banner), www.bes.co.uk (cookie-script), www.gwr.com (TrustArc-newcm), www.overleaf.com,
klexikon.zum.de (mediawiki), playground.cookieconsent.orestbida.com (cookieconsent3), lingvanex.com (tarteaucitron deny),
www.gov.uk, samfirstrecords.com (Blocksy), stoffkontor.eu (shopware), kulturnews.de (Moove), www.hancockwhitney.com
(hubspot), www.marinbikes.com (avada), docs.lightburnsoftware.com (mkdocs), www.hella.com (piwik-pro),
www.talkabroad.com (webflow).

## The two corrected rules

- **Blocksy:** the correction never ran. Upstream's rule looks for a stylesheet id that none of 9 live sites has. New rule
  `data/rules-cz/blocksy.json`: accepted on 3 of 3 sites, refused on the one tried.
- **Substack:** no banner for US visitors (`showCookieBanner: false` in the page), so **not proven live**. With that flag switched on in the
  test browser on www.marketingideas.com: "Accept" pressed, banner gone, gone after a reload; refusing works too.

## Fixed on this branch

- cookieconsent3: accepted, but called "not accepted" when pressed before the banner showed.
- tarteaucitron deny: pressed too early to have an effect; now waits half a second.
- gov.uk: the "You have accepted" message is closed too, so the text is right.

After the first group of fixes: 1145 of 1145 rules on made-up pages, 16 of 16 slow-banner cases. Unit tests 99 of 99 after all.

## Not fixed

- www.gov.uk: the rule sees the banner before the page hides it, so it is pressed on every page. The third page within a
  minute says "banner not accepted", which is not true (cookies say accepted). The loop guard needs a decision.
- www.talkabroad.com (webflow): the settings are opened and accepted again on every page load.
- www.hm.edu (ccm19): the press has no effect, repeated presses neither. declutter says so truthfully.
- www.commerzbank.de, hu-manity.co: banner on screen, no rule matches.

Tried and not usable: newsweb.pl (unreachable), www.rover.com and www.weathertech.com (Cloudflare bot check on the first
visit), stackoverflow.com (US banner has no accept button); no rule matched on the first load at the rest, mostly no
banner for the US: www.geogebra.org, www.shawbrook.co.uk, www.shopify.com, wamu.org, bloodpressureok.com, www.hetzner.com,
www.raspberrypi.com, www.opera.com, finsweet.com, accelerawp.com.
