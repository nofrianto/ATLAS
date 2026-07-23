"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Archive, Eye, EyeOff, LoaderCircle, Lock, Mail } from "lucide-react";

import { useAuth } from "@/context/auth-context";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ThemeToggle } from "@/components/layout/theme-toggle";

const DEMO_ACCOUNTS = [
  { role: "Administrator", email: "admin@atlas.id", password: "admin123" },
  { role: "Penerjemah", email: "penerjemah@atlas.id", password: "penerjemah123" },
  { role: "Pengguna Biasa", email: "pengguna@atlas.id", password: "pengguna123" },
];

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await login(email, password);
      const redirectTo = searchParams.get("redirect") || "/dashboard";
      router.push(redirectTo);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Gagal terhubung ke server. Pastikan backend berjalan."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function fillDemo(demoEmail: string, demoPassword: string) {
    setEmail(demoEmail);
    setPassword(demoPassword);
  }

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-4">
      <div className="pointer-events-none absolute inset-0 opacity-40 [background:radial-gradient(circle_at_20%_20%,rgba(99,102,241,0.35),transparent_40%),radial-gradient(circle_at_80%_0%,rgba(56,189,248,0.25),transparent_35%),radial-gradient(circle_at_50%_100%,rgba(129,140,248,0.25),transparent_45%)]" />

      <div className="absolute right-4 top-4 z-10">
        <ThemeToggle />
      </div>

      <div className="relative z-10 grid w-full max-w-4xl gap-8 lg:grid-cols-2">
        <div className="hidden flex-col justify-between rounded-3xl border border-white/10 bg-white/5 p-10 text-white backdrop-blur-xl lg:flex">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10">
                <Archive className="h-6 w-6" />
              </div>
              <div>
                <p className="text-lg font-semibold tracking-wide">ATLAS</p>
                <p className="text-xs text-white/60">
                  Archive, Translation, Library &amp; AI System
                </p>
              </div>
            </div>
            <h2 className="mt-10 text-3xl font-semibold leading-tight">
              Kelola arsip, penerjemahan, dan pustaka digital dalam satu
              platform terpadu.
            </h2>
            <p className="mt-4 text-sm text-white/70">
              Tahap 1 menghadirkan fondasi repository, penerjemahan manual,
              metadata, dan manajemen pengguna berbasis peran — tanpa OCR dan
              AI otomatis.
            </p>
          </div>
          <div className="space-y-3 text-xs text-white/50">
            <p>© {new Date().getFullYear()} ATLAS. Seluruh hak dilindungi.</p>
          </div>
        </div>

        <Card className="w-full border-white/10 bg-background/95 shadow-2xl backdrop-blur">
          <CardHeader className="space-y-1">
            <div className="mb-2 flex items-center gap-2 lg:hidden">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Archive className="h-5 w-5" />
              </div>
              <span className="text-base font-semibold">ATLAS</span>
            </div>
            <CardTitle className="text-2xl">Masuk ke akun Anda</CardTitle>
            <CardDescription>
              Gunakan kredensial yang diberikan administrator untuk mengakses
              sistem.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {error && (
              <Alert variant="destructive">
                <AlertTitle>Login gagal</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="nama@atlas.id"
                    className="pl-9"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Kata Sandi</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    className="px-9"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    tabIndex={-1}
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting && (
                  <LoaderCircle className="mr-1 size-4 animate-spin" />
                )}
                Masuk
              </Button>
            </form>

            <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
              <p className="text-xs font-medium text-muted-foreground">
                Akun demo (klik untuk mengisi otomatis):
              </p>
              <div className="grid gap-1.5">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    type="button"
                    key={acc.email}
                    onClick={() => fillDemo(acc.email, acc.password)}
                    className="flex items-center justify-between rounded-md border bg-background px-2.5 py-1.5 text-left text-xs transition hover:border-primary/50 hover:bg-accent"
                  >
                    <span className="font-medium">{acc.role}</span>
                    <span className="text-muted-foreground">{acc.email}</span>
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
