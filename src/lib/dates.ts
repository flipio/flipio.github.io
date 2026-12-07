/** A month as `YYYY-MM`, or a date. Dates are read in UTC. */
export type MonthInput = string | Date;

const pad = (value: number): string => String(value).padStart(2, '0');

/** `2024-03`, in UTC. */
export function formatYearMonth(date: Date): string {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}`;
}

/** `2016-05-23`, in UTC. */
export function formatDay(date: Date): string {
  return `${formatYearMonth(date)}-${pad(date.getUTCDate())}`;
}

function monthIndex(value: MonthInput): number {
  if (value instanceof Date) return value.getUTCFullYear() * 12 + value.getUTCMonth();
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) throw new Error(`Expected a month as YYYY-MM, got "${value}"`);
  const month = Number(match[2]);
  if (month < 1 || month > 12) throw new Error(`Month out of range in "${value}"`);
  return Number(match[1]) * 12 + month - 1;
}

/** Whole months from `a` to `b`. Negative when `b` is before `a`. */
export function monthsBetween(a: MonthInput, b: MonthInput): number {
  return monthIndex(b) - monthIndex(a);
}
