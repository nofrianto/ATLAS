"use client";

import { useState } from "react";
import { useTheme } from "next-themes";
import { LoaderCircle, Moon, Save, Sun, SunMoon } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/shared/page-header";
import { useAuth } from "@/context/auth-context";
import { apiFetch, ApiError } from "@/lib/api";
import { roleBadgeVariant } from "@/lib/permissions";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();

  const [fullName, setFullName] = useState(user?.full_name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [password, setPassword] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  if (!user) return null;

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    try {
      const payload: Record<string, string> = { full_name: fullName, phone };
      if (password) payload.password = password;
      await apiFetch("/auth/me", {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      toast.success("Profil berhasil diperbarui");
      setPassword("");
    } catch (err) {
      toast.error("Gagal memperbarui profil", {
        description: err instanceof ApiError ? err.message : undefined,
      });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Kelola preferensi akun dan tampilan aplikasi ATLAS."
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Profil Akun</CardTitle>
            <CardDescription>
              Perbarui informasi pribadi dan kata sandi akun Anda.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="mb-6 flex items-center gap-4">
              <Avatar className="h-16 w-16">
                <AvatarFallback className="bg-primary/10 text-lg font-semibold text-primary">
                  {initials(user.full_name)}
                </AvatarFallback>
              </Avatar>
              <div>
                <p className="text-lg font-semibold">{user.full_name}</p>
                <p className="text-sm text-muted-foreground">{user.email}</p>
                <Badge variant={roleBadgeVariant(user.role.name)} className="mt-1">
                  {user.role.name}
                </Badge>
              </div>
            </div>
            <Separator className="mb-6" />
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Nama Lengkap</Label>
                  <Input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Email</Label>
                  <Input value={user.email} disabled />
                </div>
                <div className="space-y-2">
                  <Label>Nomor Telepon</Label>
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Departemen</Label>
                  <Input value={user.department?.name ?? "-"} disabled />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Kata Sandi Baru</Label>
                <Input
                  type="password"
                  placeholder="Kosongkan jika tidak ingin mengubah"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                Simpan Perubahan
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Tampilan</CardTitle>
              <CardDescription>Pilih tema aplikasi.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-3 gap-2">
              {[
                { value: "light", label: "Terang", icon: Sun },
                { value: "dark", label: "Gelap", icon: Moon },
                { value: "system", label: "Sistem", icon: SunMoon },
              ].map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setTheme(opt.value)}
                  className={`flex flex-col items-center gap-1.5 rounded-lg border p-3 text-xs transition hover:border-primary/50 ${
                    theme === opt.value
                      ? "border-primary bg-accent"
                      : "border-border"
                  }`}
                >
                  <opt.icon className="size-4" />
                  {opt.label}
                </button>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Tentang Aplikasi</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted-foreground">
              <p>
                <span className="font-medium text-foreground">ATLAS</span> —
                Archive, Translation, Library &amp; AI System
              </p>
              <p>Tahap 1 — Fondasi Enterprise (tanpa OCR &amp; AI)</p>
              <p>Versi 0.1.0</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Sesi</CardTitle>
              <CardDescription>Keluar dari akun Anda saat ini.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="destructive" className="w-full" onClick={logout}>
                Keluar
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
