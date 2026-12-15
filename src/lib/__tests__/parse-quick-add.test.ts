import { describe, expect, it } from "vitest";
import { parseQuickAdd } from "@/lib/parse-quick-add";
import { formatInTimeZone } from "date-fns-tz";

const AREAS = [
  { id: "area-kerja", name: "Kerja" },
  { id: "area-kuliah", name: "Kuliah" },
  { id: "area-usaha", name: "Usaha" },
  { id: "area-pribadi", name: "Pribadi" },
];

describe("parseQuickAdd", () => {
  // 2026-12-15 08:00 WIB = 2026-12-15 01:00 UTC (Selasa)
  const fixedNow = new Date("2026-12-15T01:00:00.000Z");

  it("mem-parsing sintaks lengkap dari PRD: kirim laporan besok jam 10 !p1 #kerja", () => {
    const res = parseQuickAdd("kirim laporan besok jam 10 !p1 #kerja", {
      areas: AREAS,
      timezone: "Asia/Jakarta",
      now: fixedNow,
    });

    expect(res.kind).toBe("task");
    expect(res.title).toBe("kirim laporan");
    expect(res.priority).toBe(1);
    expect(res.areaId).toBe("area-kerja");
    expect(res.areaName).toBe("Kerja");
    expect(res.dueHasTime).toBe(true);
    expect(res.dueAt).not.toBeNull();
    expect(
      formatInTimeZone(new Date(res.dueAt!), "Asia/Jakarta", "yyyy-MM-dd HH:mm"),
    ).toBe("2026-12-16 10:00");
  });

  it("mengenali prefiks n: untuk catatan dan e: untuk jadwal", () => {
    const note = parseQuickAdd("n: ide produk baru #usaha #riset", {
      areas: AREAS,
      timezone: "Asia/Jakarta",
      now: fixedNow,
    });
    expect(note.kind).toBe("note");
    expect(note.title).toBe("ide produk baru");
    expect(note.areaId).toBe("area-usaha");
    expect(note.labels).toEqual(["riset"]);

    const event = parseQuickAdd("e: rapat tim jumat jam 15:30", {
      areas: AREAS,
      timezone: "Asia/Jakarta",
      now: fixedNow,
    });
    expect(event.kind).toBe("event");
    expect(event.title).toBe("rapat tim");
    expect(event.dueHasTime).toBe(true);
    expect(
      formatInTimeZone(new Date(event.dueAt!), "Asia/Jakarta", "yyyy-MM-dd HH:mm"),
    ).toBe("2026-12-18 15:30");
  });

  it("menangani lusa tanpa jam dan prioritas P2", () => {
    const res = parseQuickAdd("bayar listrik lusa !p2", {
      areas: AREAS,
      timezone: "Asia/Jakarta",
      now: fixedNow,
    });
    expect(res.priority).toBe(2);
    expect(res.dueHasTime).toBe(false);
    expect(
      formatInTimeZone(new Date(res.dueAt!), "Asia/Jakarta", "yyyy-MM-dd"),
    ).toBe("2026-12-17");
  });
});
