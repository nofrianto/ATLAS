import type { FileProperties } from '../domain/metadata';
import type { FileFormat, TextMethod } from '../domain/types';
import { decodeImage, openTiff, perceptualHash, prepareForOcr, readImageProperties, smoothForOcr } from './image';
import { recognize } from './ocr';
import {
  docxText,
  pptxText,
  readDocx,
  readPptx,
  readProperties,
  readXlsx,
  xlsxText,
} from './ooxml';
import { openPdf, pdfPageText, renderPdfPage } from './pdf';

export interface ExtractResult {
  text: string;
  pages: number | null;
  textMethod: TextMethod;
  ocrConfidence: number | null;
  imageHash: string | null;
  properties: FileProperties;
  warnings: string[];
}

export interface ExtractContext {
  signal: AbortSignal;
  ocrPageLimit: number;
  report(stage: 'ekstraksi' | 'ocr', progress: number, detail: string): void;
}

const MIN_PAGE_CHARS = 20;
const RETRY_CONFIDENCE = 75;
const TEXT_LIMIT = 2_000_000;

const empty = (warnings: string[] = []): ExtractResult => ({
  text: '',
  pages: null,
  textMethod: 'tidak_ada',
  ocrConfidence: null,
  imageHash: null,
  properties: {},
  warnings,
});

export async function extract(
  blob: Blob,
  buffer: ArrayBuffer,
  format: FileFormat,
  ctx: ExtractContext,
): Promise<ExtractResult> {
  ctx.report('ekstraksi', 0, 'Membaca isi dokumen');
  const result = await extractByFormat(blob, buffer, format, ctx);
  return { ...result, text: result.text.slice(0, TEXT_LIMIT) };
}

async function extractByFormat(blob: Blob, buffer: ArrayBuffer, format: FileFormat, ctx: ExtractContext) {
  switch (format) {
    case 'pdf':
      return extractPdf(buffer, ctx);
    case 'docx':
    case 'xlsx':
    case 'pptx':
      return extractOffice(new Uint8Array(buffer), format);
    case 'jpg':
    case 'png':
    case 'gambar': {
      const canvas = await decodeImage(blob);
      const ocr = await ocrPages([1], () => Promise.resolve(canvas), ctx);
      return fromImage(ocr, 1, perceptualHash(canvas), await readImageProperties(buffer));
    }
    case 'tiff': {
      const tiff = await openTiff(buffer);
      const hash = perceptualHash(tiff.renderPage(0));
      const pages = Array.from({ length: tiff.pageCount }, (_, i) => i + 1);
      const ocr = await ocrPages(pages, (n) => Promise.resolve(tiff.renderPage(n - 1)), ctx);
      return fromImage(ocr, tiff.pageCount, hash, await readImageProperties(buffer));
    }
    case 'teks': {
      const text = new TextDecoder().decode(buffer);
      return { ...empty(), text, textMethod: text.trim() ? 'teks' : 'tidak_ada' } satisfies ExtractResult;
    }
    case 'ole':
      return empty(['Isi dokumen Office lama (.doc, .xls, .ppt) tidak bisa dibaca di browser. File tetap dapat diarsipkan.']);
    case 'lain':
      return empty(['Pratinjau dan ekstraksi belum tersedia untuk format ini. File tetap dapat diarsipkan.']);
  }
}

function extractOffice(bytes: Uint8Array, format: 'docx' | 'xlsx' | 'pptx'): ExtractResult {
  const properties = readProperties(bytes);
  let text: string;
  let pages: number | null = null;
  const warnings: string[] = [];
  if (format === 'docx') {
    text = docxText(readDocx(bytes));
  } else if (format === 'xlsx') {
    const sheets = readXlsx(bytes);
    text = xlsxText(sheets);
    pages = sheets.length;
    if (sheets.some((s) => s.truncated)) warnings.push('Hanya 5.000 baris pertama tiap lembar yang dibaca.');
  } else {
    const slides = readPptx(bytes);
    text = pptxText(slides);
    pages = slides.length;
  }
  const hasText = text.trim().length > 0;
  if (!hasText) warnings.push('Tidak ada teks di dalam dokumen. Gambar di dalam dokumen Office tidak di-OCR.');
  return { ...empty(warnings), text, pages, properties, textMethod: hasText ? 'teks' : 'tidak_ada' };
}

