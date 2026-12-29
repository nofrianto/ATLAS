import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { detectFormat } from './detect';
import { docxText, readDocx, readPptx, readXlsx } from './ooxml';

const pack = (files: Record<string, string>) => zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));

const docx = pack({
  'word/document.xml':
    '<w:document xmlns:w="w"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Judul</w:t></w:r></w:p><w:p><w:r><w:t>Isi &amp; </w:t></w:r><w:r><w:t>lanjutan</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>A</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>B</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>',
});

describe('OOXML', () => {
  it('membaca paragraf dan tabel DOCX', () => {
    expect(docxText(readDocx(docx))).toBe('Judul\nIsi & lanjutan\nA\tB');
    expect(readDocx(docx)[0].type).toBe('heading');
  });

  it('membaca string bersama, tanggal, dan kolom yang dilompati pada XLSX', () => {
    const [sheet] = readXlsx(
      pack({
        'xl/workbook.xml': '<workbook xmlns:r="r"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>',
        'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
        'xl/sharedStrings.xml': '<sst><si><t>Tanggal</t></si></sst>',
        'xl/styles.xml': '<styleSheet><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>',
        'xl/worksheets/sheet1.xml':
          '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" s="1"><v>45292</v></c><c r="D1"><v>45292</v></c></row></sheetData></worksheet>',
      }),
    );
    expect(sheet).toMatchObject({ name: 'Data', rows: [['Tanggal', '', '2024-01-01', '45292']] });
  });

  it('mengikuti urutan salindia presentasi, bukan nama filenya', () => {
    const slide = (text: string) => `<p:sld xmlns:p="p" xmlns:a="a"><a:p><a:r><a:t>${text}</a:t></a:r></a:p></p:sld>`;
    const slides = readPptx(
      pack({
        'ppt/presentation.xml': '<p:presentation xmlns:p="p" xmlns:r="r"><p:sldIdLst><p:sldId r:id="b"/><p:sldId r:id="a"/></p:sldIdLst></p:presentation>',
        'ppt/_rels/presentation.xml.rels': '<Relationships><Relationship Id="a" Target="slides/slide1.xml"/><Relationship Id="b" Target="slides/slide2.xml"/></Relationships>',
        'ppt/slides/slide1.xml': slide('Kedua'),
        'ppt/slides/slide2.xml': slide('Pertama'),
      }),
    );
    expect(slides.map((s) => s.lines[0])).toEqual(['Pertama', 'Kedua']);
  });
});

describe('deteksi format', () => {
  it('memakai isi file, bukan ekstensi', () => {
    expect(detectFormat('a.docx', docx)).toEqual({ format: 'docx', warning: null });
    const jpg = detectFormat('a.pdf', new Uint8Array([0xff, 0xd8, 0xff, 0xe0]));
    expect(jpg.format).toBe('jpg');
    expect(jpg.warning).toMatch(/tidak cocok/);
  });

  it('memperingatkan dokumen Office yang dikunci dan file yang rusak', () => {
    expect(detectFormat('a.xlsx', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])).warning).toMatch(/kata sandi/);
    expect(detectFormat('a.png', new Uint8Array([1, 2, 3])).warning).toMatch(/rusak/);
  });
});
