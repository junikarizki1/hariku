"use client";

import * as React from "react";
import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from "date-fns";
import { id as idLocale } from "date-fns/locale";
import {
  AlertTriangle,
  CalendarDays,
  CalendarRange,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  List,
  MapPin,
  Plus,
  Repeat,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  detectConflictingEventIds,
  expandEventOccurrences,
  type EventOccurrence,
} from "@/lib/recurrence";
import { formatTimeDisplay, getLocalDateKey } from "@/lib/time";
import { useAreas } from "@/lib/queries/use-areas";
import { useEvents } from "@/lib/queries/use-events";
import { useSettings } from "@/lib/queries/use-settings";
import { useTasks } from "@/lib/queries/use-tasks";
import { useAppState } from "@/components/providers/app-state-provider";
import { EventFormDialog } from "@/components/calendar/event-form-dialog";
import { TaskFormDialog } from "@/components/tasks/task-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs } from "@/components/ui/tabs";
import type { CalendarEvent, Task } from "@/types/database";

const subscribeResize = (cb: () => void) => {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
};

export default function SchedulePage() {
  const { data: events = [], isLoading } = useEvents();
  const { data: tasks = [] } = useTasks();
  const { data: areas = [] } = useAreas();
  const { data: settings } = useSettings();
  const { selectedAreaId } = useAppState();

  const isMobile = React.useSyncExternalStore(
    subscribeResize,
    () => window.innerWidth < 768,
    () => false,
  );
  const [userViewMode, setViewMode] = React.useState<
    "month" | "week" | "agenda" | null
  >(null);
  const viewMode = userViewMode ?? (isMobile ? "agenda" : "month");
  const [cursorDate, setCursorDate] = React.useState(() => new Date());
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingEvent, setEditingEvent] = React.useState<CalendarEvent | null>(
    null,
  );
  const [editingOccDate, setEditingOccDate] = React.useState<Date | null>(null);
  const [defaultCreateDate, setDefaultCreateDate] = React.useState<
    string | undefined
  >(undefined);
  const [editingTask, setEditingTask] = React.useState<Task | null>(null);
  const [taskDialogOpen, setTaskDialogOpen] = React.useState(false);

  const timezone = settings?.timezone ?? "Asia/Jakarta";
  const timeFormat = settings?.time_format ?? "24h";
  const weekStartsOn = (settings?.week_starts_on === 0 ? 0 : 1) as 0 | 1;

  const areaMap = React.useMemo(
    () => new Map(areas.map((a) => [a.id, a])),
    [areas],
  );

  const filteredEvents = React.useMemo(
    () =>
      events.filter(
        (e) => selectedAreaId === "all" || e.area_id === selectedAreaId,
      ),
    [events, selectedAreaId],
  );

  const filteredDueTasks = React.useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.due_at &&
          t.status !== "done" &&
          (selectedAreaId === "all" || t.area_id === selectedAreaId),
      ),
    [tasks, selectedAreaId],
  );

  const { rangeStart, rangeEnd, gridDays } = React.useMemo(() => {
    if (viewMode === "week") {
      const start = startOfWeek(cursorDate, { weekStartsOn });
      const end = endOfWeek(cursorDate, { weekStartsOn });
      const days: Date[] = [];
      for (let i = 0; i < 7; i++) days.push(addDays(start, i));
      return { rangeStart: start, rangeEnd: end, gridDays: days };
    }
    if (viewMode === "agenda") {
      const start = new Date(cursorDate);
      start.setHours(0, 0, 0, 0);
      const end = addDays(start, 30);
      const days: Date[] = [];
      for (let i = 0; i <= 30; i++) days.push(addDays(start, i));
      return { rangeStart: start, rangeEnd: end, gridDays: days };
    }
    const mStart = startOfMonth(cursorDate);
    const mEnd = endOfMonth(cursorDate);
    const start = startOfWeek(mStart, { weekStartsOn });
    const end = endOfWeek(mEnd, { weekStartsOn });
    const days: Date[] = [];
    let cur = start;
    while (cur <= end) {
      days.push(cur);
      cur = addDays(cur, 1);
    }
    return { rangeStart: start, rangeEnd: end, gridDays: days };
  }, [cursorDate, viewMode, weekStartsOn]);

  const occurrences = React.useMemo(
    () => expandEventOccurrences(filteredEvents, rangeStart, rangeEnd),
    [filteredEvents, rangeStart, rangeEnd],
  );

  const conflictIds = React.useMemo(
    () => detectConflictingEventIds(occurrences),
    [occurrences],
  );

  const occurrencesByDate = React.useMemo(() => {
    const map = new Map<string, EventOccurrence[]>();
    for (const occ of occurrences) {
      const key = getLocalDateKey(occ.occurrenceStart, timezone);
      const arr = map.get(key) ?? [];
      arr.push(occ);
      map.set(key, arr);
    }
    return map;
  }, [occurrences, timezone]);

  const tasksByDate = React.useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of filteredDueTasks) {
      if (!t.due_at) continue;
      const key = getLocalDateKey(t.due_at, timezone);
      const arr = map.get(key) ?? [];
      arr.push(t);
      map.set(key, arr);
    }
    return map;
  }, [filteredDueTasks, timezone]);

  const openCreate = (dateKey?: string) => {
    setEditingEvent(null);
    setEditingOccDate(null);
    setDefaultCreateDate(dateKey);
    setDialogOpen(true);
  };

  const openEditOccurrence = (occ: EventOccurrence) => {
    setEditingEvent(occ.event);
    setEditingOccDate(occ.isRecurringInstance ? occ.occurrenceStart : null);
    setDialogOpen(true);
  };

  const stepPrev = () => {
    if (viewMode === "month") setCursorDate((d) => subMonths(d, 1));
    else if (viewMode === "week") setCursorDate((d) => subWeeks(d, 1));
    else setCursorDate((d) => addDays(d, -14));
  };

  const stepNext = () => {
    if (viewMode === "month") setCursorDate((d) => addMonths(d, 1));
    else if (viewMode === "week") setCursorDate((d) => addWeeks(d, 1));
    else setCursorDate((d) => addDays(d, 14));
  };

  const today = new Date();
  const todayKey = getLocalDateKey(today, timezone);
  const weekdayHeaders =
    weekStartsOn === 1
      ? ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]
      : ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Jadwal</h1>
          <p className="text-sm text-muted-foreground">
            Kalender acara, tugas bertenggat, dan deteksi bentrok waktu.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Tabs
            value={viewMode}
            onValueChange={(v) => setViewMode(v as "month" | "week" | "agenda")}
            options={[
              {
                value: "month",
                label: "Bulan",
                icon: <CalendarDays className="h-4 w-4" />,
              },
              {
                value: "week",
                label: "Minggu",
                icon: <CalendarRange className="h-4 w-4" />,
              },
              { value: "agenda", label: "Agenda", icon: <List className="h-4 w-4" /> },
            ]}
          />
          <Button onClick={() => openCreate(getLocalDateKey(today, timezone))}>
            <Plus className="h-4 w-4" />
            Acara Baru
          </Button>
        </div>
      </div>

      {/* Navigasi periode */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="icon" onClick={stepPrev} aria-label="Periode sebelumnya">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setCursorDate(new Date())}>
            Hari Ini
          </Button>
          <Button variant="outline" size="icon" onClick={stepNext} aria-label="Periode berikutnya">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <h2 className="text-base sm:text-lg font-semibold">
          {format(cursorDate, "MMMM yyyy", { locale: idLocale })}
        </h2>

        {conflictIds.size > 0 ? (
          <Badge variant="destructive" className="gap-1">
            <AlertTriangle className="h-3.5 w-3.5" />
            Ada jadwal bentrok
          </Badge>
        ) : (
          <div className="hidden sm:block text-xs text-muted-foreground">
            Tidak ada bentrok
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="h-72 rounded-xl bg-muted animate-pulse" />
      ) : viewMode === "agenda" ? (
        <div className="space-y-3">
          {gridDays.every((day) => {
            const key = getLocalDateKey(day, timezone);
            return (
              (occurrencesByDate.get(key)?.length ?? 0) === 0 &&
              (tasksByDate.get(key)?.length ?? 0) === 0
            );
          }) ? (
            <Card className="p-8 text-center space-y-2">
              <p className="text-sm font-medium">Tidak ada acara 30 hari ke depan</p>
              <p className="text-xs text-muted-foreground">
                Klik &ldquo;Acara Baru&rdquo; atau tekan <kbd className="rounded bg-muted px-1.5 py-0.5">Q</kbd> lalu awali dengan <code>e:</code>.
              </p>
            </Card>
          ) : (
            gridDays.map((day) => {
              const key = getLocalDateKey(day, timezone);
              const dayOccs = occurrencesByDate.get(key) ?? [];
              const dayTasks = tasksByDate.get(key) ?? [];
              if (dayOccs.length === 0 && dayTasks.length === 0) return null;

              return (
                <Card key={key} className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">
                      {format(day, "EEEE, d MMMM", { locale: idLocale })}
                      {key === todayKey && (
                        <Badge variant="default" className="ml-2 text-[10px]">
                          Hari ini
                        </Badge>
                      )}
                    </h3>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openCreate(key)}
                      className="h-7 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tambah
                    </Button>
                  </div>

                  <div className="space-y-2">
                    {dayOccs.map((occ) => {
                      const area = occ.event.area_id
                        ? areaMap.get(occ.event.area_id)
                        : undefined;
                      const isConflict = conflictIds.has(
                        `${occ.event.id}:${occ.occurrenceStart.toISOString()}`,
                      );
                      return (
                        <button
                          key={`${occ.event.id}-${occ.occurrenceStart.toISOString()}`}
                          type="button"
                          onClick={() => openEditOccurrence(occ)}
                          className={cn(
                            "w-full text-left rounded-lg border p-3 transition-colors hover:border-primary/50 cursor-pointer flex items-start justify-between gap-3",
                            isConflict
                              ? "border-destructive/60 bg-destructive/5"
                              : "border-border bg-background",
                          )}
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{
                                  backgroundColor: area?.color ?? "#6366f1",
                                }}
                              />
                              <span className="text-sm font-medium">
                                {occ.event.title}
                              </span>
                              {occ.event.rrule && (
                                <Repeat className="h-3 w-3 text-muted-foreground" />
                              )}
                              {isConflict && (
                                <Badge variant="destructive" className="text-[10px]">
                                  Bentrok
                                </Badge>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                              <span>
                                {occ.event.all_day
                                  ? "Seharian"
                                  : `${formatTimeDisplay(
                                      occ.occurrenceStart,
                                      timezone,
                                      timeFormat,
                                    )} – ${formatTimeDisplay(
                                      occ.occurrenceEnd,
                                      timezone,
                                      timeFormat,
                                    )}`}
                              </span>
                              {occ.event.location && (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="h-3 w-3" />
                                  {occ.event.location}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}

                    {dayTasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setEditingTask(t);
                          setTaskDialogOpen(true);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg border border-dashed border-border bg-muted/40 px-3 py-2 text-left text-xs hover:border-primary/50 transition-colors cursor-pointer"
                      >
                        <CheckSquare className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span className="font-medium flex-1 truncate">{t.title}</span>
                        <Badge variant="outline" className="text-[10px]">
                          Tugas P{t.priority}
                        </Badge>
                      </button>
                    ))}
                  </div>
                </Card>
              );
            })
          )}
        </div>
      ) : (
        /* Grid Bulan atau Minggu */
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="grid grid-cols-7 border-b border-border bg-muted/50 text-center text-xs font-medium text-muted-foreground">
            {weekdayHeaders.map((h) => (
              <div key={h} className="py-2">
                {h}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-border">
            {gridDays.map((day) => {
              const key = getLocalDateKey(day, timezone);
              const dayOccs = occurrencesByDate.get(key) ?? [];
              const dayTasks = tasksByDate.get(key) ?? [];
              const isToday = key === todayKey;
              const inMonth = viewMode === "week" || isSameMonth(day, cursorDate);

              return (
                <div
                  key={key}
                  onClick={() => openCreate(key)}
                  className={cn(
                    "min-h-[96px] sm:min-h-[118px] p-1.5 space-y-1 cursor-pointer hover:bg-accent/30 transition-colors",
                    !inMonth && "bg-muted/30 text-muted-foreground",
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={cn(
                        "inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium",
                        isToday && "bg-primary text-primary-foreground",
                      )}
                    >
                      {format(day, "d")}
                    </span>
                  </div>

                  <div className="space-y-1">
                    {dayOccs.slice(0, 3).map((occ) => {
                      const area = occ.event.area_id
                        ? areaMap.get(occ.event.area_id)
                        : undefined;
                      const isConflict = conflictIds.has(
                        `${occ.event.id}:${occ.occurrenceStart.toISOString()}`,
                      );
                      return (
                        <button
                          key={`${occ.event.id}-${occ.occurrenceStart.toISOString()}`}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditOccurrence(occ);
                          }}
                          className={cn(
                            "block w-full truncate rounded px-1.5 py-0.5 text-left text-[11px] font-medium text-white cursor-pointer",
                            isConflict && "ring-2 ring-destructive",
                          )}
                          style={{
                            backgroundColor: area?.color ?? "#6366f1",
                          }}
                          title={
                            isConflict
                              ? `${occ.event.title} (Bentrok!)`
                              : occ.event.title
                          }
                        >
                          {!occ.event.all_day &&
                            `${formatTimeDisplay(
                              occ.occurrenceStart,
                              timezone,
                              timeFormat,
                            )} `}
                          {occ.event.title}
                        </button>
                      );
                    })}

                    {dayTasks.slice(0, 2).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingTask(t);
                          setTaskDialogOpen(true);
                        }}
                        className="block w-full truncate rounded border border-dashed border-primary/40 bg-primary/5 px-1.5 py-0.5 text-left text-[10px] text-foreground hover:bg-primary/15 cursor-pointer"
                        title={`Tugas: ${t.title}`}
                      >
                        ✓ {t.title}
                      </button>
                    ))}

                    {dayOccs.length + dayTasks.length > 4 && (
                      <div className="text-[10px] text-muted-foreground px-1">
                        +{dayOccs.length + dayTasks.length - 4} lainnya
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <EventFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        event={editingEvent}
        occurrenceDate={editingOccDate}
        defaultDate={defaultCreateDate}
        defaultAreaId={selectedAreaId !== "all" ? selectedAreaId : null}
      />

      <TaskFormDialog
        open={taskDialogOpen}
        onOpenChange={setTaskDialogOpen}
        task={editingTask}
      />
    </div>
  );
}
