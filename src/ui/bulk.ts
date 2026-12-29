import type { ArchiveRecord } from '../domain/types';

export interface BulkResult {
  succeeded: number;
  failures: { id: string; title: string; reason: string }[];
}

/** Berurutan, supaya setiap arsip punya entri audit sendiri dan satu kegagalan tidak menghentikan yang lain. */
export async function runBulk(records: ArchiveRecord[], action: (record: ArchiveRecord) => Promise<unknown>): Promise<BulkResult> {
  const result: BulkResult = { succeeded: 0, failures: [] };
  for (const record of records) {
    try {
      await action(record);
      result.succeeded++;
    } catch (error) {
      result.failures.push({ id: record.id, title: record.title, reason: error instanceof Error ? error.message : String(error) });
    }
  }
  return result;
}

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
