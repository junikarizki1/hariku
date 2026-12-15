import { addDays } from "date-fns";
import { formatInTimeZone, fromZonedTime, toZonedTime } from "date-fns-tz";
import { DEFAULT_TIMEZONE } from "@/lib/time";
import type { TaskPriority } from "@/types/database";

export type QuickAddKind = "task" | "note" | "event";

export interface ParsedQuickAdd {
  kind: QuickAddKind;
  title: string;
  priority: TaskPriority;
  areaName: string | null;
  areaId: string | null;
  labels: string[];
  dueAt: string | null;
  dueHasTime: boolean;
}

const WEEKDAY_MAP: Record<string, number> = {
  minggu: 0,
  ahad: 0,
  senin: 1,
  selasa: 2,
  rabu: 3,
  kamis: 4,
  jumat: 5,
  "jum'at": 5,
  sabtu: 6,
};

export interface QuickAddAreaRef {
  id: string;
  name: string;
}

export function parseQuickAdd(
  rawInput: string,
  options: {
    areas?: QuickAddAreaRef[];
    timezone?: string;
    now?: Date;
  } = {},
): ParsedQuickAdd {
  const timezone = options.timezone ?? DEFAULT_TIMEZONE;
  const now = options.now ?? new Date();
  const areas = options.areas ?? [];

  let text = rawInput.trim();
  let kind: QuickAddKind = "task";

  if (/^n:\s*/i.test(text)) {
    kind = "note";
    text = text.replace(/^n:\s*/i, "");
  } else if (/^e:\s*/i.test(text)) {
    kind = "event";
    text = text.replace(/^e:\s*/i, "");
  }

  let priority: TaskPriority = 4;
  text = text.replace(/(?:^|\s)!p([1-4])\b/gi, (_m, p) => {
    priority = Number(p) as TaskPriority;
    return " ";
  });

  let areaId: string | null = null;
  let areaName: string | null = null;
  const labels: string[] = [];

  text = text.replace(/(?:^|\s)#([a-zA-Z0-9_-]+)/g, (_m, tag: string) => {
    const lower = tag.toLowerCase();
    const matchedArea = areas.find(
      (a) => a.name.toLowerCase() === lower,
    );
    if (matchedArea && !areaId) {
      areaId = matchedArea.id;
      areaName = matchedArea.name;
    } else if (!areaName && ["kerja", "kuliah", "usaha", "pribadi"].includes(lower) && areas.length === 0) {
      areaName = tag.charAt(0).toUpperCase() + tag.slice(1).toLowerCase();
    } else {
      labels.push(lower);
    }
    return " ";
  });

  // Ekstraksi tanggal relatif / nama hari
  const zonedNow = toZonedTime(now, timezone);
  let targetZonedDay: Date | null = null;

  if (/\bhari\s+ini\b/i.test(text)) {
    targetZonedDay = zonedNow;
    text = text.replace(/\bhari\s+ini\b/gi, " ");
  } else if (/\bbesok\b/i.test(text)) {
    targetZonedDay = addDays(zonedNow, 1);
    text = text.replace(/\bbesok\b/gi, " ");
  } else if (/\blusa\b/i.test(text)) {
    targetZonedDay = addDays(zonedNow, 2);
    text = text.replace(/\blusa\b/gi, " ");
  } else {
    const weekdayPattern = new RegExp(
      `\\b(${Object.keys(WEEKDAY_MAP).join("|")})\\b`,
      "i",
    );
    const weekdayMatch = text.match(weekdayPattern);
    if (weekdayMatch) {
      const targetDayIdx = WEEKDAY_MAP[weekdayMatch[1].toLowerCase()];
      const currentDayIdx = zonedNow.getDay();
      let diff = (targetDayIdx - currentDayIdx + 7) % 7;
      if (diff === 0) diff = 7;
      targetZonedDay = addDays(zonedNow, diff);
      text = text.replace(weekdayPattern, " ");
    }
  }

  // Ekstraksi jam: "jam 10", "jam 15:30", "jam 10.30", "pukul 9"
  let hour: number | null = null;
  let minute = 0;
  const timeRegex = /\b(?:jam|pukul)\s+(\d{1,2})(?:[:.](\d{2}))?\b/i;
  const timeMatch = text.match(timeRegex);
  if (timeMatch) {
    const h = Number(timeMatch[1]);
    const m = timeMatch[2] ? Number(timeMatch[2]) : 0;
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      hour = h;
      minute = m;
      text = text.replace(timeRegex, " ");
    }
  }

  let dueAt: string | null = null;
  const dueHasTime = hour !== null;

  if (targetZonedDay || hour !== null) {
    const baseDay = targetZonedDay ?? zonedNow;
    const yyyyMmDd = `${baseDay.getFullYear()}-${String(baseDay.getMonth() + 1).padStart(2, "0")}-${String(baseDay.getDate()).padStart(2, "0")}`;
    const hh = String(hour ?? 23).padStart(2, "0");
    const mm = String(hour !== null ? minute : 59).padStart(2, "0");
    const utcDate = fromZonedTime(`${yyyyMmDd} ${hh}:${mm}:00`, timezone);
    dueAt = utcDate.toISOString();

    // Jika hanya menyebut jam tanpa hari dan jam tsb sudah lewat hari ini, tetap pada hari ini sesuai aturan lokal
    void formatInTimeZone;
  }

  const cleanTitle = text.replace(/\s+/g, " ").trim();

  return {
    kind,
    title: cleanTitle,
    priority,
    areaName,
    areaId,
    labels: Array.from(new Set(labels)),
    dueAt,
    dueHasTime,
  };
}
