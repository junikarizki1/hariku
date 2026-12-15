"use client";

import * as React from "react";
import { formatInTimeZone } from "date-fns-tz";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { buildRRuleString, type SimpleFreq } from "@/lib/recurrence";
import { getLocalDateKey, zonedDateTimeToUtc } from "@/lib/time";
import { useAreas } from "@/lib/queries/use-areas";
import {
  useCreateEvent,
  useDeleteEvent,
  useUpdateEvent,
} from "@/lib/queries/use-events";
import { useSettings } from "@/lib/queries/use-settings";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { CalendarEvent } from "@/types/database";

const WEEKDAY_LABELS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const RRULE_DAY_TO_JS: Record<string, number> = {
  SU: 0,
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
};

function parseWeekdaysFromRRule(rrule: string | null, fallbackDate: Date | null): number[] {
  if (rrule) {
    const match = rrule.match(/BYDAY=([A-Z,]+)/i);
    if (match) {
      const parsed = match[1]
        .toUpperCase()
        .split(",")
        .map((code) => RRULE_DAY_TO_JS[code])
        .filter((idx): idx is number => idx !== undefined);
      if (parsed.length > 0) return parsed;
    }
  }
  return fallbackDate ? [fallbackDate.getDay()] : [];
}

function detectFreq(rrule: string | null): SimpleFreq {
  if (!rrule) return "NONE";
  if (rrule.includes("FREQ=DAILY")) return "DAILY";
  if (rrule.includes("FREQ=WEEKLY")) return "WEEKLY";
  if (rrule.includes("FREQ=MONTHLY")) return "MONTHLY";
  if (rrule.includes("FREQ=YEARLY")) return "YEARLY";
  return "NONE";
}

