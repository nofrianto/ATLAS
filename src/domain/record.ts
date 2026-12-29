import type { ArchiveRecord, Medium, StorageLocation } from './types';

export function mediumOf(record: Pick<ArchiveRecord, 'files' | 'physical'>): Medium {
  if (record.physical && record.files.length > 0) return 'hibrida';
  return record.physical ? 'fisik' : 'digital';
}

export const locationPath = (l: StorageLocation) =>
  [l.building, l.room, `Rak ${l.rack}`, `Boks ${l.box}`].join(' / ');

export function toCsv(rows: string[][]): string {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}

/** Awalan =, +, -, @ diberi kutip tunggal agar Excel tidak mengeksekusinya sebagai rumus. */
function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
