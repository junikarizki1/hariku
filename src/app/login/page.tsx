"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs } from "@/components/ui/tabs";

const authSchema = z.object({
  email: z.string().email("Masukkan alamat email yang valid"),
  password: z.string().min(6, "Kata sandi minimal 6 karakter"),
});

type AuthFormValues = z.infer<typeof authSchema>;

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = React.useState<"login" | "register">("login");
  const [submitting, setSubmitting] = React.useState(false);
  const [googleLoading, setGoogleLoading] = React.useState(false);
  const configured = isSupabaseConfigured();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AuthFormValues>({
    resolver: zodResolver(authSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (values: AuthFormValues) => {
    const supabase = createClient();
    if (!supabase) {
      toast.error("Supabase belum dikonfigurasi pada .env.local");
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email: values.email,
          password: values.password,
        });
        if (error) {
          toast.error(error.message);
          return;
        }
        toast.success("Berhasil masuk");
        router.replace("/");
        router.refresh();
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: values.email,
          password: values.password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (error) {
          toast.error(error.message);
          return;
        }
        if (data.session) {
          toast.success("Akun dibuat dan langsung masuk");
          router.replace("/");
          router.refresh();
        } else {
          toast.success(
            "Pendaftaran berhasil! Periksa email Anda untuk tautan verifikasi.",
          );
          setMode("login");
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    const supabase = createClient();
    if (!supabase) {
      toast.error("Supabase belum dikonfigurasi pada .env.local");
      return;
    }
    setGoogleLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        toast.error(error.message);
        setGoogleLoading(false);
      }
    } catch {
      setGoogleLoading(false);
    }
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
            <Sparkles className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Hariku</h1>
          <p className="text-sm text-muted-foreground">
            Tugas, jadwal, catatan, kebiasaan, dan fokus dalam satu tempat.
          </p>
        </div>

        {!configured && (
          <Card className="border-amber-500/40 bg-amber-500/5">
            <CardContent className="pt-4 text-xs leading-relaxed text-amber-700 dark:text-amber-300 space-y-2">
              <p className="font-semibold">Mode Pratinjau Lokal (Supabase belum diisi)</p>
              <p>
                Salin <code>.env.example</code> menjadi <code>.env.local</code>,
                isi <code>NEXT_PUBLIC_SUPABASE_URL</code> dan{" "}
                <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, lalu jalankan migrasi SQL
                di <code>supabase/migrations/</code> untuk mengaktifkan sinkronisasi akun.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => router.push("/")}
              >
                Lanjutkan ke Pratinjau Offline
              </Button>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="space-y-3">
            <Tabs
              value={mode}
              onValueChange={(v) => setMode(v as "login" | "register")}
              options={[
                { value: "login", label: "Masuk" },
                { value: "register", label: "Daftar" },
              ]}
              className="w-full grid grid-cols-2"
            />
            <div>
              <CardTitle>
                {mode === "login" ? "Selamat datang kembali" : "Buat akun Hariku"}
              </CardTitle>
              <CardDescription>
                {mode === "login"
                  ? "Masuk agar data Anda tersinkron di HP dan laptop."
                  : "Mulai dengan 4 bidang hidup bawaan: Kerja, Kuliah, Usaha, Pribadi."}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="nama@contoh.com"
                  {...register("email")}
                />
                {errors.email && (
                  <p className="text-xs text-destructive">{errors.email.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Kata Sandi</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  placeholder="Minimal 6 karakter"
                  {...register("password")}
                />
                {errors.password && (
                  <p className="text-xs text-destructive">{errors.password.message}</p>
                )}
              </div>

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {mode === "login" ? "Masuk dengan Email" : "Daftar Akun Baru"}
              </Button>
            </form>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-border" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-card px-2 text-muted-foreground">atau</span>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={handleGoogleLogin}
              disabled={googleLoading}
            >
              {googleLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
              )}
              Lanjutkan dengan Google
            </Button>

            <ul className="pt-2 space-y-1 text-xs text-muted-foreground">
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                Data pribadi terisolasi dengan Row Level Security (RLS)
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                Tetap bisa dipakai saat offline lewat cache lokal
              </li>
            </ul>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