function EventFormBody({
  event,
  occurrenceDate,
  defaultDate,
  defaultAreaId,
  onClose,
}: {
  event: CalendarEvent | null;
  occurrenceDate?: Date | null;
  defaultDate?: string;
  defaultAreaId?: string | null;
  onClose: () => void;
}) {
  const { data: areas = [] } = useAreas();
  const { data: settings } = useSettings();
  const createEvent = useCreateEvent();
  const updateEvent = useUpdateEvent();
  const deleteEvent = useDeleteEvent();

  const timezone = settings?.timezone ?? "Asia/Jakarta";

  const initialRefStart = event
    ? occurrenceDate ?? new Date(event.starts_at)
    : null;
  const initialRefEnd =
    event && initialRefStart
      ? new Date(
          initialRefStart.getTime() +
            Math.max(
              0,
              event.ends_at
                ? new Date(event.ends_at).getTime() -
                    new Date(event.starts_at).getTime()
                : 60 * 60 * 1000,
            ),
        )
      : null;

  const fallbackDate = defaultDate ?? getLocalDateKey(new Date(), timezone);

  const [title, setTitle] = React.useState(event?.title ?? "");
  const [areaId, setAreaId] = React.useState(
    event ? event.area_id ?? "" : defaultAreaId ?? "",
  );
  const [location, setLocation] = React.useState(event?.location ?? "");
  const [notes, setNotes] = React.useState(event?.notes ?? "");
  const [allDay, setAllDay] = React.useState(event?.all_day ?? false);
  const [startDate, setStartDate] = React.useState(
    initialRefStart ? getLocalDateKey(initialRefStart, timezone) : fallbackDate,
  );
  const [startTime, setStartTime] = React.useState(
    initialRefStart
      ? formatInTimeZone(initialRefStart, timezone, "HH:mm")
      : "09:00",
  );
  const [endDate, setEndDate] = React.useState(
    initialRefEnd ? getLocalDateKey(initialRefEnd, timezone) : fallbackDate,
  );
  const [endTime, setEndTime] = React.useState(
    initialRefEnd
      ? formatInTimeZone(initialRefEnd, timezone, "HH:mm")
      : "10:00",
  );
  const [freq, setFreq] = React.useState<SimpleFreq>(
    event ? detectFreq(event.rrule) : "NONE",
  );
  const [weekdays, setWeekdays] = React.useState<number[]>(() =>
    parseWeekdaysFromRRule(event?.rrule ?? null, initialRefStart),
  );
  const [untilDate, setUntilDate] = React.useState(
    event?.rrule_until ? getLocalDateKey(event.rrule_until, timezone) : "",
  );
  const [reminderOffset, setReminderOffset] = React.useState(
    event
      ? event.reminder_offsets.length > 0
        ? String(event.reminder_offsets[0])
        : ""
      : "10",
  );
  const [editScope, setEditScope] = React.useState<"single" | "series">(
    event?.rrule && occurrenceDate ? "single" : "series",
  );

  const toggleWeekday = (day: number) => {
    setWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !startDate) {
      toast.error("Judul dan tanggal mulai wajib diisi");
      return;
    }

    const startsAt = allDay
      ? zonedDateTimeToUtc(startDate, "00:00", timezone).toISOString()
      : zonedDateTimeToUtc(startDate, startTime || "09:00", timezone).toISOString();

    const endsAt = allDay
      ? zonedDateTimeToUtc(endDate || startDate, "23:59", timezone).toISOString()
      : zonedDateTimeToUtc(
          endDate || startDate,
          endTime || "10:00",
          timezone,
        ).toISOString();

    const reminderOffsets =
      reminderOffset !== "" ? [Number(reminderOffset)] : [];
    const rruleUntil = untilDate
      ? zonedDateTimeToUtc(untilDate, "23:59", timezone)
      : null;
    const rrule = buildRRuleString({
      freq,
      weekdays: freq === "WEEKLY" ? weekdays : undefined,
      until: rruleUntil,
    });

    if (!event) {
      createEvent.mutate(
        {
          title: title.trim(),
          area_id: areaId || null,
          location: location.trim() || null,
          notes: notes.trim() || null,
          starts_at: startsAt,
          ends_at: endsAt,
          all_day: allDay,
          rrule,
          rrule_until: rruleUntil ? rruleUntil.toISOString() : null,
          reminder_offsets: reminderOffsets,
        },
        {
          onSuccess: () => {
            toast.success("Acara ditambahkan");
            onClose();
          },
        },
      );
      return;
    }

    if (event.rrule && occurrenceDate && editScope === "single") {
      const nextExceptions = Array.from(
        new Set([...(event.exceptions ?? []), occurrenceDate.toISOString()]),
      );
      try {
        await updateEvent.mutateAsync({
          id: event.id,
          exceptions: nextExceptions,
        });
        await createEvent.mutateAsync({
          title: title.trim(),
          area_id: areaId || null,
          location: location.trim() || null,
          notes: notes.trim() || null,
          starts_at: startsAt,
          ends_at: endsAt,
          all_day: allDay,
          rrule: null,
          reminder_offsets: reminderOffsets,
        });
        toast.success("Instans acara diperbarui");
        onClose();
      } catch {
        // Error sudah ditangani oleh onError masing-masing mutasi
      }
      return;
    }

    updateEvent.mutate(
      {
        id: event.id,
        title: title.trim(),
        area_id: areaId || null,
        location: location.trim() || null,
        notes: notes.trim() || null,
        starts_at: startsAt,
        ends_at: endsAt,
        all_day: allDay,
        rrule,
        rrule_until: rruleUntil ? rruleUntil.toISOString() : null,
        reminder_offsets: reminderOffsets,
      },
      {
        onSuccess: () => {
          toast.success("Jadwal diperbarui");
          onClose();
        },
      },
    );
  };

  const handleDelete = () => {
    if (!event) return;
    if (event.rrule && occurrenceDate && editScope === "single") {
      const nextExceptions = Array.from(
        new Set([...(event.exceptions ?? []), occurrenceDate.toISOString()]),
      );
      updateEvent.mutate(
        { id: event.id, exceptions: nextExceptions },
        {
          onSuccess: () => {
            toast.success("Instans acara dihapus");
            onClose();
          },
        },
      );
      return;
    }
    deleteEvent.mutate(event.id, {
      onSuccess: () => {
        toast.success("Acara dihapus");
        onClose();
      },
    });
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{event ? "Detail Acara" : "Acara Baru"}</DialogTitle>
        <DialogDescription>
          Atur waktu, perulangan RRULE, lokasi, dan pengingat Web Push.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-4">
        {event?.rrule && occurrenceDate && (
          <div className="rounded-lg border border-border bg-muted/50 p-3 space-y-2">
            <p className="text-xs font-medium">Acara berulang — pilih cakupan:</p>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={editScope === "single" ? "default" : "outline"}
                onClick={() => setEditScope("single")}
              >
                Hanya yang ini
              </Button>
              <Button
                type="button"
                size="sm"
                variant={editScope === "series" ? "default" : "outline"}
                onClick={() => setEditScope("series")}
              >
                Semua yang akan datang
              </Button>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="ev-title">Judul</Label>
          <Input
            id="ev-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Mis. Kuliah Pemrograman Web"
            required
          />
        </div>

        <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
          <Label htmlFor="ev-allday" className="cursor-pointer">
            Acara seharian
          </Label>
          <Switch id="ev-allday" checked={allDay} onCheckedChange={setAllDay} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="ev-start-date">Tanggal Mulai</Label>
            <Input
              id="ev-start-date"
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (!endDate || endDate < e.target.value) {
                  setEndDate(e.target.value);
                }
              }}
              required
            />
          </div>
          {!allDay && (
            <div className="space-y-1.5">
              <Label htmlFor="ev-start-time">Jam Mulai</Label>
              <Input
                id="ev-start-time"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="ev-end-date">Tanggal Selesai</Label>
            <Input
              id="ev-end-date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          {!allDay && (
            <div className="space-y-1.5">
              <Label htmlFor="ev-end-time">Jam Selesai</Label>
              <Input
                id="ev-end-time"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="ev-area">Area</Label>
            <Select
              id="ev-area"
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

          <div className="space-y-1.5">
            <Label htmlFor="ev-reminder">Pengingat</Label>
            <Select
              id="ev-reminder"
              value={reminderOffset}
              onChange={(e) => setReminderOffset(e.target.value)}
            >
              <option value="">Tanpa pengingat</option>
              <option value="0">Saat acara mulai</option>
              <option value="10">10 menit sebelumnya</option>
              <option value="30">30 menit sebelumnya</option>
              <option value="60">1 jam sebelumnya</option>
              <option value="1440">1 hari sebelumnya</option>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="ev-repeat">Perulangan</Label>
            <Select
              id="ev-repeat"
              value={freq}
              onChange={(e) => setFreq(e.target.value as SimpleFreq)}
            >
              <option value="NONE">Tidak berulang</option>
              <option value="DAILY">Harian</option>
              <option value="WEEKLY">Mingguan</option>
              <option value="MONTHLY">Bulanan</option>
              <option value="YEARLY">Tahunan</option>
            </Select>
          </div>

          {freq !== "NONE" && (
            <div className="space-y-1.5">
              <Label htmlFor="ev-until">Berakhir Tanggal (Opsional)</Label>
              <Input
                id="ev-until"
                type="date"
                value={untilDate}
                onChange={(e) => setUntilDate(e.target.value)}
              />
            </div>
          )}
        </div>

        {freq === "WEEKLY" && (
          <div className="space-y-1.5">
            <Label>Pilih Hari</Label>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAY_LABELS.map((lbl, idx) => {
                const active = weekdays.includes(idx);
                return (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => toggleWeekday(idx)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background hover:bg-accent"
                    }`}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="ev-location">Lokasi / Tautan</Label>
          <Input
            id="ev-location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Ruang Rapat / Google Meet (opsional)"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ev-notes">Catatan</Label>
          <Textarea
            id="ev-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Detail acara (opsional)"
          />
        </div>

        <div className="flex items-center justify-between pt-2">
          {event ? (
            <Button type="button" variant="destructive" size="sm" onClick={handleDelete}>
              <Trash2 className="h-4 w-4" />
              Hapus
            </Button>
          ) : (
            <div />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit">Simpan</Button>
          </div>
        </div>
      </form>
    </>
  );
}

export function EventFormDialog({
  open,
  onOpenChange,
  event,
  occurrenceDate,
  defaultDate,
  defaultAreaId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event: CalendarEvent | null;
  occurrenceDate?: Date | null;
  defaultDate?: string;
  defaultAreaId?: string | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <EventFormBody
          key={`${event?.id ?? "new"}-${occurrenceDate?.toISOString() ?? ""}-${defaultDate ?? ""}`}
          event={event}
          occurrenceDate={occurrenceDate}
          defaultDate={defaultDate}
          defaultAreaId={defaultAreaId}
          onClose={() => onOpenChange(false)}
        />
      )}
    </Dialog>
  );
}
