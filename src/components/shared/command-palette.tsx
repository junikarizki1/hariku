"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import {
  Calendar,
  CheckSquare,
  Flame,
  Home,
  Monitor,
  Moon,
  NotebookPen,
  Plus,
  Search,
  Settings,
  Sun,
  Timer,
} from "lucide-react";
import { useAppState } from "@/components/providers/app-state-provider";
import { useTasks } from "@/lib/queries/use-tasks";
import { useNotes, getNoteDisplayTitle } from "@/lib/queries/use-notes";
import { useEvents } from "@/lib/queries/use-events";
import { useUpdateSettings } from "@/lib/queries/use-settings";

export function CommandPalette() {
  const router = useRouter();
  const { commandOpen, setCommandOpen, openQuickAdd } = useAppState();
  const { data: tasks = [] } = useTasks();
  const { data: notes = [] } = useNotes();
  const { data: events = [] } = useEvents();
  const updateSettings = useUpdateSettings();

  React.useEffect(() => {
    if (!commandOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCommandOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commandOpen, setCommandOpen]);

  if (!commandOpen) return null;

  const go = (path: string) => {
    setCommandOpen(false);
    router.push(path);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={() => setCommandOpen(false)}
      />
      <Command className="relative z-10 w-full max-w-lg overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xl">
        <div className="flex items-center border-b border-border px-3">
          <Search className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
          <Command.Input
            autoFocus
            placeholder="Cari tugas, catatan, jadwal, atau ketik perintah..."
            className="flex h-12 w-full bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>

        <Command.List className="max-h-80 overflow-y-auto p-2 text-sm">
          <Command.Empty className="py-6 text-center text-muted-foreground">
            Tidak ditemukan hasil yang cocok.
          </Command.Empty>

          <Command.Group
            heading="Aksi Cepat"
            className="px-2 py-1.5 text-xs font-medium text-muted-foreground"
          >
            <Command.Item
              value="tambah tugas catatan jadwal cepat q"
              onSelect={() => {
                setCommandOpen(false);
                openQuickAdd();
              }}
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-foreground aria-selected:bg-accent aria-selected:text-accent-foreground cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Tugas / Catatan / Jadwal Cepat (Q)</span>
            </Command.Item>
          </Command.Group>

          <Command.Group
            heading="Navigasi"
            className="px-2 py-1.5 text-xs font-medium text-muted-foreground"
          >
            {[
              { path: "/", label: "Hari Ini", icon: Home },
              { path: "/tugas", label: "Tugas", icon: CheckSquare },
              { path: "/jadwal", label: "Jadwal", icon: Calendar },
              { path: "/catatan", label: "Catatan", icon: NotebookPen },
              { path: "/kebiasaan", label: "Kebiasaan", icon: Flame },
              { path: "/fokus", label: "Fokus", icon: Timer },
              { path: "/pengaturan", label: "Pengaturan", icon: Settings },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Command.Item
                  key={item.path}
                  value={`navigasi ${item.label} ${item.path}`}
                  onSelect={() => go(item.path)}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-foreground aria-selected:bg-accent aria-selected:text-accent-foreground cursor-pointer"
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Command.Item>
              );
            })}
          </Command.Group>

          {tasks.length > 0 && (
            <Command.Group
              heading="Tugas"
              className="px-2 py-1.5 text-xs font-medium text-muted-foreground"
            >
              {tasks.slice(0, 8).map((t) => (
                <Command.Item
                  key={t.id}
                  value={`tugas ${t.title} ${t.labels.join(" ")}`}
                  onSelect={() => go("/tugas")}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-foreground aria-selected:bg-accent aria-selected:text-accent-foreground cursor-pointer"
                >
                  <CheckSquare className="h-4 w-4 text-muted-foreground" />
                  <span className="truncate flex-1">{t.title}</span>
                  <span className="text-xs text-muted-foreground">P{t.priority}</span>
                </Command.Item>
              ))}
            </Command.Group>
          )}

          {notes.length > 0 && (
            <Command.Group
              heading="Catatan"
              className="px-2 py-1.5 text-xs font-medium text-muted-foreground"
            >
              {notes.slice(0, 8).map((n) => (
                <Command.Item
                  key={n.id}
                  value={`catatan ${getNoteDisplayTitle(n)} ${n.tags.join(" ")}`}
                  onSelect={() => go("/catatan")}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-foreground aria-selected:bg-accent aria-selected:text-accent-foreground cursor-pointer"
                >
                  <NotebookPen className="h-4 w-4 text-muted-foreground" />
                  <span className="truncate flex-1">{getNoteDisplayTitle(n)}</span>
                </Command.Item>
              ))}
            </Command.Group>
          )}

          {events.length > 0 && (
            <Command.Group
              heading="Jadwal"
              className="px-2 py-1.5 text-xs font-medium text-muted-foreground"
            >
              {events.slice(0, 6).map((ev) => (
                <Command.Item
                  key={ev.id}
                  value={`jadwal ${ev.title} ${ev.location ?? ""}`}
                  onSelect={() => go("/jadwal")}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-foreground aria-selected:bg-accent aria-selected:text-accent-foreground cursor-pointer"
                >
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span className="truncate flex-1">{ev.title}</span>
                </Command.Item>
              ))}
            </Command.Group>
          )}

          <Command.Group
            heading="Tema"
            className="px-2 py-1.5 text-xs font-medium text-muted-foreground"
          >
            <Command.Item
              value="tema terang light"
              onSelect={() => {
                updateSettings.mutate({ theme: "light" });
                setCommandOpen(false);
              }}
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-foreground aria-selected:bg-accent cursor-pointer"
            >
              <Sun className="h-4 w-4" />
              <span>Tema Terang</span>
            </Command.Item>
            <Command.Item
              value="tema gelap dark"
              onSelect={() => {
                updateSettings.mutate({ theme: "dark" });
                setCommandOpen(false);
              }}
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-foreground aria-selected:bg-accent cursor-pointer"
            >
              <Moon className="h-4 w-4" />
              <span>Tema Gelap</span>
            </Command.Item>
            <Command.Item
              value="tema otomatis system"
              onSelect={() => {
                updateSettings.mutate({ theme: "system" });
                setCommandOpen(false);
              }}
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-foreground aria-selected:bg-accent cursor-pointer"
            >
              <Monitor className="h-4 w-4" />
              <span>Tema Otomatis</span>
            </Command.Item>
          </Command.Group>
        </Command.List>
      </Command>
    </div>
  );
}
