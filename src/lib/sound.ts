// Suara notifikasi berbasis Web Audio API.
// AudioContext dibuat & di-unlock pada interaksi pengguna pertama agar tetap
// bisa berbunyi saat timer selesai di tab latar belakang.

export type NotificationSound =
  | "focus_done"
  | "break_done"
  | "habit_done"
  | "reminder";

type AudioContextCtor = typeof AudioContext;

let audioCtx: AudioContext | null = null;
let unlockInstalled = false;

function getAudioCtor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

export function getAudioContext(): AudioContext | null {
  if (audioCtx) return audioCtx;
  const Ctor = getAudioCtor();
  if (!Ctor) return null;
  try {
    audioCtx = new Ctor();
  } catch {
    return null;
  }
  return audioCtx;
}

/**
 * Panggil di dalam handler interaksi pengguna (klik/tap/tombol) supaya
 * AudioContext berstatus "running" dan tidak diblokir autoplay browser.
 */
export function unlockAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state !== "running") {
    void ctx.resume().catch(() => {});
  }
  try {
    // Putar buffer hening sekejap untuk membuka kunci output audio di iOS/Chrome.
    const buffer = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // Abaikan
  }
}

/** Pasang listener global sekali agar audio ter-unlock pada interaksi pertama. */
export function installAudioUnlock(): void {
  if (typeof window === "undefined" || unlockInstalled) return;
  unlockInstalled = true;
  const handler = () => {
    unlockAudio();
  };
  window.addEventListener("pointerdown", handler, { capture: true, passive: true });
  window.addEventListener("keydown", handler, { capture: true });
  window.addEventListener("touchstart", handler, { capture: true, passive: true });
}

interface Note {
  freq: number;
  startAt: number; // detik relatif terhadap awal bunyi
  duration: number; // detik
  gain: number;
  type: OscillatorType;
}

function playNotes(notes: Note[], masterGain = 0.35): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const run = () => {
    try {
      const base = ctx.currentTime + 0.02;
      for (const note of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = note.type;
        osc.frequency.setValueAtTime(note.freq, base + note.startAt);
        const start = base + note.startAt;
        const end = start + note.duration;
        const peak = Math.min(1, note.gain * masterGain);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(peak, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, end);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(end + 0.03);
      }
    } catch {
      // Abaikan bila audio diblokir
    }
  };

  if (ctx.state !== "running") {
    ctx
      .resume()
      .then(run)
      .catch(() => {
        // Coba tetap jadwalkan
        run();
      });
  } else {
    run();
  }
}

/**
 * Bunyikan suara notifikasi singkat.
 * - focus_done: alarm singkat 3 nada (fokus selesai)
 * - break_done: lonceng lembut 2 nada (istirahat selesai)
 * - habit_done: ding pendek saat kebiasaan tuntas
 * - reminder: ding pengingat
 */
export function playNotificationSound(sound: NotificationSound): void {
  if (typeof window === "undefined") return;

  if (sound === "focus_done") {
    // Pola alarm singkat: tiga pasang beep naik, cukup jelas didengar.
    const notes: Note[] = [];
    for (let i = 0; i < 3; i++) {
      const t = i * 0.55;
      notes.push({ freq: 880, startAt: t, duration: 0.16, gain: 0.8, type: "triangle" });
      notes.push({ freq: 1174.66, startAt: t + 0.2, duration: 0.24, gain: 0.8, type: "triangle" });
    }
    playNotes(notes, 0.4);
    return;
  }

  if (sound === "break_done") {
    playNotes(
      [
        { freq: 659.25, startAt: 0, duration: 0.28, gain: 0.7, type: "sine" },
        { freq: 783.99, startAt: 0.28, duration: 0.35, gain: 0.7, type: "sine" },
        { freq: 1046.5, startAt: 0.62, duration: 0.5, gain: 0.65, type: "sine" },
      ],
      0.35,
    );
    return;
  }

  if (sound === "habit_done") {
    playNotes(
      [
        { freq: 784, startAt: 0, duration: 0.18, gain: 0.7, type: "sine" },
        { freq: 1046.5, startAt: 0.12, duration: 0.3, gain: 0.7, type: "sine" },
      ],
      0.3,
    );
    return;
  }

  // reminder
  playNotes(
    [
      { freq: 880, startAt: 0, duration: 0.2, gain: 0.7, type: "sine" },
      { freq: 660, startAt: 0.2, duration: 0.35, gain: 0.6, type: "sine" },
    ],
    0.3,
  );
}
