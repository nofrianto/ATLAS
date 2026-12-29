import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import type { AuditEntry } from './types';

export const GENESIS = '0'.repeat(64);

export function hashEntry(entry: Omit<AuditEntry, 'hash' | 'seq'>): string {
  const payload = JSON.stringify([
    entry.prevHash,
    entry.at,
    entry.userId,
    entry.userName,
    entry.role,
    entry.action,
    entry.targetType,
    entry.targetId,
    entry.summary,
    (entry.changes ?? []).map((c) => [c.field, c.from, c.to]),
  ]);
  return bytesToHex(sha256(utf8ToBytes(payload)));
}

/** Mengembalikan nomor entri pertama yang rusak, atau null bila rantai utuh. */
export function findBrokenEntry(entries: AuditEntry[]): number | null {
  let prevHash = GENESIS;
  for (const entry of entries) {
    if (entry.sample) continue;
    if (entry.prevHash !== prevHash || hashEntry(entry) !== entry.hash) return entry.seq ?? 0;
    prevHash = entry.hash;
  }
  return null;
}
