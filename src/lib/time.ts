import { formatInTimeZone, fromZonedTime, toZonedTime } from "date-fns-tz";
import { id as idLocale } from "date-fns/locale";
import {
  addDays,
  endOfDay,
  isSameDay,
  startOfDay,
  startOfWeek,
} from "date-fns";
import type { TimeFormat } from "@/types/database";

export const DEFAULT_TIMEZONE = "Asia/Jakarta";

export function getLocalDateKey(
  date: Date | string = new Date(),
  timezone: string = DEFAULT_TIMEZONE,
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return formatInTimeZone(d, timezone, "yyyy-MM-dd");
}

export function getZonedDate(
  date: Date | string = new Date(),
  timezone: string = DEFAULT_TIMEZONE,
): Date {
  const d = typeof date === "string" ? new Date(date) : date;
  return toZonedTime(d, timezone);
}

export function zonedDateTimeToUtc(
  localDateStr: string,
  localTimeStr: string = "09:00",
  timezone: string = DEFAULT_TIMEZONE,
): Date {
  return fromZonedTime(`${localDateStr} ${localTimeStr}:00`, timezone);
}

export function formatTimeDisplay(
  date: Date | string,
  timezone: string = DEFAULT_TIMEZONE,
  timeFormat: TimeFormat = "24h",
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const pattern = timeFormat === "12h" ? "hh:mm a" : "HH:mm";
  return formatInTimeZone(d, timezone, pattern, { locale: idLocale });
}

export function formatClockWithSeconds(
  date: Date | string,
  timezone: string = DEFAULT_TIMEZONE,
  timeFormat: TimeFormat = "24h",
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const pattern = timeFormat === "12h" ? "hh:mm:ss a" : "HH:mm:ss";
  return formatInTimeZone(d, timezone, pattern, { locale: idLocale });
}

export function formatDateDisplay(
  date: Date | string,
  timezone: string = DEFAULT_TIMEZONE,
  pattern: string = "EEEE, d MMMM yyyy",
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return formatInTimeZone(d, timezone, pattern, { locale: idLocale });
}

export function formatShortDue(
  dueAt: string,
  hasTime: boolean,
  timezone: string = DEFAULT_TIMEZONE,
  timeFormat: TimeFormat = "24h",
  now: Date = new Date(),
): string {
  const zonedDue = toZonedTime(new Date(dueAt), timezone);
  const zonedNow = toZonedTime(now, timezone);

  let dayLabel = formatInTimeZone(new Date(dueAt), timezone, "d MMM", {
    locale: idLocale,
  });
  if (isSameDay(zonedDue, zonedNow)) {
    dayLabel = "Hari ini";
  } else if (isSameDay(zonedDue, addDays(zonedNow, 1))) {
    dayLabel = "Besok";
  } else if (isSameDay(zonedDue, addDays(zonedNow, -1))) {
    dayLabel = "Kemarin";
  }

  if (!hasTime) return dayLabel;
  return `${dayLabel}, ${formatTimeDisplay(dueAt, timezone, timeFormat)}`;
}

export function getDueBucket(
  dueAt: string | null,
  timezone: string = DEFAULT_TIMEZONE,
  now: Date = new Date(),
): "overdue" | "today" | "tomorrow" | "this_week" | "later" | "none" {
  if (!dueAt) return "none";
  const dueDate = new Date(dueAt);
  const zonedDue = toZonedTime(dueDate, timezone);
  const zonedNow = toZonedTime(now, timezone);

  const todayStart = startOfDay(zonedNow);
  const todayEnd = endOfDay(zonedNow);
  const tomorrowEnd = endOfDay(addDays(zonedNow, 1));
  const weekEnd = endOfDay(addDays(startOfWeek(zonedNow, { weekStartsOn: 1 }), 6));

  if (zonedDue < todayStart) return "overdue";
  if (zonedDue <= todayEnd) return "today";
  if (zonedDue <= tomorrowEnd) return "tomorrow";
  if (zonedDue <= weekEnd) return "this_week";
  return "later";
}

export function isTaskOverdue(
  dueAt: string | null,
  dueHasTime: boolean,
  status: string,
  timezone: string = DEFAULT_TIMEZONE,
  now: Date = new Date(),
): boolean {
  if (!dueAt || status === "done") return false;
  const dueDate = new Date(dueAt);
  if (dueHasTime) {
    return dueDate.getTime() < now.getTime();
  }
  const zonedDue = toZonedTime(dueDate, timezone);
  const zonedTodayStart = startOfDay(toZonedTime(now, timezone));
  return zonedDue < zonedTodayStart;
}

export function getGreetingByHour(
  date: Date = new Date(),
  timezone: string = DEFAULT_TIMEZONE,
  name?: string | null,
): string {
  const hour = Number(formatInTimeZone(date, timezone, "H"));
  let greeting = "Selamat malam";
  if (hour >= 4 && hour < 11) greeting = "Selamat pagi";
  else if (hour >= 11 && hour < 15) greeting = "Selamat siang";
  else if (hour >= 15 && hour < 18) greeting = "Selamat sore";

  const cleanName = name?.trim();
  return cleanName ? `${greeting}, ${cleanName}` : greeting;
}

export function formatDurationCompact(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  if (hours > 0) {
    return `${hours}j ${minutes}m`;
  }
  return `${minutes}m`;
}
