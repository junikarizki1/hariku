"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Calendar,
  CheckSquare,
  Flame,
  Home,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Sparkles,
  Timer,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { useAreas } from "@/lib/queries/use-areas";
import { useSettings } from "@/lib/queries/use-settings";
import { useAppState } from "@/components/providers/app-state-provider";
import { SyncBadge } from "./sync-badge";
import { ThemeToggle } from "./theme-toggle";
import { QuickAddModal } from "./quick-add-modal";
import { CommandPalette } from "./command-palette";
import { FocusTopBar } from "./focus-top-bar";
import { InAppReminderBanner } from "./in-app-reminder-banner";

const DESKTOP_NAV = [
  { href: "/", label: "Hari Ini", icon: Home, shortcut: "G H" },
  { href: "/tugas", label: "Tugas", icon: CheckSquare, shortcut: "G T" },
  { href: "/jadwal", label: "Jadwal", icon: Calendar, shortcut: "G J" },
  { href: "/catatan", label: "Catatan", icon: NotebookPen, shortcut: "G C" },
  { href: "/kebiasaan", label: "Kebiasaan", icon: Flame, shortcut: "G K" },
  { href: "/fokus", label: "Fokus", icon: Timer, shortcut: "G F" },
  { href: "/pengaturan", label: "Pengaturan", icon: Settings, shortcut: "" },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = React.useState(false);
  const { data: areas = [] } = useAreas();
  useSettings(); // Sinkronkan pengaturan & tema dari Supabase
  const {
    selectedAreaId,
    setSelectedAreaId,
    quickAddOpen,
    openQuickAdd,
    commandOpen,
    setCommandOpen,
  } = useAppState();

  // Pintasan keyboard global: Ctrl/Cmd+K, Q, dan G -> H/T/J/C/K/F
  React.useEffect(() => {
    let gPressedAt = 0;

    const isInputFocused = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      return (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        target.isContentEditable
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen(!commandOpen);
        return;
      }

      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        isInputFocused(e.target) ||
        quickAddOpen ||
        commandOpen ||
        Boolean(document.querySelector('[role="dialog"]'))
      ) {
        return;
      }

      const key = e.key.toLowerCase();
      const now = Date.now();

      if (key === "q") {
        e.preventDefault();
        openQuickAdd();
        return;
      }

      if (key === "g") {
        gPressedAt = now;
        return;
      }

      if (now - gPressedAt < 900) {
        const routes: Record<string, string> = {
          h: "/",
          t: "/tugas",
          j: "/jadwal",
          c: "/catatan",
          k: "/kebiasaan",
          f: "/fokus",
        };
        if (routes[key]) {
          e.preventDefault();
          gPressedAt = 0;
          router.push(routes[key]);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openQuickAdd, router, setCommandOpen, quickAddOpen, commandOpen]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <div className="flex min-h-dvh w-full bg-background text-foreground">
      {/* Sidebar Desktop */}
      <aside
        aria-label="Navigasi utama"
        className={cn(
          "hidden md:flex flex-col border-r border-border bg-card/60 backdrop-blur-sm transition-all duration-200 sticky top-0 h-dvh shrink-0",
          collapsed ? "w-16" : "w-60",
        )}
      >
        <div className="flex h-14 items-center justify-between px-3 border-b border-border">
          <Link
            href="/"
            className="flex items-center gap-2.5 font-semibold tracking-tight overflow-hidden"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Sparkles className="h-4 w-4" />
            </span>
            {!collapsed && <span className="text-base">Hariku</span>}
          </Link>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Perluas sidebar" : "Lipat sidebar"}
            title={collapsed ? "Perluas sidebar" : "Lipat sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </Button>
        </div>

        <div className="p-2.5">
          <Button
            onClick={() => openQuickAdd()}
            className={cn("w-full", collapsed ? "px-0 justify-center" : "justify-start")}
            title="Tambah Cepat (Q)"
          >
            <Plus className="h-4 w-4 shrink-0" />
            {!collapsed && (
              <>
                <span className="flex-1 text-left">Tambah Cepat</span>
                <kbd className="rounded bg-primary-foreground/20 px-1.5 py-0.5 text-[10px] font-mono">
                  Q
                </kbd>
              </>
            )}
          </Button>
        </div>

        <nav className="flex-1 space-y-1 px-2.5 py-1 overflow-y-auto">
          {DESKTOP_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors min-h-[40px]",
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  collapsed && "justify-center px-0",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && (
                  <>
                    <span className="flex-1">{item.label}</span>
                    {item.shortcut && (
                      <span className="text-[10px] text-muted-foreground/70 font-mono">
                        {item.shortcut}
                      </span>
                    )}
                  </>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-border p-3 flex items-center justify-between gap-2">
          <SyncBadge compact={collapsed} />
          {!collapsed && <ThemeToggle />}
        </div>
      </aside>

      {/* Konten Utama */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-30">
          <FocusTopBar />
          <header className="flex h-14 items-center justify-between gap-2 border-b border-border bg-background/85 px-3 sm:px-6 backdrop-blur-md">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href="/"
              className="flex md:hidden items-center gap-2 font-semibold text-sm mr-1"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <span>Hariku</span>
            </Link>

            <Select
              aria-label="Filter area global"
              value={selectedAreaId}
              onChange={(e) => setSelectedAreaId(e.target.value)}
              className="h-9 min-h-[36px] w-[140px] sm:w-[170px] text-xs sm:text-sm"
            >
              <option value="all">Semua Area</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCommandOpen(true)}
              aria-label="Buka command palette"
              className="hidden sm:inline-flex text-muted-foreground gap-2 min-h-[36px]"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Cari atau aksi...</span>
              <kbd className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono">
                Ctrl K
              </kbd>
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setCommandOpen(true)}
              aria-label="Cari cepat"
              className="sm:hidden"
            >
              <Search className="h-4 w-4" />
            </Button>

            <Link
              href="/pengaturan"
              className="md:hidden inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
              aria-label="Pengaturan"
            >
              <Settings className="h-4 w-4" />
            </Link>

            <div className="md:hidden">
              <SyncBadge compact />
            </div>
          </div>
        </header>
        </div>

        <main className="flex-1 px-3 py-4 pb-24 sm:px-6 sm:py-6 md:pb-8 max-w-6xl w-full mx-auto">
          <InAppReminderBanner />
          {children}
        </main>
      </div>

      {/* Bottom Tab Bar Mobile: 6 tab + tombol aksi cepat (+) pas di tengah */}
      <nav
        aria-label="Navigasi mobile"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-7 items-center border-t border-border bg-card/95 px-0.5 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <MobileTab href="/" label="Hari Ini" icon={Home} active={isActive("/")} />
        <MobileTab
          href="/tugas"
          label="Tugas"
          icon={CheckSquare}
          active={isActive("/tugas")}
        />
        <MobileTab
          href="/jadwal"
          label="Jadwal"
          icon={Calendar}
          active={isActive("/jadwal")}
        />
        <div className="flex items-center justify-center py-1">
          <button
            type="button"
            onClick={() => openQuickAdd()}
            aria-label="Tambah cepat"
            className="flex h-11 w-11 -mt-3 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background transition-transform active:scale-95 cursor-pointer"
          >
            <Plus className="h-5 w-5" />
          </button>
        </div>
        <MobileTab
          href="/catatan"
          label="Catatan"
          icon={NotebookPen}
          active={isActive("/catatan")}
        />
        <MobileTab
          href="/kebiasaan"
          label="Kebiasaan"
          icon={Flame}
          active={isActive("/kebiasaan")}
        />
        <MobileTab
          href="/fokus"
          label="Fokus"
          icon={Timer}
          active={isActive("/fokus")}
        />
      </nav>

      <QuickAddModal />
      <CommandPalette />
    </div>
  );
}

function MobileTab({
  href,
  label,
  icon: Icon,
  active,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex flex-col items-center justify-center gap-0.5 py-2 px-0.5 min-h-[52px] min-w-0 text-[10px] leading-tight font-medium transition-colors",
        active ? "text-primary" : "text-muted-foreground",
      )}
    >
      <Icon className="h-5 w-5 shrink-0" />
      <span className="truncate max-w-full">{label}</span>
    </Link>
  );
}
