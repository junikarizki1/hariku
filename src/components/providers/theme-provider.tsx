"use client";

import * as React from "react";
import type { ThemeMode } from "@/types/database";

const THEME_STORAGE_KEY = "theme";
const MEDIA_QUERY = "(prefers-color-scheme: dark)";

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: "light" | "dark";
  setTheme: (next: ThemeMode) => void;
}

const ThemeContext = React.createContext<ThemeContextValue>({
  theme: "system",
  resolvedTheme: "light",
  setTheme: () => {},
});

function getSystemTheme(): "light" | "dark" {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return "light";
  }
  return window.matchMedia(MEDIA_QUERY).matches ? "dark" : "light";
}

function applyDocumentTheme(resolved: "light" | "dark") {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(resolved);
  root.style.colorScheme = resolved;
}

function subscribeStorage(cb: () => void) {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
}

function readStoredTheme(): ThemeMode {
  try {
    const val = localStorage.getItem(THEME_STORAGE_KEY);
    if (val === "light" || val === "dark" || val === "system") return val;
  } catch {
    // Abaikan
  }
  return "system";
}

function subscribeMedia(cb: () => void) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mql = window.matchMedia(MEDIA_QUERY);
  mql.addEventListener("change", cb);
  return () => mql.removeEventListener("change", cb);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [localTheme, setLocalTheme] = React.useState<ThemeMode | null>(null);

  const storedTheme = React.useSyncExternalStore<ThemeMode>(
    subscribeStorage,
    readStoredTheme,
    () => "system",
  );

  const systemTheme = React.useSyncExternalStore<"light" | "dark">(
    subscribeMedia,
    getSystemTheme,
    () => "light",
  );

  const theme = localTheme ?? storedTheme;
  const resolvedTheme: "light" | "dark" =
    theme === "system" ? systemTheme : theme;

  React.useEffect(() => {
    applyDocumentTheme(resolvedTheme);

    const color = resolvedTheme === "dark" ? "#09090b" : "#fafafa";
    let meta = document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"][data-dynamic="true"]',
    );
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "theme-color";
      meta.setAttribute("data-dynamic", "true");
      document.head.appendChild(meta);
    }
    meta.content = color;
  }, [resolvedTheme]);

  const setTheme = React.useCallback((next: ThemeMode) => {
    setLocalTheme(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Abaikan
    }
  }, []);

  const value = React.useMemo<ThemeContextValue>(
    () => ({ theme, resolvedTheme, setTheme }),
    [theme, resolvedTheme, setTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return React.useContext(ThemeContext);
}
