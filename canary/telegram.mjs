// The one way out for alerts (canary/run.mjs, repair/alarm.mjs). Token and chat: see canary/run.mjs.
import { execFileSync } from 'node:child_process';

export async function telegram(text) {
  let token = process.env.DECLUTTER_TELEGRAM_TOKEN;
  if (!token) {
    try {
      token = execFileSync('/usr/bin/security', ['find-generic-password', '-s', 'declutter-telegram-token', '-w'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch { /* not configured */ }
  }
  const chat = process.env.DECLUTTER_TELEGRAM_CHAT_ID;
  // Not configured counts as sent: there is nowhere to retry to.
  if (!token || !chat) { console.log('(Telegram not configured; alert not sent)\n' + text); return true; }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }),
    });
    if (!res.ok) console.error('Telegram send failed', res.status, await res.text());
    return res.ok;
  } catch (e) {
    console.error('Telegram send failed', e.message);
    return false;
  }
}
