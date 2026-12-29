import type { ArchiveRecord, User, VerificationStatus } from './types';

export type VerificationAction = 'verifikasi' | 'validasi' | 'kembalikan' | 'ajukan_ulang';

const TRANSITIONS: Record<VerificationAction, { from: VerificationStatus[]; to: VerificationStatus }> = {
  verifikasi: { from: ['menunggu'], to: 'terverifikasi' },
  validasi: { from: ['terverifikasi'], to: 'tervalidasi' },
  kembalikan: { from: ['menunggu', 'terverifikasi'], to: 'perbaikan' },
  ajukan_ulang: { from: ['perbaikan'], to: 'menunggu' },
};

export class WorkflowError extends Error {}

/** Kolom yang wajib terisi sebelum arsip boleh diverifikasi. */
export function missingMetadata(record: ArchiveRecord): string[] {
  const missing: string[] = [];
  if (!record.title.trim()) missing.push('Judul');
  if (!record.documentType) missing.push('Jenis dokumen');
  if (!record.documentDate) missing.push('Tanggal dokumen');
  if (!record.unit) missing.push('Unit kerja');
  if (!record.classificationCode) missing.push('Klasifikasi');
  return missing;
}

export const canTransition = (status: VerificationStatus, action: VerificationAction) =>
  TRANSITIONS[action].from.includes(status);

export function transitionVerification(
  record: ArchiveRecord,
  action: VerificationAction,
  user: User,
  note: string,
  now: string,
): ArchiveRecord {
  if (record.lifecycle === 'musnah') throw new WorkflowError('Arsip sudah dimusnahkan');
  if (!canTransition(record.verification, action)) {
    throw new WorkflowError('Status arsip saat ini tidak mengizinkan tindakan ini');
  }
  if (action === 'kembalikan' && !note.trim()) {
    throw new WorkflowError('Alasan pengembalian wajib diisi');
  }
  if (action === 'verifikasi') {
    const missing = missingMetadata(record);
    if (missing.length > 0) throw new WorkflowError(`Metadata belum lengkap: ${missing.join(', ')}`);
  }
  if (action === 'validasi' && record.verifiedBy === user.id) {
    throw new WorkflowError('Validasi harus dilakukan orang yang berbeda dari pemeriksa');
  }

  const next = { ...record, verification: TRANSITIONS[action].to, verificationNote: note.trim() };
  if (action === 'verifikasi') return { ...next, verifiedBy: user.id, verifiedAt: now };
  if (action === 'validasi') return { ...next, validatedBy: user.id, validatedAt: now };
  return { ...next, verifiedBy: null, verifiedAt: null, validatedBy: null, validatedAt: null };
}

/** Isi yang sudah diperiksa berubah, jadi pemeriksaan harus diulang. */
export function reopenAfterEdit(record: ArchiveRecord): ArchiveRecord {
  if (record.verification === 'menunggu' || record.verification === 'perbaikan') return record;
  return {
    ...record,
    verification: 'menunggu',
    verificationNote: 'Metadata atau file berubah setelah diperiksa',
    verifiedBy: null,
    verifiedAt: null,
    validatedBy: null,
    validatedAt: null,
  };
}
