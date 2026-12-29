import type { ArchiveStore } from '../data/store';
import { confidentSuggestion, suggestClassifications } from '../domain/classification';
import { findDuplicates, minhash, needsDecision, type DuplicateCandidate } from '../domain/duplicates';
import { extractMetadata, titleFromFileName } from '../domain/metadata';
import type {
  Classification,
  DraftMetadata,
  IntakeDecision,
  IntakeItem,
  MetadataField,
  RecordSource,
  SecurityLevel,
  User,
} from '../domain/types';
import { newUuid } from '../domain/uuid';
import type { ArchiveService } from '../services/archive';
import type { CollectedFile } from './collect';
import { detectFormat } from './detect';
import { sha256Hex } from './hash';

export const MAX_FILE_BYTES = 200 * 1024 * 1024;
const CONCURRENCY = 2;
const SAVE_DELAY = 400;

export interface BatchDefaults {
  unit: string;
  classificationCode: string | null;
  security: SecurityLevel;
  source: RecordSource;
  sourceApp: string;
  locationId: string | null;
  ocrPageLimit: number;
}

export const isBusy = (item: IntakeItem) =>
  ['antre', 'membaca', 'sidik_jari', 'ekstraksi', 'ocr', 'analisis', 'mendaftar'].includes(item.stage);

export const awaitsDecision = (item: IntakeItem) =>
  item.stage === 'siap' && item.decision === null && needsDecision(item.matches);

export const isRegistrable = (item: IntakeItem) =>
  item.stage === 'siap' &&
  item.decision !== 'lewati' &&
  !awaitsDecision(item) &&
  item.meta.title.trim() !== '' &&
  item.meta.unit !== '';

/**
 * Antrean unggah. Hidup di luar React agar pemrosesan tetap berjalan saat
 * pengguna berpindah halaman, dan disimpan agar bertahan bila tab ditutup.
 */
export class IntakeManager {
  private items: IntakeItem[] = [];
  private readonly blobs = new Map<string, Blob>();
  private readonly controllers = new Map<string, AbortController>();
  private readonly saveTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly listeners = new Set<() => void>();
  private refreshTimer: ReturnType<typeof setTimeout> | undefined;
  private frame: ReturnType<typeof setTimeout> | undefined;
  private started = false;

  constructor(
    private readonly store: ArchiveStore,
    private readonly service: ArchiveService,
  ) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = () => this.items;

  getBlob = (id: string) => this.blobs.get(id);

  /** Memulihkan antrean sebelumnya. Hanya satu tab yang memulihkan agar file tidak diproses ganda. */
  async start() {
    if (this.started) return;
    this.started = true;
    const restore = async () => {
      const saved = await this.store.listIntake();
      const known = new Set(this.items.map((i) => i.id));
      const restored = saved
        .filter(({ item }) => !known.has(item.id))
        .sort((a, b) => a.item.addedAt.localeCompare(b.item.addedAt))
        .map(({ item, blob }): IntakeItem => {
          this.blobs.set(item.id, blob);
          if (item.stage === 'mendaftar') return { ...item, stage: 'siap' };
          return isBusy(item) ? { ...item, stage: 'antre', progress: 0, detail: '' } : item;
        });
      this.set([...restored, ...this.items]);
      void this.refreshMatches();
      this.pump();
    };
    if (!navigator.locks) return restore();
    void navigator.locks.request('arsika-antrean', { ifAvailable: true }, async (lock) => {
      if (!lock) return;
      await restore();
      await new Promise(() => {});
    });
  }

  private set(items: IntakeItem[]) {
    this.items = items;
    // Progres OCR datang puluhan kali per detik; render cukup beberapa kali.
    this.frame ??= setTimeout(() => {
      this.frame = undefined;
      for (const listener of this.listeners) listener();
    }, 50);
  }

  private get(id: string) {
    return this.items.find((i) => i.id === id);
  }

  private patch(id: string, patch: Partial<IntakeItem>, persist = false) {
    this.set(this.items.map((i) => (i.id === id ? { ...i, ...patch } : i)));
    if (persist) this.persist(id);
  }

  private persist(id: string) {
    clearTimeout(this.saveTimers.get(id));
    this.saveTimers.set(
      id,
      setTimeout(() => {
        this.saveTimers.delete(id);
        const item = this.get(id);
        if (item && item.stage !== 'terdaftar') void this.store.updateIntake(item);
      }, SAVE_DELAY),
    );
  }

