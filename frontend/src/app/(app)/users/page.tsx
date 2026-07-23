"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/shared/page-header";
import { RequireRole } from "@/components/shared/require-role";
import { useApi } from "@/hooks/use-api";
import { useAuth } from "@/context/auth-context";
import { apiFetch, ApiError } from "@/lib/api";
import { ROLES, roleBadgeVariant } from "@/lib/permissions";
import type { NamedEntity, Role, User } from "@/lib/types";
import { formatDate } from "@/lib/format";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface UserFormState {
  full_name: string;
  email: string;
  password: string;
  role_id: string;
  department_id: string;
  phone: string;
  is_active: boolean;
}

const emptyForm: UserFormState = {
  full_name: "",
  email: "",
  password: "",
  role_id: "",
  department_id: "",
  phone: "",
  is_active: true,
};

function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function UsersManager() {
  const { user: currentUser } = useAuth();
  const { data: users, isLoading, mutate } = useApi<User[]>("/users");
  const { data: roles } = useApi<Role[]>("/users/roles/all");
  const { data: departments } = useApi<NamedEntity[]>(
    "/master-data/departments"
  );

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState<UserFormState>(emptyForm);
  const [isSaving, setIsSaving] = useState(false);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setOpen(true);
  }

  function openEdit(u: User) {
    setEditing(u);
    setForm({
      full_name: u.full_name,
      email: u.email,
      password: "",
      role_id: String(u.role.id),
      department_id: u.department ? String(u.department.id) : "",
      phone: u.phone ?? "",
      is_active: u.is_active,
    });
    setOpen(true);
  }

  function update<K extends keyof UserFormState>(
    key: K,
    value: UserFormState[K]
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    try {
      if (editing) {
        const payload: Record<string, unknown> = {
          full_name: form.full_name,
          email: form.email,
          role_id: Number(form.role_id),
          department_id: form.department_id ? Number(form.department_id) : null,
          phone: form.phone || null,
          is_active: form.is_active,
        };
        if (form.password) payload.password = form.password;
        await apiFetch(`/users/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        toast.success("Pengguna berhasil diperbarui");
      } else {
        await apiFetch("/users", {
          method: "POST",
          body: JSON.stringify({
            full_name: form.full_name,
            email: form.email,
            password: form.password,
            role_id: Number(form.role_id),
            department_id: form.department_id
              ? Number(form.department_id)
              : null,
            phone: form.phone || null,
          }),
        });
        toast.success("Pengguna berhasil ditambahkan");
      }
      await mutate();
      setOpen(false);
    } catch (err) {
      toast.error("Gagal menyimpan pengguna", {
        description: err instanceof ApiError ? err.message : undefined,
      });
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete(u: User) {
    try {
      await apiFetch(`/users/${u.id}`, { method: "DELETE" });
      await mutate();
      toast.success("Pengguna dihapus");
    } catch (err) {
      toast.error("Gagal menghapus pengguna", {
        description: err instanceof ApiError ? err.message : undefined,
      });
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        description="Kelola akun pengguna dan peran akses: Administrator, Penerjemah, dan Pengguna Biasa."
        actions={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={openCreate}>
                <Plus className="size-4" /> Tambah Pengguna
              </Button>
            </DialogTrigger>
            <DialogContent>
              <form onSubmit={handleSubmit}>
                <DialogHeader>
                  <DialogTitle>
                    {editing ? "Ubah Pengguna" : "Tambah Pengguna"}
                  </DialogTitle>
                  <DialogDescription>
                    Lengkapi data pengguna dan tentukan peran aksesnya.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-3 py-4">
                  <div className="space-y-2">
                    <Label>Nama Lengkap</Label>
                    <Input
                      value={form.full_name}
                      onChange={(e) => update("full_name", e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Email</Label>
                    <Input
                      type="email"
                      value={form.email}
                      onChange={(e) => update("email", e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>
                      Kata Sandi{" "}
                      {editing && (
                        <span className="text-xs text-muted-foreground">
                          (kosongkan jika tidak diubah)
                        </span>
                      )}
                    </Label>
                    <Input
                      type="password"
                      value={form.password}
                      onChange={(e) => update("password", e.target.value)}
                      required={!editing}
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Peran</Label>
                      <Select
                        value={form.role_id}
                        onValueChange={(v) => update("role_id", v)}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Pilih peran" />
                        </SelectTrigger>
                        <SelectContent>
                          {roles?.map((r) => (
                            <SelectItem key={r.id} value={String(r.id)}>
                              {r.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Departemen</Label>
                      <Select
                        value={form.department_id}
                        onValueChange={(v) => update("department_id", v)}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Pilih departemen" />
                        </SelectTrigger>
                        <SelectContent>
                          {departments?.map((d) => (
                            <SelectItem key={d.id} value={String(d.id)}>
                              {d.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>Nomor Telepon</Label>
                    <Input
                      value={form.phone}
                      onChange={(e) => update("phone", e.target.value)}
                    />
                  </div>
                  {editing && (
                    <div className="flex items-center justify-between rounded-lg border p-3">
                      <div>
                        <p className="text-sm font-medium">Akun Aktif</p>
                        <p className="text-xs text-muted-foreground">
                          Nonaktifkan untuk menangguhkan akses login.
                        </p>
                      </div>
                      <Switch
                        checked={form.is_active}
                        onCheckedChange={(v) => update("is_active", v)}
                      />
                    </div>
                  )}
                </div>
                <DialogFooter>
                  <Button type="submit" disabled={isSaving}>
                    Simpan
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        }
      />

      <Card>
        <CardContent className="pt-6">
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pengguna</TableHead>
                    <TableHead>Peran</TableHead>
                    <TableHead>Departemen</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Bergabung</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users?.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Avatar className="h-8 w-8">
                            <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                              {initials(u.full_name)}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="font-medium leading-tight">
                              {u.full_name}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {u.email}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={roleBadgeVariant(u.role.name)}>
                          {u.role.name}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {u.department?.name ?? "-"}
                      </TableCell>
                      <TableCell>
                        <Badge variant={u.is_active ? "secondary" : "outline"}>
                          {u.is_active ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(u.created_at)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEdit(u)}
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                disabled={u.id === currentUser?.id}
                              >
                                <Trash2 className="size-4 text-destructive" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>
                                  Hapus pengguna?
                                </AlertDialogTitle>
                                <AlertDialogDescription>
                                  &quot;{u.full_name}&quot; akan kehilangan
                                  akses ke sistem secara permanen.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Batal</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => handleDelete(u)}
                                >
                                  Hapus
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function UsersPage() {
  return (
    <RequireRole roles={[ROLES.ADMIN]}>
      <UsersManager />
    </RequireRole>
  );
}
