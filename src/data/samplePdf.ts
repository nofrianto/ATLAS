/** PDF satu halaman minimal untuk data contoh, agar pratinjau dan unduhan memakai file sungguhan. */
export function buildSamplePdf(title: string, lines: string[]): Uint8Array<ArrayBuffer> {
  const escape = (value: string) =>
    value.replace(/[–—]/g, '-').replace(/[^\x20-\x7e]/g, '?').replace(/([\\()])/g, '\\$1');
  const rows: string[] = [];
  let y = 780;
  const write = (text: string, size: number, font: 'F1' | 'F2', gap: number) => {
    for (const line of wrap(text, Math.floor(980 / size))) {
      rows.push(`BT /${font} ${size} Tf 56 ${y} Td (${escape(line)}) Tj ET`);
      y -= size * 1.45;
    }
    y -= gap;
  };
  write('DATA CONTOH - bukan dokumen resmi', 9, 'F2', 14);
  write(title, 15, 'F2', 12);
  for (const line of lines) write(line, 11, 'F1', 5);

  const content = rows.join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Uint8Array(new TextEncoder().encode(pdf));
}

function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if (line && line.length + word.length + 1 > width) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines;
}
