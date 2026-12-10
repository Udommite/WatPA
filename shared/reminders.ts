// Deadlines the temple must meet (Office of Buddhism rules in the requirements):
//  - balance report at the end of every month
//  - yearly income-expense summary by 20 January of the next year
export type Reminder = {
  key: string; // 'month:YYYY-MM' or 'year:YYYY' (Gregorian)
  kind: "month" | "year";
  due: string; // YYYY-MM-DD
  daysLeft: number; // negative when overdue
  level: "overdue" | "soon" | "upcoming";
};
const iso = (d: Date) =>
  d.getFullYear() +
  "-" +
  String(d.getMonth() + 1).padStart(2, "0") +
  "-" +
  String(d.getDate()).padStart(2, "0");
const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
// firstEntry = date (YYYY-MM-DD) of the earliest ledger entry; before the temple
// has recorded anything there is nothing to report, so no reminders are shown.
export function reminders(
  today: Date,
  sent: Set<string>,
  firstEntry: string | null,
): Reminder[] {
  if (!firstEntry) return [];
  const out: Reminder[] = [];
  const add = (
    key: string,
    kind: Reminder["kind"],
    due: Date,
    upcomingFrom: Date,
    periodEnd: Date,
  ) => {
    if (sent.has(key) || day(today) < day(upcomingFrom)) return;
    // The period must not end before the first entry was recorded.
    if (firstEntry > iso(periodEnd)) return;
    const daysLeft = Math.round((day(due) - day(today)) / 86400000);
    out.push({
      key,
      kind,
      due: iso(due),
      daysLeft,
      level: daysLeft < 0 ? "overdue" : daysLeft <= 7 ? "soon" : "upcoming",
    });
  };
  // Month-end report: look at the current month and the three before it.
  for (let back = 0; back <= 3; back++) {
    const first = new Date(today.getFullYear(), today.getMonth() - back, 1);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    // Remind from 3 days before month end.
    const from = new Date(last.getFullYear(), last.getMonth(), last.getDate() - 3);
    add(
      "month:" + iso(first).slice(0, 7),
      "month",
      last,
      from,
      last,
    );
  }
  // Yearly summary of the year that is ending / just ended; remind from 1 December.
  for (const y of [today.getFullYear() - 1, today.getFullYear()]) {
    add(
      "year:" + y,
      "year",
      new Date(y + 1, 0, 20),
      new Date(y, 11, 1),
      new Date(y, 11, 31),
    );
  }
  return out.sort((a, b) => a.due.localeCompare(b.due));
}
