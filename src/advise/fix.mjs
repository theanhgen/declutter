// A concrete way to mend each finding, for the consent tool and platform seen on the site.
const CATEGORY = { ad: 'marketing', analytics: 'analytics', marketing: 'marketing', social: 'marketing' };
const GOOGLE_TYPES = { ad: 'ad_storage, ad_user_data and ad_personalization', analytics: 'analytics_storage', marketing: 'ad_storage' };

// How each consent tool marks a script that must wait. The tag stays where it is; the tool switches it on after "yes".
const MARK = {
  Cookiebot: (c) => ({ attr: `type="text/plain" data-cookieconsent="${c === 'analytics' ? 'statistics' : 'marketing'}"` }),
  OneTrust: (c) => ({ attr: `type="text/plain" class="optanon-category-${c === 'analytics' ? 'C0002' : 'C0004'}"`, note: 'Check the category number in OneTrust: C0002 is usually performance, C0004 targeting.' }),
  Didomi: () => ({ attr: 'type="didomi/javascript" data-vendor="…"', note: 'Use the vendor name from the Didomi console.' }),
  Usercentrics: (c, p) => ({ attr: `type="text/plain" data-usercentrics="${p}"`, note: 'The name must match the service name in Usercentrics.' }),
  CookieYes: (c) => ({ attr: `type="text/plain" data-cookieyes="cookieyes-${c === 'analytics' ? 'analytics' : 'advertisement'}"` }),
  Complianz: (c) => ({ attr: `type="text/plain" data-category="${c === 'analytics' ? 'statistics' : 'marketing'}"`, note: 'Or switch the service on under Complianz > Integrations, which does the same without editing the page.' }),
  'CookieConsent (orestbida)': (c) => ({ attr: `type="text/plain" data-category="${c}"`, note: 'The category name must be one from the site\'s CookieConsent configuration.' }),
  Klaro: (c, p) => ({ attr: `type="text/plain" data-type="application/javascript" data-name="${p.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '')}"`, note: 'The name must match a service in the Klaro configuration.' }),
  iubenda: () => ({ attr: 'type="text/plain" class="_iub_cs_activate" data-iub-purposes="…"', note: 'Use purpose 4 for measurement and 5 for marketing.' }),
  CookieScript: (c) => ({ attr: `type="text/plain" data-cookiescript="accepted" data-cookiecategory="${c === 'analytics' ? 'performance' : 'targeting'}"` }),
  'Borlabs Cookie': () => ({ attr: 'type="text/template" data-borlabs-cookie-type="…"', note: 'Better: add the service in Borlabs Cookie and remove the code from the page.' }),
};

