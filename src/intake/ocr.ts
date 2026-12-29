import type { Worker } from 'tesseract.js';

const VENDOR = `${import.meta.env.BASE_URL}vendor/tesseract/`;
const MIN_CONFIDENCE = 40;

let worker: Promise<Worker> | null = null;
let queue: Promise<unknown> = Promise.resolve();
let onProgress: (progress: number) => void = () => {};

function getWorker(): Promise<Worker> {
  worker ??= (async () => {
    const { createWorker, OEM } = await import('tesseract.js');
    const origin = new URL(VENDOR, location.href).href;
    return createWorker(['ind', 'eng'], OEM.LSTM_ONLY, {
      workerPath: `${origin}worker.min.js`,
      corePath: `${origin}core`,
      langPath: `${origin}lang`,
      workerBlobURL: false,
      logger: (m) => {
        if (m.status === 'recognizing text') onProgress(m.progress);
      },
      errorHandler: (error: unknown) => console.error('OCR', error),
    });
  })();
  worker.catch(() => {
    worker = null;
  });
  return worker;
}

async function stopWorker() {
  const current = worker;
  worker = null;
  await (await current?.catch(() => null))?.terminate();
}

export interface OcrResult {
  text: string;
  confidence: number;
  /** false bila keyakinan terlalu rendah, misalnya foto tanpa tulisan. */
  reliable: boolean;
}

/** Satu worker dipakai bergantian karena tiap instans memakan ratusan MB memori. */
export function recognize(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  progress: (value: number) => void,
): Promise<OcrResult> {
  const run = queue.then(async () => {
    signal.throwIfAborted();
    let abort = () => {};
    const aborted = new Promise<never>((_, reject) => {
      abort = () => reject(signal.reason);
      signal.addEventListener('abort', abort, { once: true });
    });
    try {
      const work = (async () => {
        const active = await getWorker();
        onProgress = progress;
        return active.recognize(canvas);
      })();
      const { data } = await Promise.race([work, aborted]);
      const text = data.text.replace(/\n{3,}/g, '\n\n').trim();
      return { text, confidence: data.confidence, reliable: text.length > 0 && data.confidence >= MIN_CONFIDENCE };
    } catch (error) {
      // Pengenalan yang berjalan tidak bisa dihentikan tanpa mengakhiri worker.
      if (signal.aborted) void stopWorker();
      throw error;
    } finally {
      onProgress = () => {};
      signal.removeEventListener('abort', abort);
    }
  });
  queue = run.catch(() => {});
  return run;
}
