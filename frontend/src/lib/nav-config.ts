import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Library,
  UploadCloud,
  Languages,
  BookOpenText,
  FileText,
  Tags,
  Sparkles,
  Database,
  Users,
  Settings,
} from "lucide-react";

import type { RoleName } from "@/lib/types";
import { ROLES } from "@/lib/permissions";

export interface NavItem {
  title: string;
  url: string;
  icon: LucideIcon;
  roles?: RoleName[];
  description: string;
}

export const NAV_ITEMS: NavItem[] = [
  {
    title: "Dashboard",
    url: "/dashboard",
    icon: LayoutDashboard,
    description: "Ringkasan aktivitas dan statistik sistem",
  },
  {
    title: "Repository",
    url: "/repository",
    icon: Library,
    description: "Arsip dan pustaka dokumen digital",
  },
  {
    title: "Upload",
    url: "/upload",
    icon: UploadCloud,
    description: "Unggah dokumen arsip baru",
  },
  {
    title: "Translation",
    url: "/translation",
    icon: Languages,
    roles: [ROLES.ADMIN, ROLES.TRANSLATOR],
    description: "Antrean dan progres penerjemahan dokumen",
  },
  {
    title: "Viewer",
    url: "/viewer",
    icon: BookOpenText,
    description: "Pembaca dokumen dua panel: asli & terjemahan",
  },
  {
    title: "Resume",
    url: "/resume",
    icon: FileText,
    description: "Ringkasan / abstrak setiap dokumen arsip",
  },
  {
    title: "Metadata",
    url: "/metadata",
    icon: Tags,
    description: "Detail metadata katalogisasi dokumen",
  },
  {
    title: "AI Assistant",
    url: "/ai-assistant",
    icon: Sparkles,
    description: "Asisten AI (segera hadir pada tahap berikutnya)",
  },
  {
    title: "Master Data",
    url: "/master-data",
    icon: Database,
    roles: [ROLES.ADMIN],
    description: "Kelola kategori, jenis, bahasa, dan departemen",
  },
  {
    title: "Users",
    url: "/users",
    icon: Users,
    roles: [ROLES.ADMIN],
    description: "Kelola pengguna dan peran akses",
  },
  {
    title: "Settings",
    url: "/settings",
    icon: Settings,
    description: "Preferensi akun dan aplikasi",
  },
];

export function getNavItemsForRole(role?: RoleName | null): NavItem[] {
  return NAV_ITEMS.filter((item) => !item.roles || (role && item.roles.includes(role)));
}