export function fixFor({ lead, group, cause, site, phase }) {
  const cat = CATEGORY[lead.category] ?? 'marketing';
  const product = lead.product; const tool = site.tool;
  const steps = []; let snippet = null; let title;
  const mark = tool && MARK[tool]?.(cat, product);
  const google = /Google/.test(lead.vendor);
  const waits = () => {
    if (mark) {
      steps.push(`Mark the script so that ${tool} holds it back until the visitor agrees, as in the example.`);
      if (mark.note) steps.push(mark.note);
      snippet = `<script ${mark.attr}>\n  /* ${product} code, unchanged */\n</script>`;
    } else {
      steps.push(`Start the code only after the visitor has agreed to ${cat}: move it into the function the consent banner calls on "accept".`);
      snippet = `function onConsent(choice) {            // called by the banner, and on every page with the stored choice\n  if (choice.${cat} !== true) return;  // refused or not answered: do nothing\n  /* ${product} code goes here */\n}`;
    }
  };
  switch (cause.code) {
    case 'gtm':
      title = `Make the ${product} tag in Google Tag Manager wait for consent`;
      steps.push(`Open container ${cause.container} in Google Tag Manager and find the ${product} tag${lead.ref ? ` (id ${lead.ref})` : ''}.`);
      if (google) {
        steps.push(`In the tag: Advanced settings > Consent settings > "Require additional consent for tag to fire", and add ${GOOGLE_TYPES[lead.category] ?? 'ad_storage'}.`);
        steps.push(`Make sure ${tool ?? 'the consent banner'} sets every consent type to "denied" by default, on the trigger "Consent Initialization - All Pages", and sends an update when the visitor chooses.`);
        snippet = `gtag('consent', 'default', {\n  ad_storage: 'denied', ad_user_data: 'denied',\n  ad_personalization: 'denied', analytics_storage: 'denied',\n  wait_for_update: 500\n}); // must run before the Tag Manager snippet`;
      } else {
        steps.push('Google\'s consent mode does not stop this tag by itself. In the tag: Advanced settings > Consent settings > "Require additional consent for tag to fire", and add ad_storage.');
        steps.push('Replace its "All Pages" trigger with a trigger that fires after consent was given (the consent tool\'s own event).');
      }
      steps.push('Check in Preview mode: after Reject the tag must be listed under "Tags not fired". Then publish the container.');
      break;
    case 'hard-coded':
      title = `Hold back the ${product} code in the page until the visitor agrees`;
      steps.push(`Find the code in the page template, near line ${cause.line} of the HTML${cause.where === 'before' ? ` (it stands before the consent tool on line ${cause.bannerLine})` : ''}.`);
      waits();
      break;
    case 'site-script':
      title = `Make the site's own script check the choice before starting ${product}`;
      steps.push(`Open ${cause.file}, near line ${cause.line}. That is where the tag is started.`);
      waits();
      if (lead.when === 'later') steps.push('Check the stored choice on every page, not only on the page with the banner.');
      break;
    case 'plugin':
      title = `Stop the plugin "${cause.plugin}" from adding ${product} by itself`;
      steps.push(`In WordPress, open the settings of "${cause.plugin}" and either switch its ${product} tag off or switch on its consent option.`);
      steps.push(tool === 'Complianz' ? 'In Complianz > Integrations, switch on the integration for this plugin.' : `If the plugin has no such option, add ${product} through ${tool ?? 'the consent tool'} instead and remove it from the plugin.`);
      break;
    case 'shopify-app':
      title = `Put the ${product} app under Shopify's customer privacy setting`;
      steps.push('In Shopify admin: Settings > Customer events. Open the pixel and set its permission to "Required", with the matching purposes (marketing, analytics).');
      steps.push('If the app adds its code to the theme instead, remove that code (Online Store > Themes > Edit code) or switch off the app embed, and use the app\'s pixel.');
      break;
    case 'embedded':
      title = `Load the embedded content only after consent`;
      steps.push('Show a picture or a "click to load" box in its place, and add the real address once the visitor agrees or clicks.');
      snippet = `<iframe data-src="${cause.frame?.slice(0, 80) ?? 'https://…'}" title="…"></iframe>\n<!-- set src from data-src after consent -->`;
      break;
    case 'server-side': case 'own-server':
      title = `Pass the refusal on to the site's own server`;
      steps.push(cause.serverSide ? `In the server container behind ${cause.serverSide}, send ${product} hits on only when consent was given.` : `Find where the server or the site's bundle sets the ${product} cookie and set it only when the stored choice allows it.`);
      steps.push('The browser must send the visitor\'s choice with the hit (consent mode does this); the server must read it.');
      break;
    default:
      title = `Find and hold back ${product}`;
      steps.push(`Search the page templates, plugins and tag manager for "${lead.ref ?? (lead.kind === 'request' ? new URL(lead.url).hostname : lead.name)}".`);
      waits();
  }
  if (lead.serverSide && cause.code !== 'server-side') steps.push(`Also set the server container behind ${cause.serverSide} to drop hits without consent.`);
  if (cause.signal?.code === 'consent-mode-granted' && cause.code !== 'gtm') {
    steps.unshift('Set Google consent mode to "denied" by default, before any Google tag, and update it only when the visitor agrees.');
    snippet = `gtag('consent', 'default', {\n  ad_storage: 'denied', ad_user_data: 'denied',\n  ad_personalization: 'denied', analytics_storage: 'denied'\n});\n// after "Accept" only:\ngtag('consent', 'update', { ${cat === 'analytics' ? 'analytics_storage' : 'ad_storage'}: 'granted' });`;
  }
  const cookies = [...new Set(group.filter((x) => x.kind === 'cookie' && x.class === 'must-not').map((x) => x.name))];
  if (cookies.length) steps.push(`On Reject, also delete the cookie${cookies.length > 1 ? 's' : ''} ${cookies.slice(0, 5).join(', ')} for returning visitors.`);
  if (phase === 'left-in-place') {
    const names = [...new Set(group.filter((x) => x.kind !== 'request' && x.class === 'must-not').map((x) => x.name))].slice(0, 5);
    title = `Do not set ${names.join(', ')} before the choice, and delete ${names.length > 1 ? 'them' : 'it'} on Reject`;
    for (let i = steps.length; i--;) if (/^On Reject, also delete/.test(steps[i])) steps.splice(i, 1);
    steps.push(`When the visitor presses Reject, delete ${names.join(', ')} from this browser. ${tool ? `${tool} can often do this by itself: look for "delete cookies on refusal" or list the names there.` : 'The code below does it for the site\'s own cookies.'}`);
    snippet = `// after "Reject"\nfor (const name of ${JSON.stringify(names)}) {\n  localStorage.removeItem(name);\n  for (const domain of ['', '; domain=' + location.hostname, '; domain=.' + location.hostname.split('.').slice(-2).join('.')])\n    document.cookie = name + '=; path=/; max-age=0' + domain;\n}`;
  }
  return { title, steps, snippet, check: checkSteps(lead, phase) };
}

function checkSteps(lead, phase) {
  const what = lead.kind === 'request' ? `a request to ${new URL(lead.url).hostname}` : `the cookie "${lead.name}"`;
  return [
    'Open a new private window and its developer tools (F12), tab "Network", with "Preserve log" on.',
    phase !== 'before-choice' ? 'Open the site, press Reject, then open another page of the site.' : 'Open the site and do not answer the banner.',
    `Look for ${what}${lead.kind === 'cookie' ? ' (tab "Application" > Cookies)' : ''}. After the fix it must not appear.`,
  ];
}
