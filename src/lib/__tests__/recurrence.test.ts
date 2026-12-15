import { describe, expect, it } from "vitest";
import {
  buildRRuleString,
  detectConflictingEventIds,
  expandEventOccurrences,
  getNextTaskDueDate,
} from "@/lib/recurrence";
import type { CalendarEvent } from "@/types/database";

const makeEvent = (overrides: Partial<CalendarEvent>): CalendarEvent => ({
  id: "ev-1",
  user_id: "u1",
  area_id: null,
  title: "Rapat",
  notes: null,
  location: null,
  starts_at: "2026-12-15T02:00:00.000Z",
  ends_at: "2026-12-15T03:00:00.000Z",
  all_day: false,
  rrule: null,
  rrule_until: null,
  exceptions: [],
  reminder_offsets: [],
  created_at: "2026-12-01T00:00:00.000Z",
  updated_at: "2026-12-01T00:00:00.000Z",
  deleted_at: null,
  ...overrides,
});

describe("recurrence", () => {
  it("menghitung tenggat tugas berulang berikutnya", () => {
    const rrule = buildRRuleString({ freq: "DAILY" })!;
    const next = getNextTaskDueDate("2026-12-15T03:00:00.000Z", rrule);
    expect(next).toBe("2026-12-16T03:00:00.000Z");
  });

  it("mengekspansi acara berulang dan mengecualikan exceptions", () => {
    const rrule = buildRRuleString({ freq: "DAILY" });
    const ev = makeEvent({
      rrule,
      exceptions: ["2026-12-16T02:00:00.000Z"],
    });
    const occs = expandEventOccurrences(
      [ev],
      new Date("2026-12-15T00:00:00.000Z"),
      new Date("2026-12-17T23:59:59.000Z"),
    );
    expect(occs).toHaveLength(2);
    expect(occs.map((o) => o.occurrenceStart.toISOString())).toEqual([
      "2026-12-15T02:00:00.000Z",
      "2026-12-17T02:00:00.000Z",
    ]);
  });

  it("mendeteksi bentrok jadwal yang tumpang tindih", () => {
    const occs = expandEventOccurrences(
      [
        makeEvent({
          id: "a",
          starts_at: "2026-12-15T02:00:00.000Z",
          ends_at: "2026-12-15T03:30:00.000Z",
        }),
        makeEvent({
          id: "b",
          starts_at: "2026-12-15T03:00:00.000Z",
          ends_at: "2026-12-15T04:00:00.000Z",
        }),
      ],
      new Date("2026-12-15T00:00:00.000Z"),
      new Date("2026-12-15T23:59:59.000Z"),
    );
    const conflicts = detectConflictingEventIds(occs);
    expect(conflicts.size).toBe(2);
  });
});
