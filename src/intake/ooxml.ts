import { unzipSync } from 'fflate';
import type { FileProperties } from '../domain/metadata';

export type DocBlock =
  | { type: 'heading' | 'paragraph'; text: string }
  | { type: 'table'; rows: string[][] };

export interface SheetData {
  name: string;
  rows: string[][];
  truncated: boolean;
}

export interface SlideData {
  number: number;
  lines: string[];
}

const MAX_ENTRY_BYTES = 120 * 1024 * 1024;
const MAX_SHEET_ROWS = 5000;
const decoder = new TextDecoder();

export function listZipEntries(bytes: Uint8Array): string[] {
  const names: string[] = [];
  try {
    unzipSync(bytes, {
      filter: (file) => {
        names.push(file.name);
        return false;
      },
    });
  } catch {
    return [];
  }
  return names;
}

function openPackage(bytes: Uint8Array, pattern: RegExp): Map<string, string> {
  const files = unzipSync(bytes, {
    filter: (file) => {
      if (!pattern.test(file.name)) return false;
      if (file.originalSize > MAX_ENTRY_BYTES) throw new Error('Isi dokumen terlalu besar untuk dibaca di browser');
      return true;
    },
  });
  return new Map(Object.entries(files).map(([name, data]) => [name, decoder.decode(data)]));
}

function parseXml(source: string | undefined): Document | null {
  if (!source) return null;
  const doc = new DOMParser().parseFromString(source, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) throw new Error('Struktur dokumen rusak');
  return doc;
}

const all = (node: Document | Element, name: string) => [...node.getElementsByTagNameNS('*', name)];
const children = (node: Element, name: string) => [...node.children].filter((c) => c.localName === name);
const attr = (node: Element, name: string) =>
  [...node.attributes].find((a) => a.localName === name)?.value ?? null;

export function readProperties(bytes: Uint8Array): FileProperties {
  const doc = parseXml(openPackage(bytes, /^docProps\/core\.xml$/).get('docProps/core.xml'));
  if (!doc) return {};
  const value = (name: string) => all(doc, name)[0]?.textContent?.trim() || undefined;
  return { title: value('title'), author: value('creator'), created: value('created') };
}

// DOCX

function runText(node: Element): string {
  let text = '';
  for (const el of node.getElementsByTagNameNS('*', '*')) {
    if (el.localName === 't') text += el.textContent;
    else if (el.localName === 'tab') text += el.parentElement?.localName === 'r' ? '\t' : '';
    else if (el.localName === 'br' || el.localName === 'cr') text += '\n';
  }
  return text;
}

export function readDocx(bytes: Uint8Array): DocBlock[] {
  const doc = parseXml(openPackage(bytes, /^word\/document\.xml$/).get('word/document.xml'));
  const body = doc && all(doc, 'body')[0];
  if (!body) throw new Error('Isi dokumen tidak ditemukan');
  const blocks: DocBlock[] = [];

  const visit = (parent: Element) => {
    for (const el of parent.children) {
      if (el.localName === 'p') {
        const text = runText(el).trim();
        if (!text) continue;
        const style = all(el, 'pStyle')[0];
        const isHeading = style ? /heading|title|judul/i.test(attr(style, 'val') ?? '') : false;
        blocks.push({ type: isHeading ? 'heading' : 'paragraph', text });
      } else if (el.localName === 'tbl') {
        const rows = children(el, 'tr').map((tr) =>
          children(tr, 'tc').map((tc) => all(tc, 'p').map(runText).join('\n').trim()),
        );
        if (rows.length) blocks.push({ type: 'table', rows });
      } else if (el.localName === 'sdt') {
        const content = children(el, 'sdtContent')[0];
        if (content) visit(content);
      }
    }
  };
  visit(body);
  return blocks;
}

export const docxText = (blocks: DocBlock[]) =>
  blocks.map((b) => (b.type === 'table' ? b.rows.map((r) => r.join('\t')).join('\n') : b.text)).join('\n');

// XLSX

const BUILTIN_DATE_FORMATS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);

function dateStyles(styles: Document | null): boolean[] {
  if (!styles) return [];
  const custom = new Map(all(styles, 'numFmt').map((f) => [attr(f, 'numFmtId'), attr(f, 'formatCode') ?? '']));
  const cellXfs = all(styles, 'cellXfs')[0];
  if (!cellXfs) return [];
  return children(cellXfs, 'xf').map((xf) => {
    const id = attr(xf, 'numFmtId');
    const code = custom.get(id)?.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
    return code !== undefined ? /[dmyhs]/i.test(code) : BUILTIN_DATE_FORMATS.has(Number(id));
  });
}

