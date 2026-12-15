"use client";

import * as React from "react";
import type { User } from "@supabase/supabase-js";
import { AuthContext } from "@/components/providers/auth-provider";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export function useAuth() {
  const ctx = React.useContext(AuthContext);
  const configured = isSupabaseConfigured();
  const [fallbackUser, setFallbackUser] = React.useState<User | null>(null);
  const [fallbackLoading, setFallbackLoading] = React.useState(() =>
    ctx ? false : configured,
  );

  React.useEffect(() => {
    if (ctx) return;
    const supabase = createClient();
    if (!supabase) {
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setFallbackUser(data.session?.user ?? null);
      setFallbackLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setFallbackUser(session?.user ?? null);
      setFallbackLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [ctx]);

  if (ctx) return ctx;

  return {
    user: fallbackUser,
    userId: fallbackUser?.id ?? "local-user",
    loading: fallbackLoading,
    isCloudMode: configured && Boolean(fallbackUser),
  };
}
