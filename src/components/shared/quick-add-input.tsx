"use client";

import * as React from "react";
import { Calendar, CheckSquare, NotebookPen } from "lucide-react";
import { toast } from "sonner";
import { parseQuickAdd } from "@/lib/parse-quick-add";
import { formatShortDue, zonedDateTimeToUtc, getLocalDateKey } from "@/lib/time";
import { useAreas } from "@/lib/queries/use-areas";
import { useSettings } from "@/lib/queries/use-settings";
import { useCreateTask } from "@/lib/queries/use-tasks";
import { useCreateNote } from "@/lib/queries/use-notes";
import { useCreateEvent } from "@/lib/queries/use-events";
import { useAppState } from "@/components/providers/app-state-provider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

export function QuickAddInput({
  placeholder = "Tambah cepat: ketik tugas, atau n: catatan, e: jadwal (Enter)",
  onCreated,
  autoFocus = false,
  defaultText = "",
}: {
  placeholder?: string;
  onCreated?: () => void;
  autoFocus?: boolean;
  defaultText?: string;
}) {
  const [text, setText] = React.useState(defaultText);
  const { data: areas = [] } = useAreas();
  const { data: settings } = useSettings();
  const { selectedAreaId } = useAppState();
  const createTask = useCreateTask();
  const createNote = useCreateNote();
  const createEvent = useCreateEvent();

  const timezone = settings?.timezone ?? "Asia/Jakarta";
  const timeFormat = settings?.time_format ?? "24h";

  const parsed = React.useMemo(
    () =>
      parseQuickAdd(text, {
        areas: areas.map((a) => ({ id: a.id, name: a.name })),
        timezone,
      }),
    [text, areas, timezone],
  );

  const resolvedAreaId =
    parsed.areaId ?? (selectedAreaId !== "all" ? selectedAreaId : null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;

    if (parsed.kind === "note") {
      const title = parsed.title || text.replace(/^n:\s*/i, "").trim();
      createNote.mutate(
        {
          title: null,
          body: title,
          area_id: resolvedAreaId,
          tags: parsed.labels,
        },
        {
          onSuccess: () => {
            toast.success("Catatan disimpan");
            setText("");
            onCreated?.();
          },
        },
      );
      return;
    }

    if (parsed.kind === "event") {
      const title = parsed.title || "Acara baru";
      const startsAt =
        parsed.dueAt ??
        zonedDateTimeToUtc(getLocalDateKey(new Date(), timezone), "09:00", timezone).toISOString();
      const endsAt = new Date(
        new Date(startsAt).getTime() + 60 * 60 * 1000,
      ).toISOString();
      createEvent.mutate(
        {
          title,
          area_id: resolvedAreaId,
          starts_at: startsAt,
          ends_at: endsAt,
          all_day: !parsed.dueHasTime && !parsed.dueAt,
        },
        {
          onSuccess: () => {
            toast.success(`Jadwal "${title}" ditambahkan`);
            setText("");
            onCreated?.();
          },
        },
      );
      return;
    }

    const title = parsed.title || text.trim();
    createTask.mutate(
      {
        title,
        area_id: resolvedAreaId,
        priority: parsed.priority,
        due_at: parsed.dueAt,
        due_has_time: parsed.dueHasTime,
        labels: parsed.labels,
      },
      {
        onSuccess: () => {
          toast.success(`Tugas "${title}" ditambahkan`);
          setText("");
          onCreated?.();
        },
      },
    );
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <div className="flex gap-2">
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder}
          autoFocus={autoFocus}
          aria-label="Input tambah cepat"
        />
        <Button type="submit" disabled={!text.trim()}>
          Simpan
        </Button>
      </div>

      {text.trim().length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <Badge variant="default" className="gap-1">
            {parsed.kind === "task" && <CheckSquare className="h-3 w-3" />}
            {parsed.kind === "note" && <NotebookPen className="h-3 w-3" />}
            {parsed.kind === "event" && <Calendar className="h-3 w-3" />}
            {parsed.kind === "task"
              ? "Tugas"
              : parsed.kind === "note"
                ? "Catatan"
                : "Jadwal"}
          </Badge>

          {parsed.kind === "task" && parsed.priority < 4 && (
            <Badge
              variant={parsed.priority === 1 ? "destructive" : "secondary"}
            >
              P{parsed.priority}
            </Badge>
          )}

          {parsed.areaName && <Badge variant="outline">#{parsed.areaName}</Badge>}

          {parsed.dueAt && (
            <Badge variant="secondary">
              {formatShortDue(parsed.dueAt, parsed.dueHasTime, timezone, timeFormat)}
            </Badge>
          )}

          {parsed.labels.map((lbl) => (
            <Badge key={lbl} variant="outline">
              #{lbl}
            </Badge>
          ))}
        </div>
      )}
    </form>
  );
}
