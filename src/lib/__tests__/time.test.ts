import { describe, expect, it } from "vitest";
import {
  formatClockWithSeconds,
  formatDurationCompact,
  formatTimeDisplay,
  getDueBucket,
  getGreetingByHour,
  getLocalDateKey,
  isTaskOverdue,
  zonedDateTimeToUtc,
} from "@/lib/time";

describe("time utils", () => {
  it("mengonversi tanggal & jam lokal Asia/Jakarta ke UTC dan format tampilannya", () => {
    const utc = zonedDateTimeToUtc("2026-12-15", "09:30", "Asia/Jakarta");
    expect(utc.toISOString()).toBe("2026-12-15T02:30:00.000Z");
    expect(formatTimeDisplay(utc, "Asia/Jakarta", "24h")).toBe("09:30");
    expect(getLocalDateKey(utc, "Asia/Jakarta")).toBe("2026-12-15");
  });

  it("mengelompokkan tenggat dan mendeteksi tugas terlambat", () => {
    const now = new Date("2026-12-15T05:00:00.000Z"); // 12:00 WIB
    expect(
      getDueBucket("2026-12-14T10:00:00.000Z", "Asia/Jakarta", now),
    ).toBe("overdue");
    expect(
      getDueBucket("2026-12-15T10:00:00.000Z", "Asia/Jakarta", now),
    ).toBe("today");
    expect(
      getDueBucket("2026-12-16T10:00:00.000Z", "Asia/Jakarta", now),
    ).toBe("tomorrow");

    expect(
      isTaskOverdue(
        "2026-12-15T04:00:00.000Z", // 11:00 WIB < 12:00 WIB
        true,
        "todo",
        "Asia/Jakarta",
        now,
      ),
    ).toBe(true);
    expect(
      isTaskOverdue(
        "2026-12-15T04:00:00.000Z",
        true,
        "done",
        "Asia/Jakarta",
        now,
      ),
    ).toBe(false);
  });

  it("memformat durasi ringkas", () => {
    expect(formatDurationCompact(5400)).toBe("1j 30m");
    expect(formatDurationCompact(1500)).toBe("25m");
  });

  it("memformat jam lengkap dengan detik dan menyertakan nama pada sapaan", () => {
    const dt = new Date("2026-12-16T02:21:38.000Z"); // 09:21:38 WIB
    expect(formatClockWithSeconds(dt, "Asia/Jakarta", "24h")).toBe("09:21:38");
    expect(formatClockWithSeconds(dt, "Asia/Jakarta", "12h")).toMatch(/09:21:38/);
    expect(getGreetingByHour(dt, "Asia/Jakarta")).toBe("Selamat pagi");
    expect(getGreetingByHour(dt, "Asia/Jakarta", "Budi")).toBe("Selamat pagi, Budi");
    expect(getGreetingByHour(dt, "Asia/Jakarta", "   ")).toBe("Selamat pagi");
  });
});
