import type { ArchiveRecord, RoleId, SecurityLevel, User } from './types';

export type Permission =
  | 'arsip.daftar'
  | 'arsip.ubah'
  | 'arsip.unduh'
  | 'verifikasi'
  | 'validasi'
  | 'lokasi.kelola'
  | 'retensi.usul'
  | 'retensi.setujui'
  | 'retensi.jadwal'
  | 'perlindungan.kelola'
  | 'audit.lihat'
  | 'akses.kelola'
  | 'sistem.kelola';

export const PERMISSION_LABEL: Record<Permission, string> = {
  'arsip.daftar': 'Mengunggah dan mendaftarkan arsip',
  'arsip.ubah': 'Mengubah metadata arsip',
  'arsip.unduh': 'Mengunduh file arsip',
  verifikasi: 'Memverifikasi arsip',
  validasi: 'Memvalidasi arsip',
  'lokasi.kelola': 'Mengelola lokasi dan peminjaman fisik',
  'retensi.usul': 'Memindahkan ke inaktif dan mengusulkan penyusutan',
  'retensi.setujui': 'Menyetujui dan melaksanakan penyusutan',
  'retensi.jadwal': 'Mengubah jadwal retensi',
  'perlindungan.kelola': 'Mengelola arsip vital, terjaga, dan penahanan',
  'audit.lihat': 'Melihat jejak audit',
  'akses.kelola': 'Mengelola pengguna dan peran',
  'sistem.kelola': 'Mengelola data contoh dan sistem',
};

const LEVELS: SecurityLevel[] = ['biasa', 'terbatas', 'rahasia', 'sangat_rahasia'];

export const ROLES: Record<RoleId, { permissions: Permission[]; clearance: SecurityLevel; ownUnitOnly: boolean }> = {
  admin: {
    permissions: Object.keys(PERMISSION_LABEL) as Permission[],
    clearance: 'sangat_rahasia',
    ownUnitOnly: false,
  },
  arsiparis: {
    permissions: ['arsip.daftar', 'arsip.ubah', 'arsip.unduh', 'verifikasi', 'lokasi.kelola', 'retensi.usul', 'perlindungan.kelola', 'audit.lihat'],
    clearance: 'rahasia',
    ownUnitOnly: false,
  },
  pimpinan: {
    permissions: ['arsip.unduh', 'validasi', 'retensi.setujui', 'perlindungan.kelola', 'audit.lihat'],
    clearance: 'sangat_rahasia',
    ownUnitOnly: false,
  },
  pengguna: { permissions: ['arsip.daftar', 'arsip.unduh'], clearance: 'terbatas', ownUnitOnly: true },
  auditor: { permissions: ['audit.lihat'], clearance: 'sangat_rahasia', ownUnitOnly: false },
};

export const can = (user: User, permission: Permission) => ROLES[user.role].permissions.includes(permission);

export function canView(user: User, record: Pick<ArchiveRecord, 'security' | 'unit'>): boolean {
  const role = ROLES[user.role];
  if (LEVELS.indexOf(record.security) > LEVELS.indexOf(role.clearance)) return false;
  return !role.ownUnitOnly || record.security === 'biasa' || record.unit === user.unit;
}

export class AccessError extends Error {}

export function requirePermission(user: User, permission: Permission): void {
  if (!can(user, permission)) {
    throw new AccessError(`Peran Anda tidak memiliki izin: ${PERMISSION_LABEL[permission]}`);
  }
}