function excelDate(serial: number, date1904: boolean): string {
  const ms = Math.round((serial - (date1904 ? 24107 : 25569)) * 86_400_000);
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return String(serial);
  const iso = date.toISOString();
  return serial % 1 === 0 ? iso.slice(0, 10) : `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

function columnIndex(ref: string): number {
  let index = 0;
  for (const char of ref) {
    const code = char.charCodeAt(0);
    if (code < 65 || code > 90) break;
    index = index * 26 + (code - 64);
  }
  return index - 1;
}

function resolvePath(base: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = base.split('/');
  for (const part of target.split('/')) {
    if (part === '..') parts.pop();
    else if (part !== '.') parts.push(part);
  }
  return parts.join('/');
}

function relationships(source: string | undefined, base: string): Map<string, string> {
  const doc = parseXml(source);
  return new Map(
    (doc ? all(doc, 'Relationship') : []).map((r) => [attr(r, 'Id') ?? '', resolvePath(base, attr(r, 'Target') ?? '')]),
  );
}

const richText = (node: Element) =>
  all(node, 't')
    .filter((t) => t.parentElement?.localName !== 'rPh')
    .map((t) => t.textContent)
    .join('');

export function readXlsx(bytes: Uint8Array): SheetData[] {
  const files = openPackage(bytes, /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|styles\.xml|worksheets\/[^/]+\.xml)$/);
  const workbook = parseXml(files.get('xl/workbook.xml'));
  if (!workbook) throw new Error('Buku kerja tidak ditemukan');
  const strings = parseXml(files.get('xl/sharedStrings.xml'));
  const shared = strings ? all(strings, 'si').map(richText) : [];
  const isDate = dateStyles(parseXml(files.get('xl/styles.xml')));
  const properties = all(workbook, 'workbookPr')[0];
  const date1904 = ['1', 'true'].includes((properties && attr(properties, 'date1904')) ?? '');
  const targets = relationships(files.get('xl/_rels/workbook.xml.rels'), 'xl');

  return all(workbook, 'sheet').flatMap((sheet) => {
    const doc = parseXml(files.get(targets.get(sheet.getAttribute('r:id') ?? '') ?? ''));
    if (!doc) return [];
    const rowNodes = all(doc, 'row');
    const rows = rowNodes.slice(0, MAX_SHEET_ROWS).map((row) => {
      const cells: string[] = [];
      children(row, 'c').forEach((cell, position) => {
        const ref = attr(cell, 'r');
        const index = ref ? columnIndex(ref) : position;
        const type = attr(cell, 't');
        const raw = children(cell, 'v')[0]?.textContent ?? '';
        let value = raw;
        if (type === 's') value = shared[Number(raw)] ?? '';
        else if (type === 'inlineStr') value = richText(cell);
        else if (type === 'b') value = raw === '1' ? 'TRUE' : 'FALSE';
        else if (raw && (!type || type === 'n') && isDate[Number(attr(cell, 's') ?? 0)]) value = excelDate(Number(raw), date1904);
        while (cells.length < index) cells.push('');
        cells[index] = value;
      });
      return cells;
    });
    return [{ name: attr(sheet, 'name') ?? 'Sheet', rows: rows.filter((r) => r.some(Boolean)), truncated: rowNodes.length > MAX_SHEET_ROWS }];
  });
}

export const xlsxText = (sheets: SheetData[]) =>
  sheets.map((s) => `[${s.name}]\n${s.rows.map((r) => r.filter(Boolean).join('\t')).join('\n')}`).join('\n\n');

// PPTX

export function readPptx(bytes: Uint8Array): SlideData[] {
  const files = openPackage(bytes, /^ppt\/(presentation\.xml|_rels\/presentation\.xml\.rels|slides\/slide\d+\.xml)$/);
  const presentation = parseXml(files.get('ppt/presentation.xml'));
  if (!presentation) throw new Error('Presentasi tidak ditemukan');
  const targets = relationships(files.get('ppt/_rels/presentation.xml.rels'), 'ppt');
  return all(presentation, 'sldId').flatMap((slide, index) => {
    const doc = parseXml(files.get(targets.get(slide.getAttribute('r:id') ?? '') ?? ''));
    if (!doc) return [];
    const lines = all(doc, 'p').map((p) => runText(p).trim()).filter(Boolean);
    return [{ number: index + 1, lines }];
  });
}

export const pptxText = (slides: SlideData[]) => slides.map((s) => s.lines.join('\n')).join('\n\n');