  async add(files: CollectedFile[], defaults: BatchDefaults) {
    const addedAt = Date.now();
    const created = files.map(({ file, path }, index): IntakeItem => {
      return {
        id: newUuid(),
        name: file.name,
        path,
        size: file.size,
        mime: file.type,
        addedAt: new Date(addedAt + index).toISOString(),
        source: defaults.source,
        sourceApp: defaults.source === 'aplikasi' ? defaults.sourceApp : '',
        locationId: defaults.locationId,
        ocrPageLimit: defaults.ocrPageLimit,
        stage: 'antre',
        progress: 0,
        detail: '',
        error: null,
        warnings: [],
        format: 'lain',
        sha256: '',
        pages: null,
        text: '',
        textMethod: 'tidak_ada',
        ocrConfidence: null,
        minhash: [],
        imageHash: null,
        meta: {
          title: titleFromFileName(file.name),
          documentNumber: '',
          documentType: '',
          documentDate: null,
          creator: '',
          unit: defaults.unit,
          description: '',
          classificationCode: defaults.classificationCode,
          security: defaults.security,
          tags: [],
        },
        provenance: {
          title: 'nama_file',
          ...(defaults.unit && { unit: 'bawaan' as const }),
          ...(defaults.classificationCode && { classificationCode: 'bawaan' as const }),
        },
        suggestions: [],
        matches: [],
        decision: null,
        attachTo: null,
        recordId: null,
      };
    });
    created.forEach((item, i) => this.blobs.set(item.id, files[i].file));
    this.set([...this.items, ...created]);

    for (const [i, item] of created.entries()) {
      const invalid =
        item.size === 0
          ? 'File kosong (0 byte)'
          : item.size > MAX_FILE_BYTES
            ? 'Ukuran melebihi batas 200 MB untuk penyimpanan di browser'
            : null;
      if (invalid) {
        this.patch(item.id, { stage: 'galat', error: invalid });
        continue;
      }
      try {
        await this.store.addIntake(item, files[i].file);
      } catch (error) {
        this.patch(item.id, { stage: 'galat', error: storageMessage(error) });
      }
      this.pump();
    }
  }

  private pump() {
    while (this.controllers.size < CONCURRENCY) {
      const next = this.items.find((i) => i.stage === 'antre' && !this.controllers.has(i.id));
      if (!next) return;
      const controller = new AbortController();
      this.controllers.set(next.id, controller);
      void this.process(next, controller.signal).finally(() => {
        this.controllers.delete(next.id);
        this.pump();
      });
    }
  }

  private async process(item: IntakeItem, signal: AbortSignal) {
    const { id } = item;
    const update = (patch: Partial<IntakeItem>) => {
      if (!signal.aborted) this.patch(id, patch);
    };
    try {
      const blob = this.blobs.get(id);
      if (!blob) throw new Error('File tidak lagi tersedia. Unggah ulang.');
      update({ stage: 'membaca', progress: 0, detail: 'Membaca file', error: null, warnings: [] });
      const buffer = await readWithProgress(blob, signal, (progress) => update({ progress }));

      update({ stage: 'sidik_jari', progress: 0.5, detail: 'Menghitung SHA-256' });
      const sha256 = await sha256Hex(buffer);
      const { format, warning } = detectFormat(item.name, new Uint8Array(buffer));
      update({ sha256, format });
      await this.refreshMatches();

      const { extract } = await import('./extract');
      const result = await extract(blob, buffer, format, {
        signal,
        ocrPageLimit: item.ocrPageLimit,
        report: (stage, progress, detail) => update({ stage, progress, detail }),
      });
      signal.throwIfAborted();

      update({ stage: 'analisis', progress: 0.9, detail: 'Menyusun metadata' });
      const classifications = await this.store.listClassifications();
      const analysis = analyse(this.get(id) ?? item, result.text, result.textMethod === 'ocr', format, result.properties, classifications);
      signal.throwIfAborted();
      this.patch(
        id,
        {
          ...analysis,
          text: result.text,
          pages: result.pages,
          textMethod: result.textMethod,
          ocrConfidence: result.ocrConfidence,
          imageHash: result.imageHash,
          warnings: [...(warning ? [warning] : []), ...result.warnings],
          minhash: minhash(result.text),
          stage: 'siap',
          progress: 1,
          detail: '',
        },
        true,
      );
      await this.refreshMatches();
    } catch (error) {
      if (signal.aborted) return;
      this.patch(id, { stage: 'galat', progress: 0, detail: '', error: error instanceof Error ? error.message : String(error) }, true);
    }
  }

  /** Bandingkan antrean dengan arsip terdaftar dan dengan file lain yang lebih dulu di antrean. */
  private async refreshMatches() {
    const records = await this.store.listRecords();
    const candidates: DuplicateCandidate[] = records.map((r) => ({
      target: 'arsip',
      targetId: r.id,
      title: r.title,
      documentNumber: r.documentNumber,
      files: r.files,
    }));
    const next: IntakeItem[] = [];
    for (const item of this.items) {
      if (item.stage === 'terdaftar' || !item.sha256) {
        next.push(item);
        continue;
      }
      const matches = findDuplicates({ ...item, ...item.meta }, candidates);
      next.push({ ...item, matches });
      candidates.push({
        target: 'antrean',
        targetId: item.id,
        title: item.meta.title,
        documentNumber: item.meta.documentNumber,
        files: [item],
      });
    }
    this.set(next);
  }

  private scheduleRefresh() {
    clearTimeout(this.refreshTimer);
    this.refreshTimer = setTimeout(() => void this.refreshMatches(), 300);
  }

