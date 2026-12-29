import {
  Archive,
  CalendarClock,
  FileCheck,
  History,
  Landmark,
  LayoutDashboard,
  MapPin,
  Settings,
  ShieldCheck,
  Upload,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { Permission } from '../domain/access';

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  /** Huruf setelah "g" untuk berpindah lewat papan ketik. */
  key: string;
  permission?: Permission;
}

export const NAV_GROUPS: NavItem[][] = [
  [
    { path: '/', label: 'Dasbor', icon: LayoutDashboard, key: 'd' },
    { path: '/unggah', label: 'Unggah', icon: Upload, key: 'u', permission: 'arsip.daftar' },
    { path: '/arsip', label: 'Daftar arsip', icon: Archive, key: 'a' },
    { path: '/verifikasi', label: 'Verifikasi', icon: FileCheck, key: 'v' },
  ],
  [
    { path: '/lokasi', label: 'Lokasi fisik', icon: MapPin, key: 'l' },
    { path: '/retensi', label: 'Retensi dan penyusutan', icon: CalendarClock, key: 'r' },
    { path: '/permanen', label: 'Arsip permanen', icon: Landmark, key: 'p' },
    { path: '/perlindungan', label: 'Vital dan terjaga', icon: ShieldCheck, key: 't' },
  ],
  [
    { path: '/audit', label: 'Jejak audit', icon: History, key: 'j', permission: 'audit.lihat' },
    { path: '/akses', label: 'Akses dan peran', icon: Users, key: 'k' },
    { path: '/pengaturan', label: 'Pengaturan', icon: Settings, key: 's' },
  ],
];

export const NAV_ITEMS = NAV_GROUPS.flat();
