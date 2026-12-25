// Only a reminder: a number on the toolbar button when a day in an exit file is near or over. Nothing leaves the browser.
import { api, deadlines, getExits } from './lib/store.js';
import { daysUntil } from './lib/dates.js';
async function badge() {
  const due = Object.values(await getExits()).flatMap((x) => deadlines(x)).filter((d) => d.who === 'you' && daysUntil(d.by) <= 3).length;
  await api.action.setBadgeText({ text: due ? String(due) : '' });
  await api.action.setBadgeBackgroundColor({ color: '#5e2c37' });
}
api.runtime.onInstalled.addListener(() => { api.alarms.create('days', { periodInMinutes: 360 }); badge(); });
api.runtime.onStartup.addListener(() => { api.alarms.create('days', { periodInMinutes: 360 }); badge(); });
api.alarms.onAlarm.addListener(badge);
api.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.exits) badge(); });
