import type { FileFormat, MetadataField, Provenance } from './types';

export interface FileProperties {
  title?: string;
  author?: string;
  created?: string;
}

export interface ExtractedMetadata {
  title: string;
  documentNumber: string;
  documentType: string;
  documentDate: string | null;
  creator: string;
  provenance: Partial<Record<MetadataField, Provenance>>;
}

const MONTHS: Record<string, number> = {
  januari: 1, january: 1, jan: 1,
  februari: 2, february: 2, pebruari: 2, feb: 2,
  maret: 3, march: 3, mar: 3,
  april: 4, apr: 4,
  mei: 5, may: 5,
  juni: 6, june: 6, jun: 6,
  juli: 7, july: 7, jul: 7,
  agustus: 8, august: 8, agt: 8, aug: 8, ags: 8,
  september: 9, sept: 9, sep: 9,
  oktober: 10, october: 10, okt: 10, oct: 10,
  november: 11, nopember: 11, nov: 11,
  desember: 12, december: 12, des: 12, dec: 12,
};

function isoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const valid =
    year >= 1850 &&
    year <= new Date().getUTCFullYear() + 1 &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
  return valid ? date.toISOString().slice(0, 10) : null;
}

const WORD_DATE = new RegExp(
  `\\b(\\d{1,2})\\s+(${Object.keys(MONTHS).join('|')})\\.?\\s+(\\d{4})\\b`,
  'gi',
);
const NUMERIC_DATE = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/g;
const ISO_DATE = /(?<!\d)(\d{4})[-_.]?(\d{2})[-_.]?(\d{2})(?!\d)/g;

/** Tanggal pertama pada teks, dengan format Indonesia (hari dahulu). */
export function findDate(text: string): string | null {
  const found: { index: number; date: string }[] = [];
  const add = (index: number, date: string | null) => {
    if (date) found.push({ index, date });
  };
  for (const m of text.matchAll(WORD_DATE)) {
    add(m.index, isoDate(Number(m[3]), MONTHS[m[2].toLowerCase()], Number(m[1])));
  }
  for (const m of text.matchAll(NUMERIC_DATE)) add(m.index, isoDate(Number(m[3]), Number(m[2]), Number(m[1])));
  for (const m of text.matchAll(ISO_DATE)) add(m.index, isoDate(Number(m[1]), Number(m[2]), Number(m[3])));
  found.sort((a, b) => a.index - b.index);
  return found[0]?.date ?? null;
}

/**
 * Tanggal penandatanganan ("Bandung, 12 Maret 2024", "Tanggal: ...") didahulukan
 * daripada tanggal pertama, yang sering kali milik dokumen rujukan. Tanggal tanpa
 * label hanya dipercaya di bagian awal, dan tidak pada lembar kerja (isi tabel).
 */
export function findDocumentDate(text: string, isTable = false): string | null {
  const labelled =
    /(?:^|\n)\s*(?:tanggal|tgl\.?|date|ditetapkan di [^\n]{0,40}?tanggal|pada tanggal)\s*:?\s*([^\n]{6,40})/i.exec(text);
  const signed = /(?:^|\n|\s)[A-Z][a-z]+(?: [A-Z][a-z]+)?, (\d{1,2} \p{L}+ \d{4})/u.exec(text);
  return (
    (labelled && findDate(labelled[1])) || (signed && findDate(signed[1])) || (isTable ? null : findDate(text.slice(0, 1500)))
  );
}

export function findDocumentNumber(text: string): string {
  const labelled =
    /(?:^|\n|\s)(?:nomor|no\.?|number|ref\.?)\s*(?:dokumen|surat|kontrak|perjanjian|invoice)?\s*[:.]?\s*([A-Z0-9][A-Z0-9./_-]{3,60}\d[A-Z0-9./_-]*)/i.exec(text);
  const candidate = labelled?.[1] ?? /\b[A-Z0-9][A-Z0-9.-]*(?:\/[A-Z0-9.-]+){2,}\b/.exec(text)?.[0] ?? '';
  return candidate.replace(/[.\-_/]+$/, '');
}

