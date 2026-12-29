import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

/** WebCrypto hanya ada di konteks aman; akses lewat http di jaringan lokal memakai cadangan JS. */
export async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (globalThis.crypto?.subtle) {
    return bytesToHex(new Uint8Array(await crypto.subtle.digest('SHA-256', buffer)));
  }
  return bytesToHex(sha256(new Uint8Array(buffer)));
}
