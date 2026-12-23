/** Date formatting (R-GEN-5). The API sends dates as YYYY-MM-DD and times as local ISO without an offset. */
import { differenceInCalendarDays, format, isValid, parseISO, startOfDay } from "date-fns";

export function parseDate(value: string | Date): Date {
  return typeof value === "string" ? parseISO(value) : value;
}

/** 18 Dec 2026 */
export function formatDate(value: string | Date): string {
  return format(parseDate(value), "d MMM yyyy");
}

/** 18 Dec 2026, 10:42 */
export function formatDateTime(value: string | Date): string {
  return format(parseDate(value), "d MMM yyyy, HH:mm");
}

export function formatTime(value: string | Date): string {
  return format(parseDate(value), "HH:mm");
}

/** Friday, 18 December */
export function formatLongDay(value: string | Date): string {
  return format(parseDate(value), "EEEE, d MMMM");
}

/** Mon 21 Dec */
export function formatShortDay(value: string | Date): string {
  return format(parseDate(value), "EEE d MMM");
}

/** Jul, Aug... from YYYY-MM */
export function formatMonth(month: string): string {
  return format(parseISO(`${month}-01`), "MMM");
}

export function formatMonthLong(month: string): string {
  return format(parseISO(`${month}-01`), "MMMM yyyy");
}

/** Today as YYYY-MM-DD, by the computer's clock. */
export function todayISO(now: Date = new Date()): string {
  return format(now, "yyyy-MM-dd");
}

/** Now as YYYY-MM-DDTHH:mm, the value a datetime-local input takes. */
export function nowLocalInput(now: Date = new Date()): string {
  return format(now, "yyyy-MM-dd'T'HH:mm");
}

export function toLocalInput(value: string): string {
  return format(parseISO(value), "yyyy-MM-dd'T'HH:mm");
}

export function isValidDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && isValid(parseISO(value));
}

export function daysFromToday(value: string | Date, today: string | Date = new Date()): number {
  return differenceInCalendarDays(startOfDay(parseDate(value)), startOfDay(parseDate(today)));
}

/** "today", "tomorrow", "in 3 days", "1 day overdue", "2 days overdue". */
export function relativeDue(value: string | Date, today: string | Date = new Date()): string {
  const days = daysFromToday(value, today);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days > 1) return `in ${days} days`;
  const late = -days;
  return `${late} ${late === 1 ? "day" : "days"} overdue`;
}

/** The dashboard's follow-up dates: overdue ones say how late ("9 days"), coming ones say when ("Today", "Mon 21 Dec"). */
export function followUpDue(value: string, today: string | Date = new Date()): string {
  const days = daysFromToday(value, today);
  if (days === 0) return "Today";
  if (days > 0) return formatShortDay(value);
  return `${-days} ${days === -1 ? "day" : "days"}`;
}

/** R-REC-5: open and its close date is before today. */
export function isLate(stage: string, closeDate: string, today: string | Date = new Date()): boolean {
  return stage !== "won" && stage !== "lost" && daysFromToday(closeDate, today) < 0;
}