async function extractPdf(buffer: ArrayBuffer, ctx: ExtractContext): Promise<ExtractResult> {
  let doc;
  try {
    doc = await openPdf(buffer);
  } catch (error) {
    if (error instanceof Error && error.name === 'PasswordException') {
      return empty(['PDF dikunci kata sandi, sehingga isinya tidak bisa dibaca. File tetap dapat diarsipkan.']);
    }
    throw new Error('PDF rusak atau tidak bisa dibuka', { cause: error });
  }

  try {
    const info = (await doc.getMetadata().catch(() => null))?.info as Record<string, unknown> | undefined;
    const property = (key: string) => (typeof info?.[key] === 'string' ? (info[key] as string) : undefined);
    const properties: FileProperties = {
      title: property('Title'),
      author: property('Author'),
      created: property('CreationDate')?.replace(/^D:(\d{4})(\d{2})(\d{2}).*/, '$1-$2-$3'),
    };

    const texts: string[] = [];
    const scanned: number[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      ctx.signal.throwIfAborted();
      const text = await pdfPageText(doc, n);
      texts.push(text);
      if (text.replace(/\s/g, '').length < MIN_PAGE_CHARS) scanned.push(n);
      ctx.report('ekstraksi', n / doc.numPages, `Membaca halaman ${n} dari ${doc.numPages}`);
    }

    const hasNativeText = scanned.length < doc.numPages;
    if (scanned.length === 0) {
      return { ...empty(), text: texts.join('\n\n'), pages: doc.numPages, textMethod: 'teks', properties };
    }
    const pdf = doc;
    const ocr = await ocrPages(scanned, (n) => renderPdfPage(pdf, n, { width: 2000 }), ctx);
    for (const [page, text] of ocr.texts) texts[page - 1] = text;
    // Halaman kosong di antara halaman berteks bukan alasan untuk memperingatkan.
    const warnings = hasNativeText ? ocr.warnings.filter((w) => !w.startsWith('OCR tidak')) : ocr.warnings;
    const ocrFound = ocr.texts.size > 0;
    return {
      text: texts.join('\n\n').trim(),
      pages: doc.numPages,
      textMethod: hasNativeText ? (ocrFound ? 'campuran' : 'teks') : ocrFound ? 'ocr' : 'tidak_ada',
      ocrConfidence: ocr.confidence,
      imageHash: null,
      properties,
      warnings,
    };
  } finally {
    void doc.loadingTask.destroy();
  }
}

interface OcrPagesResult {
  texts: Map<number, string>;
  confidence: number | null;
  warnings: string[];
}

async function ocrPages(
  pages: number[],
  render: (page: number) => Promise<HTMLCanvasElement>,
  ctx: ExtractContext,
): Promise<OcrPagesResult> {
  const selected = pages.slice(0, ctx.ocrPageLimit);
  const texts = new Map<number, string>();
  const scores: number[] = [];
  ctx.report('ocr', 0, 'Menunggu giliran OCR');
  for (const [index, page] of selected.entries()) {
    const canvas = prepareForOcr(await render(page));
    const label = selected.length > 1 ? `OCR halaman ${index + 1} dari ${selected.length}` : 'Mengenali teks (OCR)';
    const report = (p: number) => ctx.report('ocr', (index + p) / selected.length, label);
    let result = await recognize(canvas, ctx.signal, report);
    if (result.confidence < RETRY_CONFIDENCE) {
      const retry = await recognize(smoothForOcr(canvas), ctx.signal, report);
      if (retry.confidence > result.confidence && retry.text.length >= result.text.length * 0.6) result = retry;
    }
    if (result.reliable) {
      texts.set(page, result.text);
      scores.push(result.confidence);
    }
  }
  const confidence = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  const warnings: string[] = [];
  if (selected.length < pages.length) {
    warnings.push(`OCR hanya dijalankan pada ${selected.length} dari ${pages.length} halaman pindaian sesuai batas.`);
  }
  if (texts.size === 0) warnings.push('OCR tidak menemukan teks yang bisa diandalkan.');
  else if (texts.size < selected.length) {
    warnings.push(`OCR tidak bisa membaca ${selected.length - texts.size} dari ${selected.length} halaman pindaian.`);
  }
  if (confidence !== null && confidence < 70) {
    warnings.push(`Keyakinan OCR rendah (${confidence}%). Periksa metadata terhadap dokumen asli.`);
  }
  return { texts, confidence, warnings };
}

function fromImage(
  ocr: OcrPagesResult,
  pages: number,
  imageHash: string,
  properties: FileProperties,
): ExtractResult {
  const text = [...ocr.texts.values()].join('\n\n');
  return {
    text,
    pages,
    properties,
    ocrConfidence: ocr.confidence,
    warnings: ocr.warnings,
    textMethod: text ? 'ocr' : 'tidak_ada',
    // Halaman berteks dibandingkan lewat teksnya; tampilan surat berkop sama terlalu mirip.
    imageHash: text.length < 60 ? imageHash : null,
  };
}
