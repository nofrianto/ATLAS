import type { ArchiveRecord, Classification } from './types';

export type RetentionDue =
  | 'berjalan'
  | 'pindah_inaktif'
  | 'usul_musnah'
  | 'serah_permanen'
  | 'nilai_kembali'
  | 'tanpa_jadwal'
  | 'selesai';

export interface RetentionStatus {
  activeUntil: string | null;
  inactiveUntil: string | null;
  due: RetentionDue;
  /** Tanggal yang relevan untuk langkah berikutnya. */
  nextDate: string | null;
}

/** 29 Februari jatuh ke 28 Februari pada tahun bukan kabisat. */
export function addYears(date: string, years: number): string {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  const lastDay = new Date(Date.UTC(y + years, m, 0)).getUTCDate();
  return `${String(y + years).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(Math.min(d, lastDay)).padStart(2, '0')}`;
}

export function computeRetention(
  record: ArchiveRecord,
  classification: Classification | undefined,
  today: string,
): RetentionStatus {
  if (!classification) {
    const done = record.lifecycle === 'permanen' || record.lifecycle === 'musnah';
    return { activeUntil: null, inactiveUntil: null, nextDate: null, due: done ? 'selesai' : 'tanpa_jadwal' };
  }
  const start = record.documentDate ?? record.createdAt.slice(0, 10);
  const activeUntil = addYears(start, classification.activeYears);
  const inactiveUntil = addYears(activeUntil, classification.inactiveYears);
  const base = { activeUntil, inactiveUntil };

  if (record.lifecycle === 'permanen' || record.lifecycle === 'musnah') {
    return { ...base, nextDate: null, due: 'selesai' };
  }
  if (record.lifecycle === 'aktif') {
    return { ...base, nextDate: activeUntil, due: today >= activeUntil ? 'pindah_inaktif' : 'berjalan' };
  }
  if (today < inactiveUntil) return { ...base, nextDate: inactiveUntil, due: 'berjalan' };
  const due = (
    { musnah: 'usul_musnah', permanen: 'serah_permanen', dinilai: 'nilai_kembali' } as const
  )[classification.action];
  return { ...base, nextDate: inactiveUntil, due };
}

/** Alasan arsip belum boleh dimusnahkan; daftar kosong berarti boleh diusulkan. */
export function disposalBlockers(
  record: ArchiveRecord,
  classification: Classification | undefined,
  today: string,
): string[] {
  const blockers: string[] = [];
  const retention = computeRetention(record, classification, today);
  if (record.lifecycle === 'musnah') return ['Arsip sudah dimusnahkan'];
  if (record.lifecycle === 'permanen') return ['Arsip permanen tidak boleh dimusnahkan'];
  if (!classification) blockers.push('Klasifikasi belum ditetapkan');
  if (record.lifecycle === 'aktif') blockers.push('Arsip masih aktif');
  if (retention.inactiveUntil && today < retention.inactiveUntil) blockers.push('Masa retensi belum berakhir');
  if (classification?.action === 'permanen') blockers.push('Jadwal retensi menetapkan arsip ini permanen');
  if (record.vital) blockers.push('Ditandai arsip vital');
  if (record.safeguarded) blockers.push('Ditandai arsip terjaga');
  if (record.historical) blockers.push('Ditandai bernilai sejarah');
  if (record.legalHold) blockers.push('Dalam penahanan pemusnahan');
  if (record.physical?.loan) blockers.push('Arsip fisik sedang dipinjam');
  if (record.verification !== 'tervalidasi') blockers.push('Belum tervalidasi');
  return blockers;
}
