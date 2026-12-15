"use client";

import Link from "next/link";
import { CalendarClock, Repeat, Timer } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatShortDue, isTaskOverdue } from "@/lib/time";
import { useToggleTaskDone, useUpdateTask } from "@/lib/queries/use-tasks";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import type { Area, Subtask, Task } from "@/types/database";

const PRIORITY_STYLE: Record<number, string> = {
  1: "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30",
  2: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  3: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  4: "bg-muted text-muted-foreground border-border",
};

export function TaskItem({
  task,
  area,
  subtasks = [],
  timezone = "Asia/Jakarta",
  timeFormat = "24h",
  onEdit,
}: {
  task: Task;
  area?: Area;
  subtasks?: Subtask[];
  timezone?: string;
  timeFormat?: "12h" | "24h";
  onEdit?: (task: Task) => void;
}) {
  const toggleDone = useToggleTaskDone();
  const updateTask = useUpdateTask();

  const done = task.status === "done";
  const overdue = isTaskOverdue(
    task.due_at,
    task.due_has_time,
    task.status,
    timezone,
  );
  const doneSubCount = subtasks.filter((s) => s.done).length;

  const handleToggle = () => {
    const prevStatus = task.status;
    const prevCompletedAt = task.completed_at;
    toggleDone.mutate(task, {
      onSuccess: ({ nextDone, nextInstance }) => {
        toast.success(
          nextDone
            ? nextInstance
              ? "Tugas selesai & jadwal berikutnya dibuat"
              : "Tugas selesai"
            : "Tugas dibuka kembali",
          {
            action: {
              label: "Batalkan",
              onClick: () => {
                updateTask.mutate({
                  id: task.id,
                  status: prevStatus,
                  completed_at: prevCompletedAt,
                });
              },
            },
          },
        );
      },
    });
  };

  return (
    <div
      className={cn(
        "group flex items-start gap-3 rounded-xl border border-border bg-card p-3 transition-all duration-150 hover:border-primary/40",
        done && "opacity-60",
      )}
    >
      <div className="pt-0.5">
        <Checkbox
          checked={done}
          onCheckedChange={handleToggle}
          aria-label={`Tandai selesai: ${task.title}`}
        />
      </div>

      <button
        type="button"
        onClick={() => onEdit?.(task)}
        className="min-w-0 flex-1 text-left space-y-1 cursor-pointer"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "text-sm font-medium leading-snug break-words",
              done && "line-through text-muted-foreground",
            )}
          >
            {task.title}
          </span>

          {task.status === "doing" && (
            <Badge variant="default" className="text-[10px] px-1.5 py-0">
              Dikerjakan
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span
            className={cn(
              "inline-flex items-center rounded border px-1.5 py-0 text-[11px] font-medium",
              PRIORITY_STYLE[task.priority],
            )}
          >
            P{task.priority}
          </span>

          {area && (
            <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[11px] text-secondary-foreground">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: area.color }}
              />
              {area.name}
            </span>
          )}

          {task.due_at && (
            <span
              className={cn(
                "inline-flex items-center gap-1 text-[11px]",
                overdue && "font-semibold text-destructive",
              )}
            >
              <CalendarClock className="h-3 w-3" />
              {formatShortDue(task.due_at, task.due_has_time, timezone, timeFormat)}
            </span>
          )}

          {task.rrule && (
            <span className="inline-flex items-center gap-0.5 text-[11px]">
              <Repeat className="h-3 w-3" />
              Berulang
            </span>
          )}

          {subtasks.length > 0 && (
            <span className="text-[11px]">
              {doneSubCount}/{subtasks.length} subtugas
            </span>
          )}

          {task.labels.map((lbl) => (
            <span key={lbl} className="text-[11px] text-primary/80">
              #{lbl}
            </span>
          ))}
        </div>
      </button>

      {!done && (
        <Link
          href={`/fokus?taskId=${task.id}`}
          title="Mulai fokus pada tugas ini"
          aria-label={`Mulai fokus: ${task.title}`}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground opacity-70 hover:opacity-100 hover:bg-accent hover:text-primary"
        >
          <Timer className="h-4 w-4" />
        </Link>
      )}
    </div>
  );
}