/**
 * OCR kerap membaca angka Romawi bulan "III" sebagai "111" dan huruf "J" sebagai
 * ")". Hanya baris berlabel nomor yang diperbaiki, dan angka hanya diubah pada
 * segmen bulan tepat sebelum tahun.
 */
export function repairOcrNumbers(text: string): string {
  return text.replace(/((?:^|\n)\s*(?:nomor|no\.?)\s*[:.]\s*)([^\s\n]+)/gi, (_, label: string, value: string) => {
    const letters = value.replace(/\)/g, 'J').replace(/[|!]/g, 'I');
    const repaired = letters.replace(/\/([1IlVX]{1,4})(?=\/\d{4}\b)/, (segment, month: string) => {
      const roman = month.replace(/[1l]/g, 'I');
      return /^(I{1,3}|IV|VI{0,3}|IX|XI{0,2})$/.test(roman) ? `/${roman}` : segment;
    });
    return label + repaired;
  });
}

const TYPE_RULES: [RegExp, string][] = [
  [/\bnota dinas\b/i, 'Nota Dinas'],
  [/\bberita acara\b/i, 'Berita Acara'],
  [/\b(surat )?(perjanjian|kontrak|addendum|agreement)\b/i, 'Surat Perjanjian'],
  [/\b(surat )?keputusan\b/i, 'Surat Keputusan'],
  [/\bsurat tugas\b/i, 'Surat Tugas'],
  [/\bnotulen|risalah rapat|minutes of meeting\b/i, 'Notulen Rapat'],
  [/\binvoice|faktur|kuitansi\b/i, 'Invoice'],
  [/\b(standar(d)? (operasional )?prosedur|standard operating procedure|SOP)\b/i, 'Standar Prosedur'],
  [/\bgambar (teknik|kerja|rencana)|as[- ]built\b/i, 'Gambar Teknik'],
  [/\blaporan|report\b/i, 'Laporan'],
  [/\bsurat|perihal\b/i, 'Surat Dinas'],
];

function detectType(sources: [string, Provenance][], format: FileFormat): [string, Provenance] | null {
  for (const [text, provenance] of sources) {
    const rule = TYPE_RULES.find(([pattern]) => pattern.test(text));
    if (rule) return [rule[1], provenance];
  }
  if (format === 'pptx') return ['Presentasi', 'properti'];
  if (format === 'xlsx') return ['Data / Lembar Kerja', 'properti'];
  return null;
}

export function titleFromFileName(name: string): string {
  const base = name.replace(/\.[^.]+$/, '').replace(/[_+]+|(?<=\p{L})-(?=\p{L})/gu, ' ');
  const cleaned = base.replace(/\s+/g, ' ').trim();
  return cleaned ? cleaned[0].toUpperCase() + cleaned.slice(1) : name;
}

