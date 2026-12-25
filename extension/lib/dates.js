// Deadlines, counted in whole calendar days in the person's own time. Dates are 'YYYY-MM-DD' strings.
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const fmt = (d) => d.toISOString().slice(0, 10);
export const today = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
export const addDays = (s, n) => { const d = parse(s); d.setUTCDate(d.getUTCDate() + n); return fmt(d); };
// 31 January + 1 month = 28 or 29 February: a month that has no such day ends on its last day.
export const addMonths = (s, n) => {
  const d = parse(s), day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last)); return fmt(d);
};
// EU time limits that end on a weekend end on the next working day (Regulation 1182/71, Art. 3(4)). Public holidays
// move them too, but they differ by country, so they are not counted here.
export const nextWorkday = (s) => { const w = parse(s).getUTCDay(); return w === 6 ? addDays(s, 2) : w === 0 ? addDays(s, 1) : s; };
export const daysUntil = (s, from = today()) => Math.round((parse(s) - parse(from)) / 86400000);
// For what the person must do we show the earlier, safe day; for what the company must do, the later one.
export const withdrawBy = (start) => addDays(start, 14);
export const answerBy = (received) => nextWorkday(addMonths(received, 1));
export const isDay = (s) => /^\d{4}-\d\d-\d\d$/.test(s ?? '') && !Number.isNaN(+parse(s)) && fmt(parse(s)) === s;
