// Runs queued checks, plans the daily ones and seals finished days.
import { audit } from '../audit/audit.mjs';
import { liveProxy, openBrowser } from '../audit/browser.mjs';
import { checkPublic } from './target.mjs';

const LIMIT_MS = 8 * 60000;
export class Runner {
  constructor(store, { workers = Number(process.env.RP_WORKERS) || 2, testPort = null, log = console.log } = {}) {
    Object.assign(this, { store, workers: Math.max(1, workers), testPort, log, active: 0, stopped: false, timers: [], running: new Set() });
  }
  start() {
    this.store.requeueBroken();
    this.tick();
    this.timers.push(setInterval(() => this.tick(), 20000));
  }
  tick() {
    if (this.stopped) return;
    try {
      this.store.enqueueDue();
      this.store.sealDay(new Date(Date.now() - 864e5).toISOString().slice(0, 10));
    } catch (e) { this.log(`planner: ${e.message}`); }
    this.pump();
  }
  pump() {
    while (!this.stopped && this.active < this.workers) {
      const job = this.store.nextJob();
      if (!job) return;
      this.active++;
      const p = this.work(job).catch((e) => this.log(`job ${job.id}: ${e.stack}`)).finally(() => { this.active--; this.running.delete(p); this.pump(); });
      this.running.add(p);
    }
  }
  async work(job) {
    const { store } = this; let browser = null; let timer = null;
    const step = (text) => store.run('UPDATE jobs SET step = ? WHERE id = ?', text, job.id);
    try {
      if (!this.testPort) await checkPublic(job.url, { viaProxy: Boolean(liveProxy()) });
      browser = await openBrowser({ testPort: this.testPort });
      const result = await Promise.race([audit(browser, job.url, { onStep: step }), new Promise((_, no) => { timer = setTimeout(() => no(new Error('the check took too long')), LIMIT_MS); })]);
      // A site that was down or blocked us gets one more try later before the gap goes into the record.
      if (['blocked', 'error'].includes(result.code) && job.tries < 2 && store.get('SELECT every FROM sites WHERE id = ?', job.site_id)?.every !== 'never') {
        store.run("UPDATE jobs SET status = 'queued', not_before = ?, step = 'the site could not be read; trying again in an hour' WHERE id = ?", Date.now() + 36e5, job.id);
        return;
      }
      const auditId = store.saveAudit(job.site_id, result);
      store.run("UPDATE jobs SET status = 'done', step = '', finished_at = ?, audit_id = ? WHERE id = ?", new Date().toISOString(), auditId, job.id);
      this.log(`${job.url} ${result.verdict} ${result.seconds} s`);
    } catch (e) {
      store.run("UPDATE jobs SET status = 'failed', step = '', finished_at = ?, error = ? WHERE id = ?", new Date().toISOString(), e.message.split('\n')[0].slice(0, 300), job.id);
      this.log(`${job.url} failed: ${e.message.split('\n')[0]}`);
    } finally { clearTimeout(timer); await browser?.close().catch(() => {}); }
  }
  async stop() { this.stopped = true; this.timers.forEach(clearInterval); await Promise.allSettled([...this.running]); }
}
