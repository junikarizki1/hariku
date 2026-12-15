import { addDays, format, parseISO, startOfWeek, subDays } from "date-fns";
import type { Habit, HabitLog } from "@/types/database";

export interface StreakResult {
  current: number;
  longest: number;
}

export function isHabitCompletedOnDate(
  habit: Pick<Habit, "kind" | "target">,
  logValue: number | undefined,
): boolean {
  if (logValue === undefined) return false;
  if (habit.kind === "count") {
    return logValue >= (habit.target ?? 1);
  }
  return logValue >= 1;
}

export function isHabitScheduledOnDate(
  habit: Pick<Habit, "schedule_days" | "weekly_target">,
  date: Date,
): boolean {
  if (habit.weekly_target && habit.weekly_target > 0) {
    return true;
  }
  const days = habit.schedule_days;
  if (!days || days.length === 0) return true;
  return days.includes(date.getDay());
}

/**
 * Menghitung streak saat ini & terpanjang untuk kebiasaan harian,
 * hari tertentu dalam seminggu (hari libur tidak memutus streak),
 * maupun target mingguan (X kali per minggu).
 */
export function calculateHabitStreak(
  habit: Pick<Habit, "kind" | "target" | "schedule_days" | "weekly_target">,
  logs: Pick<HabitLog, "log_date" | "value">[],
  todayKey: string,
): StreakResult {
  const valueByDate = new Map<string, number>();
  for (const log of logs) {
    valueByDate.set(log.log_date, log.value);
  }

  const today = parseISO(todayKey);

  // Mode target X kali per minggu
  if (habit.weekly_target && habit.weekly_target > 0) {
    const target = habit.weekly_target;
    const completedByWeek = new Map<string, number>();

    for (const [dateStr, val] of valueByDate.entries()) {
      if (!isHabitCompletedOnDate(habit, val)) continue;
      const ws = startOfWeek(parseISO(dateStr), { weekStartsOn: 1 });
      const wsKey = format(ws, "yyyy-MM-dd");
      completedByWeek.set(wsKey, (completedByWeek.get(wsKey) ?? 0) + 1);
    }

    const thisWeekStart = startOfWeek(today, { weekStartsOn: 1 });
    const thisWeekKey = format(thisWeekStart, "yyyy-MM-dd");

    let current = 0;
    const thisWeekCount = completedByWeek.get(thisWeekKey) ?? 0;
    let cursorWeek = thisWeekStart;
    if (thisWeekCount >= target) {
      current++;
      cursorWeek = subDays(cursorWeek, 7);
    } else {
      cursorWeek = subDays(cursorWeek, 7);
    }

    for (let i = 0; i < 260; i++) {
      const k = format(cursorWeek, "yyyy-MM-dd");
      if ((completedByWeek.get(k) ?? 0) >= target) {
        current++;
        cursorWeek = subDays(cursorWeek, 7);
      } else {
        break;
      }
    }

    // Hitung longest streak mingguan
    const allWeeks = Array.from(completedByWeek.keys()).sort();
    let longest = current;
    let run = 0;
    let prevWeekDate: Date | null = null;

    for (const wk of allWeeks) {
      if ((completedByWeek.get(wk) ?? 0) < target) {
        run = 0;
        prevWeekDate = null;
        continue;
      }
      const d = parseISO(wk);
      if (prevWeekDate && format(addDays(prevWeekDate, 7), "yyyy-MM-dd") === wk) {
        run++;
      } else {
        run = 1;
      }
      prevWeekDate = d;
      if (run > longest) longest = run;
    }

    return { current, longest };
  }

  // Mode harian atau hari tertentu (hari tak dijadwalkan tidak memutus streak)
  const completedSet = new Set<string>();
  for (const [dateStr, val] of valueByDate.entries()) {
    if (isHabitCompletedOnDate(habit, val)) {
      completedSet.add(dateStr);
    }
  }

  // Hitung current streak mundur dari hari ini (jika hari ini terjadwal tapi belum dicentang, mulai dari kemarin)
  let current = 0;
  let cursor = today;
  const todayScheduled = isHabitScheduledOnDate(habit, today);
  const todayCompleted = completedSet.has(todayKey);

  if (todayScheduled && !todayCompleted) {
    cursor = subDays(today, 1);
  }

  for (let i = 0; i < 730; i++) {
    const k = format(cursor, "yyyy-MM-dd");
    const scheduled = isHabitScheduledOnDate(habit, cursor);
    const done = completedSet.has(k);

    if (done) {
      current++;
    } else if (scheduled) {
      break;
    }
    cursor = subDays(cursor, 1);
  }

  // Hitung longest streak dari log terawal hingga hari ini
  if (completedSet.size === 0) {
    return { current: 0, longest: 0 };
  }

  const sortedDates = Array.from(completedSet).sort();
  const earliest = parseISO(sortedDates[0]);
  const endDate = today > parseISO(sortedDates[sortedDates.length - 1])
    ? today
    : parseISO(sortedDates[sortedDates.length - 1]);

  let longest = current;
  let run = 0;
  let iter = earliest;

  while (iter <= endDate) {
    const k = format(iter, "yyyy-MM-dd");
    const scheduled = isHabitScheduledOnDate(habit, iter);
    if (completedSet.has(k)) {
      run++;
      if (run > longest) longest = run;
    } else if (scheduled) {
      run = 0;
    }
    iter = addDays(iter, 1);
  }

  return { current, longest };
}
