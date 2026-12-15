import { RRule, Weekday } from "rrule";
import type { CalendarEvent } from "@/types/database";

export type SimpleFreq = "NONE" | "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";

const JS_DAY_TO_RRULE: Weekday[] = [
  RRule.SU,
  RRule.MO,
  RRule.TU,
  RRule.WE,
  RRule.TH,
  RRule.FR,
  RRule.SA,
];

export function buildRRuleString(options: {
  freq: SimpleFreq;
  weekdays?: number[]; // 0=Min..6=Sab
  until?: Date | null;
}): string | null {
  if (options.freq === "NONE") return null;

  const freqMap: Record<Exclude<SimpleFreq, "NONE">, number> = {
    DAILY: RRule.DAILY,
    WEEKLY: RRule.WEEKLY,
    MONTHLY: RRule.MONTHLY,
    YEARLY: RRule.YEARLY,
  };

  const byweekday =
    options.freq === "WEEKLY" && options.weekdays && options.weekdays.length > 0
      ? options.weekdays.map((d) => JS_DAY_TO_RRULE[d]).filter(Boolean)
      : undefined;

  const rule = new RRule({
    freq: freqMap[options.freq],
    byweekday,
    until: options.until ?? undefined,
  });

  // Hapus prefix "RRULE:" agar seragam disimpan di DB
  return rule.toString().replace(/^RRULE:/, "");
}

export function getNextTaskDueDate(
  currentDueIso: string | null,
  rruleStr: string,
  fromDate: Date = new Date(),
): string | null {
  try {
    const parsed = RRule.fromString(rruleStr);
    const dtstart = currentDueIso ? new Date(currentDueIso) : fromDate;
    const rule = new RRule({
      ...parsed.origOptions,
      dtstart,
    });
    const after = rule.after(dtstart, false);
    if (after) return after.toISOString();
    return null;
  } catch {
    return null;
  }
}

export interface EventOccurrence {
  event: CalendarEvent;
  occurrenceStart: Date;
  occurrenceEnd: Date;
  isRecurringInstance: boolean;
}

export function expandEventOccurrences(
  events: CalendarEvent[],
  rangeStart: Date,
  rangeEnd: Date,
): EventOccurrence[] {
  const result: EventOccurrence[] = [];

  for (const ev of events) {
    if (ev.deleted_at) continue;
    const baseStart = new Date(ev.starts_at);
    const baseEnd = ev.ends_at
      ? new Date(ev.ends_at)
      : new Date(baseStart.getTime() + 60 * 60 * 1000);
    const durationMs = Math.max(0, baseEnd.getTime() - baseStart.getTime());

    if (!ev.rrule) {
      if (baseEnd >= rangeStart && baseStart <= rangeEnd) {
        result.push({
          event: ev,
          occurrenceStart: baseStart,
          occurrenceEnd: baseEnd,
          isRecurringInstance: false,
        });
      }
      continue;
    }

    try {
      const parsed = RRule.fromString(ev.rrule);
      const opts = {
        ...parsed.origOptions,
        dtstart: baseStart,
      };
      if (ev.rrule_until && !opts.until) {
        opts.until = new Date(ev.rrule_until);
      }
      const rule = new RRule(opts);
      const searchStart = new Date(rangeStart.getTime() - durationMs);
      const instances = rule.between(searchStart, rangeEnd, true);
      const exTimes = new Set(
        (ev.exceptions ?? []).map((x) => new Date(x).getTime()),
      );

      for (const instStart of instances) {
        if (exTimes.has(instStart.getTime())) continue;
        result.push({
          event: ev,
          occurrenceStart: instStart,
          occurrenceEnd: new Date(instStart.getTime() + durationMs),
          isRecurringInstance: true,
        });
      }
    } catch {
      if (baseEnd >= rangeStart && baseStart <= rangeEnd) {
        result.push({
          event: ev,
          occurrenceStart: baseStart,
          occurrenceEnd: baseEnd,
          isRecurringInstance: false,
        });
      }
    }
  }

  result.sort(
    (a, b) => a.occurrenceStart.getTime() - b.occurrenceStart.getTime(),
  );
  return result;
}

export function detectConflictingEventIds(
  occurrences: EventOccurrence[],
): Set<string> {
  const conflicting = new Set<string>();
  const timed = occurrences.filter((o) => !o.event.all_day);

  for (let i = 0; i < timed.length; i++) {
    for (let j = i + 1; j < timed.length; j++) {
      const a = timed[i];
      const b = timed[j];
      if (b.occurrenceStart >= a.occurrenceEnd) break;
      if (a.occurrenceStart < b.occurrenceEnd && b.occurrenceStart < a.occurrenceEnd) {
        conflicting.add(`${a.event.id}:${a.occurrenceStart.toISOString()}`);
        conflicting.add(`${b.event.id}:${b.occurrenceStart.toISOString()}`);
      }
    }
  }
  return conflicting;
}

export function formatRRuleIndonesian(rruleStr: string | null): string {
  if (!rruleStr) return "Tidak berulang";
  if (rruleStr.includes("FREQ=DAILY")) return "Setiap hari";
  if (rruleStr.includes("FREQ=WEEKLY")) return "Setiap minggu";
  if (rruleStr.includes("FREQ=MONTHLY")) return "Setiap bulan";
  if (rruleStr.includes("FREQ=YEARLY")) return "Setiap tahun";
  return "Berulang";
}
