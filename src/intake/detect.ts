import { FORMAT_LABEL } from '../domain/labels';
import type { FileFormat } from '../domain/types';
import { listZipEntries } from './ooxml';

const EXTENSIONS: Record<string, FileFormat> = {
  pdf: 'pdf',
  docx: 'docx', docm: 'docx', dotx: 'docx',
  xlsx: 'xlsx', xlsm: 'xlsx',
  pptx: 'pptx', ppsx: 'pptx',
  jpg: 'jpg', jpeg: 'jpg', jfif: 'jpg',
  png: 'png',
  tif: 'tiff', tiff: 'tiff',
  gif: 'gambar', bmp: 'gambar', webp: 'gambar',
  doc: 'ole', xls: 'ole', ppt: 'ole', msg: 'ole',
};
const TEXT_EXTENSIONS = new Set(['txt', 'csv', 'tsv', 'md', 'json', 'xml', 'log', 'eml', 'yaml', 'yml']);

export const extensionOf = (name: string) => /\.([^.]+)$/.exec(name)?.[1].toLowerCase() ?? '';

function detectFromContent(bytes: Uint8Array, extension: string): FileFormat {
  const starts = (...signature: number[]) => signature.every((b, i) => bytes[i] === b);
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));

  if (ascii(0, Math.min(1024, bytes.length)).includes('%PDF-')) return 'pdf';
  if (starts(0xff, 0xd8, 0xff)) return 'jpg';
  if (starts(0x89, 0x50, 0x4e, 0x47)) return 'png';
  if (starts(0x49, 0x49, 0x2a, 0) || starts(0x4d, 0x4d, 0, 0x2a)) return 'tiff';
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) return 'ole';
  if (ascii(0, 4) === 'GIF8' || (ascii(0, 2) === 'BM' && extension === 'bmp')) return 'gambar';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'gambar';
  if (starts(0x50, 0x4b, 3, 4)) {
    const entries = listZipEntries(bytes);
    if (entries.includes('word/document.xml')) return 'docx';
    if (entries.includes('xl/workbook.xml')) return 'xlsx';
    if (entries.includes('ppt/presentation.xml')) return 'pptx';
    return 'lain';
  }
  if (TEXT_EXTENSIONS.has(extension) && !bytes.subarray(0, 4096).includes(0)) return 'teks';
  return 'lain';
}

/** Format ditentukan dari isi file; ekstensi hanya dipakai untuk memperingatkan ketidakcocokan. */
export function detectFormat(name: string, bytes: Uint8Array): { format: FileFormat; warning: string | null } {
  const extension = extensionOf(name);
  const format = detectFromContent(bytes, extension);
  const expected = EXTENSIONS[extension];
  if (!expected || expected === format) return { format, warning: null };
  if (format === 'ole') {
    return { format, warning: 'Dokumen Office ini memakai format lama atau dikunci kata sandi, sehingga isinya tidak bisa dibaca.' };
  }
  if (format === 'lain') {
    return { format, warning: `Isi file bukan ${FORMAT_LABEL[expected]} yang valid. File mungkin rusak.` };
  }
  return { format, warning: `Ekstensi .${extension} tidak cocok dengan isinya (${FORMAT_LABEL[format]}).` };
}
