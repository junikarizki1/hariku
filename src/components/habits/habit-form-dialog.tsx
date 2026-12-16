"use client";

import * as React from "react";
import { toast } from "sonner";
import { useAreas } from "@/lib/queries/use-areas";
import { useCreateHabit } from "@/lib/queries/use-habits";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import type { HabitKind } from "@/types/database";

const HABIT_COLORS = [
  "#22c55e",
  "#6366f1",
  "#0ea5e9",
  "#f59e0b",
  "#ec4899",
  "#14b8a6",
];

const DAYS = [
  { idx: 1, label: "Sen" },
  { idx: 2, label: "Sel" },
  { idx: 3, label: "Rab" },
  { idx: 4, label: "Kam" },
  { idx: 5, label: "Jum" },
  { idx: 6, label: "Sab" },
  { idx: 0, label: "Min" },
];

function HabitFormBody({
  defaultAreaId,
  onClose,
}: {
  defaultAreaId?: string | null;
  onClose: () => void;
}) {
  const { data: areas = [] } = useAreas();
  const createHabit = useCreateHabit();

  const [name, setName] = React.useState("");
  const [areaId, setAreaId] = React.useState(defaultAreaId ?? "");
  const [color, setColor] = React.useState(HABIT_COLORS[0]);
  const [kind, setKind] = React.useState<HabitKind>("check");
  const [target, setTarget] = React.useState("8");
  const [unit, setUnit] = React.useState("gelas");
  const [freqMode, setFreqMode] = React.useState<"days" | "weekly">("days");
  const [scheduleDays, setScheduleDays] = React.useState<number[]>([
    0, 1, 2, 3, 4, 5, 6,
  ]);
  const [weeklyTarget, setWeeklyTarget] = React.useState("3");
  const [reminderTime, setReminderTime] = React.useState("");

  const toggleDay = (d: number) => {
    setScheduleDays((prev) =>
      prev.includes(d)
        ? prev.length > 1
          ? prev.filter((x) => x !== d)
          : prev
        : [...prev, d],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    createHabit.mutate(
      {
        name: name.trim(),
        area_id: areaId || null,
        color,
        kind,
        target: kind === "count" ? Math.max(1, Number(target) || 1) : null,
        unit: kind === "count" ? unit.trim() || "kali" : null,
        schedule_days: scheduleDays,
        weekly_target:
          freqMode === "weekly"
            ? Math.max(1, Math.min(7, Number(weeklyTarget) || 3))
            : null,
        reminder_time: reminderTime ? `${reminderTime}:00` : null,
      },
      {
        onSuccess: () => {
          toast.success("Kebiasaan ditambahkan");
          onClose();
        },
      },
    );
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Kebiasaan Baru</DialogTitle>
        <DialogDescription>
          Bangun rutinitas harian, hari tertentu, atau target mingguan.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="hab-name">Nama Kebiasaan</Label>
          <Input
            id="hab-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Mis. Minum air 8 gelas / Olahraga"
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="hab-kind">Tipe Target</Label>
            <Select
              id="hab-kind"
              value={kind}
              onChange={(e) => setKind(e.target.value as HabitKind)}
            >
              <option value="check">Centang (Selesai/Belum)</option>
              <option value="count">Angka (Mis. 8 gelas)</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hab-area">Area</Label>
            <Select
              id="hab-area"
              value={areaId}
              onChange={(e) => setAreaId(e.target.value)}
            >
              <option value="">Tanpa Area</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {kind === "count" && (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="hab-target">Target Harian</Label>
              <Input
                id="hab-target"
                type="number"
                min={1}
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="hab-unit">Satuan</Label>
              <Input
                id="hab-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="gelas, menit, halaman"
              />
            </div>
          </div>
        )}

        <div className="space-y-2">
          <Label>Frekuensi</Label>
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              size="sm"
              variant={freqMode === "days" ? "default" : "outline"}
              onClick={() => setFreqMode("days")}
            >
              Hari Tertentu / Harian
            </Button>
            <Button
              type="button"
              size="sm"
              variant={freqMode === "weekly" ? "default" : "outline"}
              onClick={() => setFreqMode("weekly")}
            >
              X Kali / Minggu
            </Button>
          </div>

          {freqMode === "days" ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {DAYS.map((d) => {
                const active = scheduleDays.includes(d.idx);
                return (
                  <button
                    key={d.idx}
                    type="button"
                    onClick={() => toggleDay(d.idx)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background"
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-2 pt-1">
              <Input
                type="number"
                min={1}
                max={7}
                value={weeklyTarget}
                onChange={(e) => setWeeklyTarget(e.target.value)}
                className="w-24"
              />
              <span className="text-sm text-muted-foreground">kali per minggu</span>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="hab-reminder">Jam Pengingat (Opsional)</Label>
          <Input
            id="hab-reminder"
            type="time"
            value={reminderTime}
            onChange={(e) => setReminderTime(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label>Warna</Label>
          <div className="flex gap-2">
            {HABIT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Warna ${c}`}
                onClick={() => setColor(c)}
                className={`h-7 w-7 rounded-full border-2 cursor-pointer ${
                  color === c ? "border-foreground scale-110" : "border-transparent"
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit">Simpan</Button>
        </div>
      </form>
    </>
  );
}

export function HabitFormDialog({
  open,
  onOpenChange,
  defaultAreaId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultAreaId?: string | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <HabitFormBody
          defaultAreaId={defaultAreaId}
          onClose={() => onOpenChange(false)}
        />
      )}
    </Dialog>
  );
}
