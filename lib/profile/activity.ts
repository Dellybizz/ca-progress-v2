export type ActivityDay = { date: string; label: string; seconds: number };

export function profileActivity(rows: { ended_at: string; duration_seconds: number }[], timezone: string, now = new Date(), dayCount = 7): ActivityDay[] {
  let formatter: Intl.DateTimeFormat;
  try { formatter = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }); }
  catch { formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }); }
  const key = (date: Date) => {
    const parts = Object.fromEntries(formatter.formatToParts(date).map(p => [p.type, p.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  };
  const today = key(now);
  const days = Array.from({ length: dayCount }, (_, index) => {
    const date = new Date(`${today}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() - dayCount + 1 + index);
    return { date: date.toISOString().slice(0, 10), label: new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' }).format(date), seconds: 0 };
  });
  for (const row of rows) {
    const ended = new Date(row.ended_at.includes('T') ? row.ended_at : row.ended_at.replace(' ', 'T') + 'Z');
    if (!Number.isFinite(ended.getTime()) || ended > now) continue;
    const day = days.find(day => day.date === key(ended));
    if (day) day.seconds += Math.max(0, Number(row.duration_seconds) || 0);
  }
  return days;
}

export const profileActivityPeriods = [
  ["today", "Today"],
  ["yesterday", "Yesterday"],
  ["latest", "Last 7 days"],
  ["previous", "Previous 7 days"],
  ["this-month", "This month"],
  ["past-month", "Past month"],
] as const;

export type ProfileActivityPeriod = typeof profileActivityPeriods[number][0];

const shortDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export function profileActivityWindow(activity: ActivityDay[], period: ProfileActivityPeriod) {
  let days: ActivityDay[];
  let comparison: ActivityDay[];
  const monthly = period === "this-month" || period === "past-month";
  const historical = period === "yesterday" || period === "previous" || period === "past-month";

  if (monthly && activity.length) {
    const latest = activity[activity.length - 1].date.split("-").map(Number);
    const offset = period === "past-month" ? 1 : 0;
    const monthKey = (monthsBack: number) => new Date(Date.UTC(latest[0], latest[1] - 1 - monthsBack, 1)).toISOString().slice(0, 7);
    const selectedMonth = monthKey(offset);
    const comparisonMonth = monthKey(offset + 1);
    days = activity.filter(day => day.date.startsWith(selectedMonth));
    comparison = activity.filter(day => day.date.startsWith(comparisonMonth));
    if (!historical) comparison = comparison.length >= days.length ? comparison.slice(0, days.length) : [];
  } else {
    const count = period === "today" || period === "yesterday" ? 1 : 7;
    const end = Math.max(0, activity.length - (historical ? count : 0));
    const start = Math.max(0, end - count);
    days = activity.slice(start, end);
    comparison = period === "today" ? [] : activity.slice(Math.max(0, start - count), start);
  }

  const bars = monthly ? Array.from({ length: Math.ceil(days.length / 7) }, (_, index) => {
    const segment = days.slice(index * 7, index * 7 + 7);
    const first = segment[0].date;
    const last = segment[segment.length - 1].date;
    const label = first === last ? String(Number(first.slice(-2))) : `${Number(first.slice(-2))}–${Number(last.slice(-2))}`;
    return { date: first, label, accessibleDate: `${shortDate.format(new Date(first))} – ${shortDate.format(new Date(last))}`, seconds: segment.reduce((sum, day) => sum + day.seconds, 0) };
  }) : days.map(day => ({ ...day, accessibleDate: day.date }));

  return { days, bars, comparison, historical };
}
