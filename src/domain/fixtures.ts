import type { ArchiveRecord, RoleId, User } from './types';

const user = (role: RoleId, unit = 'Sekretaris Perusahaan'): User => ({ id: `u-${role}`, name: role, role, unit });

/** Hanya untuk pengujian. */
export const USERS: Record<RoleId, User> = {
  admin: user('admin'),
  arsiparis: user('arsiparis'),
  pimpinan: user('pimpinan'),
  pengguna: user('pengguna', 'Sarana'),
  auditor: user('auditor', 'Keuangan'),
};

export function makeRecord(patch: Partial<ArchiveRecord>): ArchiveRecord {
  return {
    id: 'ARS-2026-000001-0',
    version: 1,
    title: 'Laporan uji',
    documentNumber: 'LP.1/2026',
    documentType: 'Laporan',
    documentDate: '2026-01-02',
    creator: '',
    unit: 'Keuangan',
    description: '',
    classificationCode: 'KU.01',
    security: 'biasa',
    tags: [],
    source: 'unggah',
    sourceApp: '',
    vital: false,
    safeguarded: false,
    historical: false,
    legalHold: null,
    verification: 'menunggu',
    verificationNote: '',
    verifiedBy: null,
    verifiedAt: null,
    validatedBy: null,
    validatedAt: null,
    lifecycle: 'aktif',
    disposal: null,
    files: [],
    physical: null,
    relatedIds: [],
    createdAt: '2026-01-02T00:00:00.000Z',
    createdBy: 'u-admin',
    updatedAt: '2026-01-02T00:00:00.000Z',
    sample: false,
    ...patch,
  };
}
