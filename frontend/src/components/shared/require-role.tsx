"use client";

import { ShieldAlert } from "lucide-react";

import { useAuth } from "@/context/auth-context";
import type { RoleName } from "@/lib/types";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

export function RequireRole({
  roles,
  children,
}: {
  roles: RoleName[];
  children: React.ReactNode;
}) {
  const { user } = useAuth();

  if (!user || !roles.includes(user.role.name)) {
    return (
      <Empty className="mt-10">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ShieldAlert />
          </EmptyMedia>
          <EmptyTitle>Akses Terbatas</EmptyTitle>
          <EmptyDescription>
            Halaman ini hanya dapat diakses oleh peran{" "}
            {roles.join(" atau ")}. Hubungi administrator jika Anda
            memerlukan akses.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return <>{children}</>;
}
