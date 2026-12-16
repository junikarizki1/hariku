import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { AuthProvider } from "@/components/providers/auth-provider";
import { AppStateProvider } from "@/components/providers/app-state-provider";
import { AppShell } from "@/components/shared/app-shell";
import { TodayView } from "@/components/today/today-view";
import TasksPage from "@/app/tugas/page";
import NotesPage from "@/app/catatan/page";
import HabitsPage from "@/app/kebiasaan/page";
import FocusPage from "@/app/fokus/page";
import SchedulePage from "@/app/jadwal/page";
import SettingsPage from "@/app/pengaturan/page";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => null,
}));

vi.mock("@/lib/supabase/config", () => ({
  getSupabaseConfig: () => ({ url: "", anonKey: "" }),
  isSupabaseConfigured: () => false,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/",
}));

function renderAppPage(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <ThemeProvider>
      <QueryClientProvider client={client}>
        <AuthProvider>
          <AppStateProvider>{ui}</AppStateProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

describe("Interaksi tombol seluruh halaman (mode lokal/offline)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("NotesPage: klik Catatan Baru membuka dialog editor dan tombol Pin/Hapus bekerja", async () => {
    const user = userEvent.setup();
    renderAppPage(<NotesPage />);

    const newNoteBtn = screen.getByRole("button", { name: /Catatan Baru/i });
    await user.click(newNoteBtn);

    expect(await screen.findByText("Editor Catatan")).toBeInTheDocument();

    const pinBtn = screen.getByRole("button", { name: /Sematkan/i });
    await user.click(pinBtn);
    expect(await screen.findByRole("button", { name: /Tersemat/i })).toBeInTheDocument();

    const deleteBtn = screen.getByRole("button", { name: /Hapus$/i });
    await user.click(deleteBtn);
    await waitFor(() => {
      expect(screen.queryByText("Editor Catatan")).not.toBeInTheDocument();
    });
  });

  it("TasksPage: membuat tugas lewat modal, pindah tab Kanban, dan pindah status bekerja", async () => {
    const user = userEvent.setup();
    renderAppPage(<TasksPage />);

    await user.click(screen.getByRole("button", { name: /Tugas Baru/i }));
    const dialog = await screen.findByRole("dialog");
    const titleInput = within(dialog).getByLabelText("Judul");
    await user.type(titleInput, "Siapkan presentasi");
    await user.click(within(dialog).getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("Siapkan presentasi")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /Kanban/i }));
    const moveBtn = await screen.findByRole("button", {
      name: "Pindah ke Dikerjakan",
    });
    await user.click(moveBtn);

    expect(
      await screen.findByRole("button", { name: "Pindah ke Selesai" }),
    ).toBeInTheDocument();
  });

  it("SchedulePage: tombol tab Bulan/Minggu/Agenda dan Acara Baru bekerja", async () => {
    const user = userEvent.setup();
    renderAppPage(<SchedulePage />);

    await user.click(screen.getByRole("tab", { name: /Agenda/i }));
    await user.click(screen.getByRole("button", { name: /Acara Baru/i }));

    const evTitle = await screen.findByLabelText("Judul");
    await user.type(evTitle, "Rapat Tim");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("Rapat Tim")).toBeInTheDocument();
  });

  it("HabitsPage: membuat kebiasaan baru dan mencentang selesai bekerja", async () => {
    const user = userEvent.setup();
    renderAppPage(<HabitsPage />);

    await user.click(screen.getByRole("button", { name: /Kebiasaan Baru/i }));
    const habName = await screen.findByLabelText("Nama Kebiasaan");
    await user.type(habName, "Olahraga pagi");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("Olahraga pagi")).toBeInTheDocument();

    const checkbox = screen.getByRole("checkbox", { name: "Centang Olahraga pagi" });
    await user.click(checkbox);
    expect(checkbox).toHaveAttribute("aria-checked", "true");
  });

  it("FocusPage: tombol Mulai, Jeda, Lanjutkan, Lewati, Reset dan edit durasi bekerja", async () => {
    const user = userEvent.setup();
    renderAppPage(<FocusPage />);

    // Skip saat idle langsung berpindah ke istirahat
    await user.click(screen.getByRole("button", { name: "Lewati sesi" }));
    expect(screen.getByText("05:00")).toBeInTheDocument();

    // Kembali ke tab Fokus
    await user.click(screen.getByRole("tab", { name: /Fokus/i }));
    expect(screen.getByText("25:00")).toBeInTheDocument();

    // Edit durasi Pomodoro fokus ke 30 menit
    const focusInput = screen.getByLabelText("Fokus");
    await user.click(focusInput);
    await user.clear(focusInput);
    await user.type(focusInput, "30{Enter}");
    expect(await screen.findByText("30:00")).toBeInTheDocument();

    // Mulai -> Jeda -> Lanjutkan -> Reset
    await user.click(screen.getByRole("button", { name: /Mulai Fokus/i }));
    expect(await screen.findByRole("button", { name: /Jeda/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Jeda/i }));
    expect(await screen.findByRole("button", { name: /Lanjutkan/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Lanjutkan/i }));
    expect(await screen.findByRole("button", { name: /Jeda/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reset timer" }));
    expect(await screen.findByRole("button", { name: /Mulai Fokus/i })).toBeInTheDocument();
  });

  it("SettingsPage: tombol tema, tambah area, dan tombol push tidak hang", async () => {
    const user = userEvent.setup();
    renderAppPage(<SettingsPage />);

    await user.click(screen.getByRole("button", { name: /Gelap/i }));
    await user.click(screen.getByRole("button", { name: /Terang/i }));

    const areaInput = screen.getByPlaceholderText("Nama area baru...");
    await user.type(areaInput, "Kesehatan");
    await user.click(screen.getByRole("button", { name: /Tambah$/i }));
    expect(
      await screen.findByLabelText("Ubah nama area Kesehatan"),
    ).toBeInTheDocument();

    const pushBtn = screen.getByRole("button", { name: /Aktifkan Notifikasi Push/i });
    await user.click(pushBtn);
    await waitFor(() => {
      expect(pushBtn).not.toBeDisabled();
    });
  });

  it("SettingsPage & TodayView: user dapat mengisi nama profil, jam tampil di samping tanggal, dan sapaan menyertakan nama", async () => {
    localStorage.clear();
    const user = userEvent.setup();
    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

    const renderShared = (ui: React.ReactElement) =>
      render(
        <ThemeProvider>
          <QueryClientProvider client={client}>
            <AuthProvider>
              <AppStateProvider>{ui}</AppStateProvider>
            </AuthProvider>
          </QueryClientProvider>
        </ThemeProvider>,
      );

    const settingsView = renderShared(<SettingsPage />);
    const nameInput = screen.getByLabelText("Nama Panggilan / Nama Lengkap");
    await user.clear(nameInput);
    await user.type(nameInput, "Sari");
    await user.click(screen.getByRole("button", { name: /Simpan Profil/i }));
    settingsView.unmount();

    renderShared(<TodayView />);
    expect(
      await screen.findByRole("heading", { name: /Selamat .*, Sari/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Jam saat ini")).toBeInTheDocument();
  });

  it("AppShell: menu Fokus berada di navigasi bawah sehingga tombol (+) tepat di tengah dan timer aktif tampil di atas", async () => {
    const user = userEvent.setup();
    renderAppPage(
      <AppShell>
        <FocusPage />
      </AppShell>,
    );

    const mobileNav = screen.getByRole("navigation", { name: "Navigasi mobile" });
    const navChildren = Array.from(mobileNav.children);
    expect(navChildren).toHaveLength(7);
    expect(navChildren[3]).toContainElement(
      within(mobileNav).getByRole("button", { name: "Tambah cepat" }),
    );
    expect(within(mobileNav).getByRole("link", { name: "Fokus" })).toHaveAttribute(
      "href",
      "/fokus",
    );

    // Header atas tidak lagi memiliki ikon link /fokus
    const header = document.querySelector("header");
    expect(header).not.toBeNull();
    expect(
      within(header!).queryByRole("link", { name: "Timer Fokus" }),
    ).not.toBeInTheDocument();

    // Mulai timer fokus memunculkan bar timer aktif di bagian atas aplikasi
    await user.click(screen.getByRole("button", { name: /Mulai Fokus/i }));
    expect(
      await screen.findByRole("status", { name: "Timer fokus aktif" }),
    ).toBeInTheDocument();
  });
});
