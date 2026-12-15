"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { AppStateProvider } from "@/components/providers/app-state-provider";
import { AppShell } from "@/components/shared/app-shell";

const BARE_ROUTES = ["/login", "/offline", "/auth"];

export function ShellGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isBare = BARE_ROUTES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (isBare) {
    return <>{children}</>;
  }

  return (
    <AppStateProvider>
      <AppShell>{children}</AppShell>
    </AppStateProvider>
  );
}