  updateMeta(id: string, patch: Partial<DraftMetadata>) {
    const item = this.get(id);
    if (!item) return;
    const provenance = { ...item.provenance };
    for (const field of Object.keys(patch)) provenance[field as MetadataField] = 'manual';
    this.patch(id, { meta: { ...item.meta, ...patch }, provenance }, true);
    if ('title' in patch || 'documentNumber' in patch) this.scheduleRefresh();
  }

  setLocation(id: string, locationId: string | null) {
    this.patch(id, { locationId }, true);
  }

  decide(id: string, decision: IntakeDecision | null, attachTo: string | null = null) {
    this.patch(id, { decision, attachTo, error: null }, true);
  }

  retry(id: string) {
    if (this.get(id)?.stage !== 'galat') return;
    this.patch(id, { stage: 'antre', error: null, progress: 0 });
    this.pump();
  }

  /** Terima file apa adanya ketika isinya tidak bisa dibaca. */
  acceptUnread(id: string) {
    const item = this.get(id);
    if (item?.stage !== 'galat' || !item.sha256) return;
    this.patch(
      id,
      { stage: 'siap', error: null, warnings: [`Isi tidak terbaca: ${item.error}. Metadata perlu diisi manual.`] },
      true,
    );
  }

  async remove(ids: string[]) {
    for (const id of ids) {
      this.controllers.get(id)?.abort(new DOMException('Dibatalkan', 'AbortError'));
      clearTimeout(this.saveTimers.get(id));
      this.blobs.delete(id);
    }
    const removed = new Set(ids);
    this.set(this.items.filter((i) => !removed.has(i.id)));
    await this.store.deleteIntake(ids);
    await this.refreshMatches();
  }

  clearFinished() {
    return this.remove(
      this.items.filter((i) => i.stage === 'terdaftar' || (i.stage === 'siap' && i.decision === 'lewati')).map((i) => i.id),
    );
  }

  async register(id: string, actor: User): Promise<string> {
    const item = this.get(id);
    const blob = this.blobs.get(id);
    if (!item || !blob || item.stage !== 'siap') throw new Error('File belum siap didaftarkan');
    clearTimeout(this.saveTimers.get(id));
    this.patch(id, { stage: 'mendaftar', error: null });
    try {
      const recordId = await this.service.registerIntake(actor, item, blob);
      this.blobs.delete(id);
      this.patch(id, { stage: 'terdaftar', recordId, text: '' });
      await this.refreshMatches();
      return recordId;
    } catch (error) {
      this.patch(id, { stage: 'siap', error: storageMessage(error) }, true);
      await this.refreshMatches();
      throw error;
    }
  }

  async registerAll(actor: User): Promise<{ registered: number; failed: number }> {
    let registered = 0;
    let failed = 0;
    for (const { id } of this.items.filter(isRegistrable)) {
      // Mendaftarkan satu file bisa membuat file lain menjadi duplikat, jadi diperiksa lagi.
      const current = this.get(id);
      if (!current || !isRegistrable(current)) continue;
      try {
        await this.register(id, actor);
        registered++;
      } catch {
        failed++;
      }
    }
    return { registered, failed };
  }
}

function analyse(
  item: IntakeItem,
  text: string,
  fromOcr: boolean,
  format: IntakeItem['format'],
  properties: Parameters<typeof extractMetadata>[0]['properties'],
  classifications: Classification[],
): Pick<IntakeItem, 'meta' | 'provenance' | 'suggestions'> {
  const extracted = extractMetadata({ fileName: item.name, text, fromOcr, format, properties });
  const suggestions = suggestClassifications(extracted.title, text, classifications);
  const meta = { ...item.meta };
  const provenance = { ...item.provenance };
  for (const field of ['title', 'documentNumber', 'documentType', 'documentDate', 'creator'] as const) {
    if (provenance[field] === 'manual' || !extracted.provenance[field]) continue;
    provenance[field] = extracted.provenance[field];
    Object.assign(meta, { [field]: extracted[field] });
  }
  const suggested = confidentSuggestion(suggestions);
  if (!meta.classificationCode && suggested) {
    meta.classificationCode = suggested;
    provenance.classificationCode = 'saran';
  }
  return { meta, provenance, suggestions };
}

async function readWithProgress(blob: Blob, signal: AbortSignal, report: (progress: number) => void) {
  const target = new Uint8Array(blob.size);
  const reader = blob.stream().getReader();
  let offset = 0;
  for (;;) {
    signal.throwIfAborted();
    const { done, value } = await reader.read();
    if (done) break;
    target.set(value, offset);
    offset += value.length;
    report(offset / blob.size);
  }
  return target.buffer;
}

function storageMessage(error: unknown): string {
  const names = [error, (error as { inner?: unknown })?.inner].map((e) => (e instanceof Error ? e.name : ''));
  if (names.includes('QuotaExceededError')) {
    return 'Penyimpanan browser penuh. Hapus file atau data contoh lalu coba lagi.';
  }
  return error instanceof Error ? error.message : String(error);
}
