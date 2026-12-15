"use client";

import * as React from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export interface AuthContextValue {
  user: User | null;
  userId: string;
  loading: boolean;
  isCloudMode: boolean;
}

export const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const configured = isSupabaseConfigured();
  const [user, setUser] = React.useState<User | null>(null);
  const [loading, setLoading] = React.useState<boolean>(() => configured);

  React.useEffect(() => {
    const supabase = createClient();
    if (!supabase) {
      return;
    }

    let mounted = true;

    const init = async () => {
      try {
        // Baca sesi lokal terlebih dahulu agar cepat & tetap berfungsi saat offline
        const { data: sessionData } = await supabase.auth.getSession();
        if (!mounted) return;

        if (sessionData.session?.user) {
          setUser(sessionData.session.user);
          setLoading(false);
        }

        // Verifikasi dengan server hanya saat online; jangan hapus user jika error jaringan sementara
        if (typeof navigator === "undefined" || navigator.onLine) {
          const { data, error } = await supabase.auth.getUser();
          if (!mounted) return;
          if (data.user) {
            setUser(data.user);
          } else if (error && (error.status === 401 || error.status === 403)) {
            setUser(null);
          } else if (!sessionData.session?.user) {
            setUser(null);
          }
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    void init();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === "SIGNED_OUT") {
        setUser(null);
      } else if (session?.user) {
        setUser(session.user);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      userId: user?.id ?? "local-user",
      loading,
      isCloudMode: configured && Boolean(user),
    }),
    [user, loading, configured],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
