import type { IFD } from 'utif2';
import type { FileProperties } from '../domain/metadata';

const OCR_MIN_WIDTH = 1500;
const OCR_MAX_SIDE = 4000;

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Kanvas tidak tersedia di browser ini');
  return ctx;
}

export async function decodeImage(blob: Blob): Promise<HTMLCanvasElement> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    throw new Error('Gambar rusak atau tidak bisa dibaca browser');
  }
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  context(canvas).drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvas;
}

export interface TiffDocument {
  pageCount: number;
  renderPage(index: number): HTMLCanvasElement;
}

export async function openTiff(buffer: ArrayBuffer): Promise<TiffDocument> {
  const UTIF = await import('utif2');
  let pages: IFD[];
  try {
    pages = UTIF.decode(buffer).filter((ifd) => ifd.t256 !== undefined && ifd.t257 !== undefined);
  } catch {
    throw new Error('File TIFF rusak atau memakai varian yang tidak didukung');
  }
  if (pages.length === 0) throw new Error('File TIFF tidak memuat gambar');
  return {
    pageCount: pages.length,
    renderPage(index) {
      const ifd = pages[index];
      UTIF.decodeImage(buffer, ifd);
      const rgba = UTIF.toRGBA8(ifd);
      if (!ifd.width || !ifd.height || rgba.length < ifd.width * ifd.height * 4) {
        throw new Error('Kompresi TIFF ini tidak didukung');
      }
      const canvas = document.createElement('canvas');
      canvas.width = ifd.width;
      canvas.height = ifd.height;
      const image = context(canvas).createImageData(ifd.width, ifd.height);
      image.data.set(rgba.subarray(0, image.data.length));
      context(canvas).putImageData(image, 0, 0);
      // Dihapus, bukan dikosongkan: UTIF melewati halaman yang properti data-nya masih ada,
      // dan menyimpannya membuat TIFF banyak halaman menumpuk di memori.
      delete (ifd as Partial<IFD>).data;
      return canvas;
    },
  };
}

/** Tesseract paling akurat di sekitar 300 dpi, jadi gambar kecil diperbesar dan yang sangat besar dikecilkan. */
export function prepareForOcr(source: HTMLCanvasElement): HTMLCanvasElement {
  let scale = source.width < OCR_MIN_WIDTH ? Math.min(3, OCR_MIN_WIDTH / source.width) : 1;
  scale = Math.min(scale, OCR_MAX_SIDE / Math.max(source.width, source.height));
  if (scale === 1) return source;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  const ctx = context(canvas);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Haluskan bintik pindaian 1-bit dan noise dengan mengecilkan lalu membesarkan kembali. */
export function smoothForOcr(source: HTMLCanvasElement): HTMLCanvasElement {
  const small = document.createElement('canvas');
  small.width = Math.round(source.width / 2);
  small.height = Math.round(source.height / 2);
  context(small).imageSmoothingQuality = 'high';
  context(small).drawImage(source, 0, 0, small.width, small.height);
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  context(canvas).imageSmoothingQuality = 'high';
  context(canvas).drawImage(small, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Hash gradien 16x16: tetap mirip setelah ubah ukuran atau kompresi ulang. */
export function perceptualHash(source: HTMLCanvasElement): string {
  const size = 16;
  const canvas = document.createElement('canvas');
  canvas.width = size + 1;
  canvas.height = size;
  const ctx = context(canvas);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, size + 1, size);
  const { data } = ctx.getImageData(0, 0, size + 1, size);
  const gray = (x: number, y: number) => {
    const i = (y * (size + 1) + x) * 4;
    return data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
  };
  let hash = '';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x += 4) {
      let nibble = 0;
      for (let b = 0; b < 4; b++) nibble = (nibble << 1) | (gray(x + b, y) > gray(x + b + 1, y) + 2 ? 1 : 0);
      hash += nibble.toString(16);
    }
  }
  return hash;
}

export async function readImageProperties(buffer: ArrayBuffer): Promise<FileProperties> {
  try {
    const { default: exifr } = await import('exifr');
    const tags = (await exifr.parse(buffer, { iptc: true, xmp: false })) as Record<string, unknown> | undefined;
    if (!tags) return {};
    const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);
    const taken = tags.DateTimeOriginal ?? tags.CreateDate;
    return {
      title: text(tags.ImageDescription) ?? text(tags.ObjectName),
      author: text(tags.Artist) ?? text(tags.Byline),
      created: taken instanceof Date && !Number.isNaN(taken.getTime()) ? taken.toISOString() : undefined,
    };
  } catch {
    return {};
  }
}
