import type { DuplicateMatch } from './types';

const MINHASH_SIZE = 64;
const MIN_TOKENS = 12;

/** Skor mulai dari sini wajib diputuskan pengguna sebelum file didaftarkan. */
export const DECISION_THRESHOLD = 0.75;
const REPORT_THRESHOLD = 0.55;

export interface Fingerprint {
  title: string;
  documentNumber: string;
  sha256: string;
  minhash: number[];
  imageHash: string | null;
}

export interface DuplicateCandidate {
  target: DuplicateMatch['target'];
  targetId: string;
  title: string;
  documentNumber: string;
  files: Pick<Fingerprint, 'sha256' | 'minhash' | 'imageHash'>[];
}

export function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [];
}

function fnv1a(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function mix(hash: number, seed: number): number {
  let h = hash ^ Math.imul(seed + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Sidik jari isi teks. Porsi posisi yang sama pada dua sidik jari memperkirakan
 * kemiripan (Jaccard) pasangan kata kedua dokumen, tanpa menyimpan ulang teksnya.
 */
export function minhash(text: string): number[] {
  const tokens = tokenize(text);
  if (tokens.length < MIN_TOKENS) return [];
  const shingles = new Set<number>();
  for (let i = 0; i < tokens.length - 1; i++) shingles.add(fnv1a(`${tokens[i]} ${tokens[i + 1]}`));
  const signature = new Array<number>(MINHASH_SIZE).fill(0xffffffff);
  for (const shingle of shingles) {
    for (let i = 0; i < MINHASH_SIZE; i++) {
      const value = mix(shingle, i);
      if (value < signature[i]) signature[i] = value;
    }
  }
  return signature;
}

export function minhashSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let same = 0;
  for (let i = 0; i < a.length; i++) if (a[i] === b[i]) same++;
  return same / a.length;
}

/**
 * Bandingkan hash gambar (hex) hanya pada bit yang menyala. Halaman yang
 * dominan putih menghasilkan banyak bit nol yang selalu sama dan akan membuat
 * dokumen berbeda tampak mirip bila ikut dihitung.
 */
export function imageHashSimilarity(a: string | null, b: string | null): number {
  if (!a || !b || a.length !== b.length) return 0;
  let both = 0;
  let either = 0;
  for (let i = 0; i < a.length; i++) {
    const x = parseInt(a[i], 16);
    const y = parseInt(b[i], 16);
    both += popcount(x & y);
    either += popcount(x | y);
  }
  return either < 16 ? 0 : both / either;
}

function popcount(n: number): number {
  let count = 0;
  while (n) {
    count += n & 1;
    n >>= 1;
  }
  return count;
}

/** Koefisien Dice atas trigram karakter; tahan beda tanda baca dan urutan kecil. */
export function titleSimilarity(a: string, b: string): number {
  const x = trigrams(a);
  const y = trigrams(b);
  if (x.size === 0 || y.size === 0) return 0;
  let shared = 0;
  for (const gram of x) if (y.has(gram)) shared++;
  return (2 * shared) / (x.size + y.size);
}

function trigrams(value: string): Set<string> {
  const normalized = tokenize(value).join(' ');
  const grams = new Set<string>();
  for (let i = 0; i < normalized.length - 2; i++) grams.add(normalized.slice(i, i + 3));
  return grams;
}

/** Huruf dan angka yang sering tertukar oleh OCR disamakan, khusus untuk perbandingan. */
export const normalizeNumber = (value: string) =>
  value.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/[IL]/g, '1').replace(/O/g, '0');

const percent = (value: number) => `${Math.round(value * 100)}%`;

export function findDuplicates(
  subject: Fingerprint,
  candidates: DuplicateCandidate[],
): DuplicateMatch[] {
  const matches: DuplicateMatch[] = [];
  const number = normalizeNumber(subject.documentNumber);

  for (const candidate of candidates) {
    const { target, targetId } = candidate;
    if (subject.sha256 && candidate.files.some((f) => f.sha256 === subject.sha256)) {
      matches.push({
        kind: 'identik',
        target,
        targetId,
        score: 1,
        reasons: ['Isi file sama persis (SHA-256)'],
      });
      continue;
    }

    const text = Math.max(0, ...candidate.files.map((f) => minhashSimilarity(subject.minhash, f.minhash)));
    const image = Math.max(0, ...candidate.files.map((f) => imageHashSimilarity(subject.imageHash, f.imageHash)));
    const title = titleSimilarity(subject.title, candidate.title);
    const sameNumber = number.length >= 5 && number === normalizeNumber(candidate.documentNumber);

    const reasons: string[] = [];
    if (sameNumber) reasons.push('Nomor dokumen sama');
    if (text >= 0.4) reasons.push(`Isi teks mirip ${percent(text)}`);
    if (image >= 0.7) reasons.push(`Tampilan gambar mirip ${percent(image)}`);
    if (title >= 0.75) reasons.push(`Judul mirip ${percent(title)}`);

    // Judul seragam lazim pada laporan berkala, jadi judul saja tidak pernah
    // cukup untuk memaksa keputusan; perlu didukung nomor, isi, atau gambar.
    const score = Math.max(
      text,
      image >= 0.7 ? image : 0,
      sameNumber ? 0.8 + 0.15 * Math.max(title, text) : 0,
      title >= 0.75 ? 0.6 * title + 0.4 * text : 0,
    );
    if (reasons.length > 0 && score >= REPORT_THRESHOLD) {
      matches.push({ kind: 'mirip', target, targetId, score: Math.min(score, 0.99), reasons });
    }
  }

  return matches.sort((a, b) => b.score - a.score).slice(0, 5);
}

export const needsDecision = (matches: DuplicateMatch[]) =>
  matches.some((m) => m.kind === 'identik' || m.score >= DECISION_THRESHOLD);
