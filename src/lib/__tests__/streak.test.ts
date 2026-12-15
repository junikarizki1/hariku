import { describe, expect, it } from "vitest";
import { calculateHabitStreak } from "@/lib/streak";

describe("calculateHabitStreak", () => {
  it("menghitung streak harian dengan benar termasuk hari ini belum dicentang", () => {
    const habit = {
      kind: "check" as const,
      target: null,
      schedule_days: [0, 1, 2, 3, 4, 5, 6],
      weekly_target: null,
    };
    const logs = [
      { log_date: "2026-12-14", value: 1 },
      { log_date: "2026-12-13", value: 1 },
      { log_date: "2026-12-12", value: 1 },
    ];
    expect(calculateHabitStreak(habit, logs, "2026-12-15")).toEqual({
      current: 3,
      longest: 3,
    });

    // Jika hari ini juga dicentang, streak menjadi 4
    expect(
      calculateHabitStreak(
        habit,
        [...logs, { log_date: "2026-12-15", value: 1 }],
        "2026-12-15",
      ),
    ).toEqual({
      current: 4,
      longest: 4,
    });
  });

  it("tidak memutus streak pada hari yang tidak dijadwalkan (Sen/Rab/Jum)", () => {
    // 2026-12-14 = Senin, 2026-12-11 = Jumat, 2026-12-09 = Rabu
    const habit = {
      kind: "check" as const,
      target: null,
      schedule_days: [1, 3, 5],
      weekly_target: null,
    };
    const logs = [
      { log_date: "2026-12-14", value: 1 },
      { log_date: "2026-12-11", value: 1 },
      { log_date: "2026-12-09", value: 1 },
    ];
    // 2026-12-15 = Selasa (tidak dijadwalkan): streak tetap 3
    expect(calculateHabitStreak(habit, logs, "2026-12-15")).toEqual({
      current: 3,
      longest: 3,
    });
  });

  it("menghitung streak untuk kebiasaan bertipe angka (target >= 8)", () => {
    const habit = {
      kind: "count" as const,
      target: 8,
      schedule_days: [0, 1, 2, 3, 4, 5, 6],
      weekly_target: null,
    };
    const logs = [
      { log_date: "2026-12-15", value: 8 },
      { log_date: "2026-12-14", value: 5 }, // belum memenuhi target -> putus
      { log_date: "2026-12-13", value: 9 },
      { log_date: "2026-12-12", value: 8 },
    ];
    expect(calculateHabitStreak(habit, logs, "2026-12-15")).toEqual({
      current: 1,
      longest: 2,
    });
  });

  it("menghitung streak mingguan (X kali per minggu)", () => {
    const habit = {
      kind: "check" as const,
      target: null,
      schedule_days: [0, 1, 2, 3, 4, 5, 6],
      weekly_target: 2,
    };
    const logs = [
      // Minggu 7-13 Des: 2 kali
      { log_date: "2026-12-08", value: 1 },
      { log_date: "2026-12-10", value: 1 },
      // Minggu 14-20 Des: 2 kali
      { log_date: "2026-12-14", value: 1 },
      { log_date: "2026-12-15", value: 1 },
    ];
    expect(calculateHabitStreak(habit, logs, "2026-12-15")).toEqual({
      current: 2,
      longest: 2,
    });
  });
});
