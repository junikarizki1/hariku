import { AppStateProvider } from "@/components/providers/app-state-provider";
import { AppShell } from "@/components/shared/app-shell";

export default function ProtectedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AppStateProvider>
      <AppShell>{children}</AppShell>
    </AppStateProvider>
  );
}