const GENERIC_TITLE = /^(untitled|document\d*|dokumen\d*|book\d*|presentation\d*|powerpoint presentation|microsoft word\b.*|scan\d*|img[\d_ -]*|anonymous|slide \d+)$/i;
const NOISE_LINE = /^(\[|(?:nomor|no|tanggal|lampiran|kepada|dari|hal|perihal|sifat|yth|tembusan|halaman|page)\b)/i;
const HEADER_LINE = /^(pt\.?\s|kementerian|jalan |jl\.? |telp|telepon|www\.|email|direktorat|unit |daerah operasi|divisi regional)/i;

function sentenceCase(value: string): string {
  if (value !== value.toUpperCase()) return value;
  const lower = value.toLowerCase().replace(/\b(bh|ka|cc|bb|km|sk|pt)\b/g, (code) => code.toUpperCase());
  return lower[0].toUpperCase() + lower.slice(1);
}

function findTitle(text: string): string {
  const subject = /(?:^|\n)\s*(?:perihal|hal|subject|tentang)\s*:\s*([^\n]{6,200})/i.exec(text);
  if (subject) return subject[1].trim();

  const lines = text
    .slice(0, 3000)
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 14);
  const about = lines.findIndex((l) => /^tentang\W*$/i.test(l));
  if (about > 0 && lines[about + 1]) return sentenceCase(lines[about + 1]);

  const isTitle = (line: string) =>
    line.length >= 8 &&
    line.length <= 160 &&
    (line.match(/\p{L}/gu)?.length ?? 0) / line.length > 0.6 &&
    !NOISE_LINE.test(line) &&
    !HEADER_LINE.test(line);
  const start = lines.findIndex(isTitle);
  if (start < 0) return '';
  let title = lines[start];
  // Judul huruf kapital sering patah ke baris berikutnya.
  for (let i = start + 1; i < lines.length && i <= start + 2; i++) {
    if (title !== title.toUpperCase() || lines[i] !== lines[i].toUpperCase() || !isTitle(lines[i])) break;
    title += ` ${lines[i]}`;
  }
  return sentenceCase(title);
}

function findCreator(text: string): string {
  const m = /(?:^|\n)\s*(?:dari|pencipta|disusun oleh|dibuat oleh|prepared by|from)\s*:\s*([^\n]{3,80})/i.exec(text);
  return m ? m[1].trim() : '';
}

export function extractMetadata(input: {
  fileName: string;
  text: string;
  fromOcr: boolean;
  format: FileFormat;
  properties: FileProperties;
}): ExtractedMetadata {
  const { fileName, text, fromOcr, format, properties } = input;
  const body: Provenance = fromOcr ? 'ocr' : 'isi';
  const provenance: ExtractedMetadata['provenance'] = {};
  const nameTitle = titleFromFileName(fileName);

  const propertyTitle = properties.title?.trim() ?? '';
  const textTitle = findTitle(text);
  let title = nameTitle;
  provenance.title = 'nama_file';
  // Pemindai sering mengisi properti judul dengan nama file.
  const isFileName = titleFromFileName(propertyTitle).toLowerCase() === nameTitle.toLowerCase();
  if (propertyTitle.length >= 6 && !isFileName && !GENERIC_TITLE.test(propertyTitle)) {
    title = propertyTitle;
    provenance.title = 'properti';
  } else if (textTitle) {
    title = textTitle;
    provenance.title = body;
  }

  const documentNumber = findDocumentNumber(fromOcr ? repairOcrNumbers(text.slice(0, 6000)) : text.slice(0, 6000));
  if (documentNumber) provenance.documentNumber = body;

  const type = detectType(
    [
      [title, provenance.title],
      [text.slice(0, 600), body],
      [nameTitle, 'nama_file'],
    ],
    format,
  );
  if (type) provenance.documentType = type[1];

  let documentDate = findDocumentDate(text.slice(0, 12_000), format === 'xlsx');
  if (documentDate) provenance.documentDate = body;
  else if ((documentDate = findDate(fileName.replace(/_/g, ' ')))) provenance.documentDate = 'nama_file';
  else if (properties.created && (documentDate = findDate(properties.created))) {
    provenance.documentDate = 'properti';
  }

  let creator = findCreator(text.slice(0, 6000));
  if (creator) provenance.creator = body;
  else if (properties.author && !/^(python-docx|openpyxl|user|admin|anonymous|windows user)$/i.test(properties.author.trim())) {
    creator = properties.author.trim();
    provenance.creator = 'properti';
  }

  return {
    title: title.replace(/[\s:;|’'"_-]+$/, '').slice(0, 200) || nameTitle,
    documentNumber,
    documentType: type?.[0] ?? '',
    documentDate,
    creator,
    provenance,
  };
}
