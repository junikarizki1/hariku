import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { computeRemainingSeconds, formatTimerClock } from "@/hooks/use-timer";
import { AppStateProvider } from "@/components/providers/app-state-provider";
import { QuickAddInput } from "@/components/shared/quick-add-input";
import { ThemeProvider } from "@/components/providers/theme-provider";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => null,
}));

function renderWithProviders(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <ThemeProvider>
      <QueryClientProvider client={client}>
        <AppStateProvider>{ui}</AppStateProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

describe("Timer akurasi timestamp & QuickAdd komponen", () => {
  it("menjaga akurasi timer setelah tab di-background 10 menit (selisih < 1 detik)", () => {
    const startedMs = Date.UTC(2026, 11, 15, 10, 0, 0);
    const after10MinMs = startedMs + 10 * 60 * 1000;

    const remaining = computeRemainingSeconds(
      {
        started_at: new Date(startedMs).toISOString(),
        planned_seconds: 25 * 60,
        paused_at: null,
        paused_total_seconds: 0,
      },
      after10MinMs,
    );

    expect(remaining).toBe(15 * 60);
    expect(formatTimerClock(remaining)).toBe("15:00");
  });

  it("menampilkan pratinjau parsed badge saat mengetik di QuickAddInput", async () => {
    const user = userEvent.setup();
    renderWithProviders(<QuickAddInput />);

    const input = screen.getByLabelText("Input tambah cepat");
    await user.type(input, "kirim laporan besok jam 10 !p1 #kerja");

    expect(screen.getByText("Tugas")).toBeInTheDocument();
    expect(screen.getByText("P1")).toBeInTheDocument();
    expect(screen.getByText("#Kerja")).toBeInTheDocument();
  });
});
