// OCR dan perender PDF harus berjalan tanpa CDN, jadi asetnya disalin dari
// node_modules ke public/vendor sebelum dev dan build.
import { cpSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const modules = join(root, 'node_modules');
const vendor = join(root, 'public', 'vendor');

rmSync(vendor, { recursive: true, force: true });
mkdirSync(join(vendor, 'tesseract', 'core'), { recursive: true });
mkdirSync(join(vendor, 'tesseract', 'lang'), { recursive: true });

cpSync(
  join(modules, 'tesseract.js/dist/worker.min.js'),
  join(vendor, 'tesseract/worker.min.js'),
);
for (const file of readdirSync(join(modules, 'tesseract.js-core'))) {
  if (file.endsWith('-lstm.wasm.js')) {
    cpSync(join(modules, 'tesseract.js-core', file), join(vendor, 'tesseract/core', file));
  }
}
for (const lang of ['ind', 'eng']) {
  cpSync(
    join(modules, `@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`),
    join(vendor, `tesseract/lang/${lang}.traineddata.gz`),
  );
}
for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  cpSync(join(modules, 'pdfjs-dist', dir), join(vendor, 'pdfjs', dir), { recursive: true });
}
