import { can, canView, requirePermission, AccessError } from '../domain/access';
import { formatArchiveId } from '../domain/archiveId';
import { FIELD_LABEL, SECURITY_LABEL } from '../domain/labels';
import { formatDate, todayIso } from '../domain/format';
import { locationPath, mediumOf } from '../domain/record';
import { computeRetention, disposalBlockers } from '../domain/retention';
import { sha256Hex } from '../intake/hash';
import {
  reopenAfterEdit,
  transitionVerification,
  WorkflowError,
  type VerificationAction,
} from '../domain/workflow';
import type {
  ArchiveRecord,
  AuditEvent,
  Classification,
  DraftMetadata,
  FieldChange,
  IntakeItem,
  PhysicalHolding,
  RecordFile,
  RetentionAction,
  StorageLocation,
  User,
} from '../domain/types';
import type { ArchiveStore } from '../data/store';

const now = () => new Date().toISOString();

const recordEvent = (record: ArchiveRecord, action: string, summary: string, changes?: FieldChange[]): AuditEvent => ({
  action,
  targetType: 'arsip',
  targetId: record.id,
  summary,
  changes,
});

const EDITABLE = [
  'title',
  'documentNumber',
  'documentType',
  'documentDate',
  'creator',
  'unit',
  'description',
  'classificationCode',
  'security',
  'tags',
] as const satisfies readonly (keyof DraftMetadata)[];

function displayValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '–';
  if (Array.isArray(value)) return value.length ? value.join(', ') : '–';
  if (field === 'security') return SECURITY_LABEL[value as keyof typeof SECURITY_LABEL];
  if (field === 'documentDate') return formatDate(String(value));
  return String(value);
}

export function diffMetadata(before: DraftMetadata, after: DraftMetadata): FieldChange[] {
  return EDITABLE.flatMap((field) => {
    const from = displayValue(field, before[field]);
    const to = displayValue(field, after[field]);
    return from === to ? [] : [{ field: FIELD_LABEL[field], from, to }];
  });
}

const pickMetadata = (source: DraftMetadata): DraftMetadata =>
  Object.fromEntries(EDITABLE.map((f) => [f, source[f]])) as unknown as DraftMetadata;

/** Aturan bisnis arsip. Setiap perubahan disimpan bersama entri auditnya. */
export class ArchiveService {
  constructor(private readonly store: ArchiveStore) {}

  private async load(actor: User, id: string): Promise<ArchiveRecord> {
    const record = await this.store.getRecord(id);
    if (!record) throw new WorkflowError(`Arsip ${id} tidak ditemukan`);
    if (!canView(actor, record)) throw new AccessError('Anda tidak memiliki akses ke arsip ini');
    return record;
  }

  private async loadEditable(actor: User, id: string) {
    const record = await this.load(actor, id);
    if (record.lifecycle === 'musnah') throw new WorkflowError('Arsip sudah dimusnahkan dan tidak bisa diubah');
    return record;
  }

  private async classificationOf(record: ArchiveRecord) {
    const all = await this.store.listClassifications();
    return all.find((c) => c.code === record.classificationCode);
  }

  private async newId() {
    const year = Number(todayIso().slice(0, 4));
    return formatArchiveId(year, await this.store.nextSequence(`arsip-${year}`));
  }

  private save(actor: User, record: ArchiveRecord, event: AuditEvent) {
    return this.store.commit({ actor, records: [record], audit: [event] });
  }

  // Pendaftaran

  private blankRecord(actor: User, id: string, meta: DraftMetadata): ArchiveRecord {
    const at = now();
    return {
      ...pickMetadata(meta),
      id,
      version: 1,
      source: 'unggah',
      sourceApp: '',
      vital: false,
      safeguarded: false,
      historical: false,
      legalHold: null,
      verification: 'menunggu',
      verificationNote: '',
      verifiedBy: null,
      verifiedAt: null,
      validatedBy: null,
      validatedAt: null,
      lifecycle: 'aktif',
      disposal: null,
      files: [],
      physical: null,
      relatedIds: [],
      createdAt: at,
      createdBy: actor.id,
      updatedAt: at,
      sample: false,
    };
  }

  private fileFromIntake(actor: User, item: IntakeItem): RecordFile {
    return {
      id: item.id,
      name: item.name,
      path: item.path,
      size: item.size,
      mime: item.mime,
      format: item.format,
      sha256: item.sha256,
      pages: item.pages,
      textMethod: item.textMethod,
      ocrConfidence: item.ocrConfidence,
      minhash: item.minhash,
      imageHash: item.imageHash,
      addedAt: now(),
      addedBy: actor.id,
      fixity: null,
    };
  }

  async registerIntake(actor: User, item: IntakeItem, blob: Blob): Promise<string> {
    requirePermission(actor, 'arsip.daftar');
    if (!item.meta.title.trim()) throw new WorkflowError('Judul wajib diisi');
    if (!item.meta.unit) throw new WorkflowError('Unit kerja wajib dipilih');
    const file = this.fileFromIntake(actor, item);

    // Arsip lain bisa terdaftar setelah file ini diperiksa, jadi hash dicek ulang.
    const records = await this.store.listRecords();
    const identical = records.filter((r) => r.files.some((f) => f.sha256 === item.sha256));

    if (item.decision === 'lampirkan') {
      if (!item.attachTo) throw new WorkflowError('Pilih arsip tujuan lampiran');
      const target = await this.loadEditable(actor, item.attachTo);
      if (target.files.some((f) => f.sha256 === item.sha256)) {
        throw new WorkflowError('Arsip tujuan sudah memuat file yang sama');
      }
      if (target.disposal) throw new WorkflowError('Arsip tujuan sedang dalam proses pemusnahan');
      await this.store.commit({
        actor,
        records: [reopenAfterEdit({ ...target, files: [...target.files, file] })],
        files: [{ id: file.id, recordId: target.id, blob }],
        texts: [{ fileId: file.id, recordId: target.id, text: item.text }],
        consumeIntakeId: item.id,
        audit: [recordEvent(target, 'Menambah file', `${file.name} dilampirkan ke arsip yang sudah ada`)],
      });
      return target.id;
    }

    if (identical.length > 0 && item.decision !== 'baru') {
      throw new WorkflowError('File yang sama sudah terdaftar. Putuskan dahulu cara menanganinya.');
    }

    const id = await this.newId();
    const related = item.matches.filter((m) => m.target === 'arsip').map((m) => m.targetId);
    const record: ArchiveRecord = {
      ...this.blankRecord(actor, id, item.meta),
      source: item.source,
      sourceApp: item.sourceApp,
      files: [file],
      physical: item.locationId ? { locationId: item.locationId, quantity: '1 berkas', condition: 'baik', loan: null } : null,
      relatedIds: [...new Set([...related, ...identical.map((r) => r.id)])],
    };
    await this.store.commit({
      actor,
      createRecords: [record],
      files: [{ id: file.id, recordId: id, blob }],
      texts: [{ fileId: file.id, recordId: id, text: item.text }],
      consumeIntakeId: item.id,
      audit: [
        recordEvent(
          record,
          'Mendaftarkan arsip',
          identical.length > 0
            ? `${file.name} didaftarkan sebagai salinan dari ${identical.map((r) => r.id).join(', ')}`
            : `${file.name} didaftarkan dari unggahan`,
        ),
      ],
    });
    return id;
  }

  async registerPhysical(actor: User, meta: DraftMetadata, physical: PhysicalHolding): Promise<string> {
    requirePermission(actor, 'arsip.daftar');
    if (!meta.title.trim()) throw new WorkflowError('Judul wajib diisi');
    const id = await this.newId();
    const record: ArchiveRecord = { ...this.blankRecord(actor, id, meta), source: 'fisik', physical };
    await this.store.commit({
      actor,
      createRecords: [record],
      audit: [recordEvent(record, 'Mendaftarkan arsip', 'Arsip fisik didaftarkan')],
    });
    return id;
  }

  // Metadata dan verifikasi

  async updateMetadata(actor: User, id: string, version: number, meta: DraftMetadata) {
    requirePermission(actor, 'arsip.ubah');
    const record = await this.loadEditable(actor, id);
    if (!meta.title.trim()) throw new WorkflowError('Judul wajib diisi');
    if (record.disposal) throw new WorkflowError('Arsip sedang dalam proses pemusnahan');
    const changes = diffMetadata(record, meta);
    if (changes.length === 0) return;
    const next = reopenAfterEdit({ ...record, ...pickMetadata(meta), version });
    await this.save(actor, next, recordEvent(record, 'Mengubah metadata', changes.map((c) => c.field).join(', '), changes));
  }

  async verify(actor: User, id: string, action: VerificationAction, note = '') {
    if (action === 'ajukan_ulang') requirePermission(actor, 'arsip.ubah');
    else if (action === 'kembalikan' && !can(actor, 'verifikasi')) requirePermission(actor, 'validasi');
    else if (action !== 'kembalikan') requirePermission(actor, action);
    const record = await this.loadEditable(actor, id);
    const next = transitionVerification(record, action, actor, note, now());
    const label = {
      verifikasi: 'Memverifikasi arsip',
      validasi: 'Memvalidasi arsip',
      kembalikan: 'Mengembalikan untuk perbaikan',
      ajukan_ulang: 'Mengajukan ulang verifikasi',
    }[action];
    await this.save(actor, next, recordEvent(record, label, note.trim() || record.title));
  }

  // Fisik

  async setLocation(actor: User, id: string, locationId: string | null, locations: StorageLocation[]) {
    requirePermission(actor, 'lokasi.kelola');
    const record = await this.loadEditable(actor, id);
    const label = (value: string | null | undefined) => {
      const location = locations.find((l) => l.id === value);
      return location ? `${location.code} (${locationPath(location)})` : 'Belum ditempatkan';
    };
    if (record.physical?.loan) throw new WorkflowError('Arsip sedang dipinjam. Catat pengembaliannya dahulu.');
    const physical: PhysicalHolding = record.physical
      ? { ...record.physical, locationId }
      : { locationId, quantity: '1 berkas', condition: 'baik', loan: null };
    await this.save(
      actor,
      { ...record, physical },
      recordEvent(record, 'Memindahkan lokasi fisik', label(locationId), [
        { field: 'Lokasi', from: record.physical ? label(record.physical.locationId) : 'Tidak ada fisik', to: label(locationId) },
      ]),
    );
  }

  async lend(actor: User, id: string, borrower: string, due: string) {
    requirePermission(actor, 'lokasi.kelola');
    const record = await this.loadEditable(actor, id);
    if (!record.physical) throw new WorkflowError('Arsip ini tidak memiliki fisik');
    if (record.physical.loan) throw new WorkflowError('Arsip sudah dipinjam');
    if (record.disposal) throw new WorkflowError('Arsip sedang dalam proses pemusnahan');
    if (!borrower.trim()) throw new WorkflowError('Nama peminjam wajib diisi');
    const since = todayIso();
    if (!due || due < since) throw new WorkflowError('Batas kembali tidak boleh sebelum hari ini');
    await this.save(
      actor,
      { ...record, physical: { ...record.physical, loan: { borrower: borrower.trim(), since, due } } },
      recordEvent(record, 'Meminjamkan arsip fisik', `${borrower.trim()}, kembali paling lambat ${formatDate(due)}`),
    );
  }

  async returnLoan(actor: User, id: string) {
    requirePermission(actor, 'lokasi.kelola');
    const record = await this.loadEditable(actor, id);
    if (!record.physical?.loan) throw new WorkflowError('Arsip tidak sedang dipinjam');
    await this.save(
      actor,
      { ...record, physical: { ...record.physical, loan: null } },
      recordEvent(record, 'Menerima pengembalian arsip', `Dari ${record.physical.loan.borrower}`),
    );
  }

  async saveLocation(actor: User, location: StorageLocation) {
    requirePermission(actor, 'lokasi.kelola');
    const all = await this.store.listLocations();
    if (!location.code.trim() || !location.building.trim()) throw new WorkflowError('Kode dan gedung wajib diisi');
    if (location.capacity < 1) throw new WorkflowError('Kapasitas minimal 1 berkas');
    if (all.some((l) => l.id !== location.id && l.code.toLowerCase() === location.code.toLowerCase())) {
      throw new WorkflowError(`Kode ${location.code} sudah dipakai`);
    }
    const isNew = !all.some((l) => l.id === location.id);
    await this.store.commit({
      actor,
      locations: [location],
      audit: [{
        action: isNew ? 'Menambah lokasi' : 'Mengubah lokasi',
        targetType: 'lokasi',
        targetId: location.code,
        summary: locationPath(location),
      }],
    });
  }

  async deleteLocation(actor: User, location: StorageLocation) {
    requirePermission(actor, 'lokasi.kelola');
    const records = await this.store.listRecords();
    const used = records.filter((r) => r.physical?.locationId === location.id && r.lifecycle !== 'musnah').length;
    if (used > 0) throw new WorkflowError(`Lokasi masih berisi ${used} arsip. Pindahkan dahulu.`);
    await this.store.commit({
      actor,
      deleteLocationIds: [location.id],
      audit: [{ action: 'Menghapus lokasi', targetType: 'lokasi', targetId: location.code, summary: locationPath(location) }],
    });
  }

  // Retensi, penyusutan, pelestarian

  async moveToInactive(actor: User, id: string) {
    requirePermission(actor, 'retensi.usul');
    const record = await this.loadEditable(actor, id);
    const classification = await this.classificationOf(record);
    if (record.lifecycle !== 'aktif') throw new WorkflowError('Arsip tidak berstatus aktif');
    if (computeRetention(record, classification, todayIso()).due !== 'pindah_inaktif') {
      throw new WorkflowError('Masa aktif belum berakhir');
    }
    await this.save(actor, { ...record, lifecycle: 'inaktif' }, recordEvent(record, 'Memindahkan ke inaktif', 'Masa aktif berakhir'));
  }

  async makePermanent(actor: User, id: string, reason: string) {
    requirePermission(actor, 'retensi.setujui');
    const record = await this.loadEditable(actor, id);
    if (record.lifecycle === 'permanen') throw new WorkflowError('Arsip sudah permanen');
    if (record.verification !== 'tervalidasi') throw new WorkflowError('Arsip harus tervalidasi sebelum ditetapkan permanen');
    if (record.disposal) throw new WorkflowError('Batalkan dahulu usulan pemusnahannya');
    await this.save(
      actor,
      { ...record, lifecycle: 'permanen' },
      recordEvent(record, 'Menetapkan arsip permanen', reason.trim() || 'Sesuai jadwal retensi'),
    );
  }

  async proposeDisposal(actor: User, id: string, reason: string) {
    requirePermission(actor, 'retensi.usul');
    const record = await this.loadEditable(actor, id);
    if (record.disposal) throw new WorkflowError('Arsip sudah diusulkan musnah');
    const blockers = disposalBlockers(record, await this.classificationOf(record), todayIso());
    if (blockers.length > 0) throw new WorkflowError(blockers.join('; '));
    await this.save(
      actor,
      {
        ...record,
        disposal: {
          state: 'diusulkan',
          reason: reason.trim() || 'Masa retensi berakhir',
          proposedBy: actor.id,
          proposedAt: now(),
          approvedBy: null,
          approvedAt: null,
          executedBy: null,
          executedAt: null,
          reportNumber: null,
        },
      },
      recordEvent(record, 'Mengusulkan pemusnahan', reason.trim() || 'Masa retensi berakhir'),
    );
  }

  async approveDisposal(actor: User, id: string) {
    requirePermission(actor, 'retensi.setujui');
    const record = await this.loadEditable(actor, id);
    if (record.disposal?.state !== 'diusulkan') throw new WorkflowError('Tidak ada usulan yang menunggu persetujuan');
    if (record.disposal.proposedBy === actor.id) {
      throw new WorkflowError('Persetujuan harus diberikan orang yang berbeda dari pengusul');
    }
    await this.save(
      actor,
      { ...record, disposal: { ...record.disposal, state: 'disetujui', approvedBy: actor.id, approvedAt: now() } },
      recordEvent(record, 'Menyetujui pemusnahan', record.disposal.reason),
    );
  }

  async cancelDisposal(actor: User, id: string, reason: string) {
    if (!can(actor, 'retensi.setujui')) requirePermission(actor, 'retensi.usul');
    const record = await this.loadEditable(actor, id);
    if (!record.disposal) throw new WorkflowError('Tidak ada usulan pemusnahan');
    await this.save(
      actor,
      { ...record, disposal: null },
      recordEvent(record, 'Membatalkan usulan pemusnahan', reason.trim() || 'Tanpa keterangan'),
    );
  }

  /** File dan teks dihapus; metadata, hash, dan riwayat dipertahankan sebagai bukti. */
  async executeDisposal(actor: User, id: string): Promise<string> {
    requirePermission(actor, 'retensi.setujui');
    const record = await this.loadEditable(actor, id);
    if (record.disposal?.state !== 'disetujui') throw new WorkflowError('Pemusnahan belum disetujui');
    const blockers = disposalBlockers(record, await this.classificationOf(record), todayIso());
    if (blockers.length > 0) throw new WorkflowError(blockers.join('; '));
    const year = todayIso().slice(0, 4);
    const sequence = await this.store.nextSequence(`berita-acara-${year}`);
    const reportNumber = `BAP-${year}-${String(sequence).padStart(4, '0')}`;
    await this.store.commit({
      actor,
      records: [{
        ...record,
        lifecycle: 'musnah',
        physical: record.physical ? { ...record.physical, locationId: null } : null,
        disposal: { ...record.disposal, state: 'dilaksanakan', executedBy: actor.id, executedAt: now(), reportNumber },
      }],
      deleteFileIds: record.files.map((f) => f.id),
      audit: [recordEvent(record, 'Memusnahkan arsip', `Berita acara ${reportNumber}, ${record.files.length} file dihapus`)],
    });
    return reportNumber;
  }

  async setHold(actor: User, id: string, reason: string | null) {
    requirePermission(actor, 'perlindungan.kelola');
    const record = await this.loadEditable(actor, id);
    if (reason !== null && !reason.trim()) throw new WorkflowError('Alasan penahanan wajib diisi');
    await this.save(
      actor,
      { ...record, legalHold: reason === null ? null : { reason: reason.trim(), by: actor.id, at: now() } },
      recordEvent(record, reason === null ? 'Melepas penahanan pemusnahan' : 'Menahan pemusnahan', reason?.trim() ?? record.legalHold?.reason ?? ''),
    );
  }

  async setProtection(actor: User, id: string, flags: Pick<ArchiveRecord, 'vital' | 'safeguarded' | 'historical'>) {
    requirePermission(actor, 'perlindungan.kelola');
    const record = await this.loadEditable(actor, id);
    const names = { vital: 'Arsip vital', safeguarded: 'Arsip terjaga', historical: 'Bernilai sejarah' };
    const yesNo = (value: boolean) => (value ? 'Ya' : 'Tidak');
    const changes = (Object.keys(names) as (keyof typeof names)[])
      .filter((key) => record[key] !== flags[key])
      .map((key) => ({ field: names[key], from: yesNo(record[key]), to: yesNo(flags[key]) }));
    if (changes.length === 0) return;
    await this.save(
      actor,
      { ...record, ...flags },
      recordEvent(record, 'Mengubah status perlindungan', changes.map((c) => `${c.field}: ${c.to}`).join(', '), changes),
    );
  }

  /** Hitung ulang SHA-256 file tersimpan dan bandingkan dengan nilai saat didaftarkan. */
  async checkFixity(actor: User, id: string): Promise<boolean> {
    const record = await this.loadEditable(actor, id);
    if (record.files.length === 0) throw new WorkflowError('Arsip ini tidak memiliki file digital');
    const files = await Promise.all(
      record.files.map(async (file) => {
        const blob = await this.store.getFile(file.id);
        const ok = blob !== undefined && (await sha256Hex(await blob.arrayBuffer())) === file.sha256;
        return { ...file, fixity: { checkedAt: now(), ok } };
      }),
    );
    const ok = files.every((f) => f.fixity.ok);
    await this.save(
      actor,
      { ...record, files },
      recordEvent(record, 'Memeriksa keutuhan file', ok ? `${files.length} file utuh` : 'Ada file yang rusak atau hilang'),
    );
    return ok;
  }

  async saveRetention(actor: User, code: string, activeYears: number, inactiveYears: number, action: RetentionAction) {
    requirePermission(actor, 'retensi.jadwal');
    const current = (await this.store.listClassifications()).find((c) => c.code === code);
    if (!current) throw new WorkflowError('Klasifikasi tidak ditemukan');
    if (![activeYears, inactiveYears].every((n) => Number.isInteger(n) && n >= 0 && n <= 100)) {
      throw new WorkflowError('Masa retensi harus bilangan bulat 0 sampai 100 tahun');
    }
    const next: Classification = { ...current, activeYears, inactiveYears, action };
    const describe = (c: Classification) => `${c.activeYears} th aktif, ${c.inactiveYears} th inaktif, ${c.action}`;
    await this.store.commit({
      actor,
      classifications: [next],
      audit: [{
        action: 'Mengubah jadwal retensi',
        targetType: 'klasifikasi',
        targetId: code,
        summary: current.name,
        changes: [{ field: 'Retensi', from: describe(current), to: describe(next) }],
      }],
    });
  }

  // Akses

  async download(actor: User, id: string, fileId: string): Promise<{ name: string; blob: Blob }> {
    requirePermission(actor, 'arsip.unduh');
    const record = await this.load(actor, id);
    const file = record.files.find((f) => f.id === fileId);
    const blob = file && (await this.store.getFile(fileId));
    if (!file || !blob) throw new WorkflowError('File tidak tersedia');
    await this.log(actor, recordEvent(record, 'Mengunduh file', file.name));
    return { name: file.name, blob };
  }

  log(actor: User, event: AuditEvent) {
    return this.store.commit({ actor, audit: [event] });
  }

  async saveUser(actor: User, user: User) {
    requirePermission(actor, 'akses.kelola');
    if (!user.name.trim()) throw new WorkflowError('Nama wajib diisi');
    const users = await this.store.listUsers();
    const previous = users.find((u) => u.id === user.id);
    if (previous?.role === 'admin' && user.role !== 'admin' && users.filter((u) => u.role === 'admin').length === 1) {
      throw new WorkflowError('Harus ada minimal satu administrator');
    }
    await this.store.commit({
      actor,
      users: [user],
      audit: [{
        action: previous ? 'Mengubah pengguna' : 'Menambah pengguna',
        targetType: 'pengguna',
        targetId: user.id,
        summary: user.name,
        changes: [{ field: 'Peran', from: previous?.role ?? '–', to: user.role }],
      }],
    });
  }

  async deleteUser(actor: User, user: User) {
    requirePermission(actor, 'akses.kelola');
    if (user.id === actor.id) throw new WorkflowError('Tidak bisa menghapus akun yang sedang dipakai');
    await this.store.commit({
      actor,
      deleteUserIds: [user.id],
      audit: [{ action: 'Menghapus pengguna', targetType: 'pengguna', targetId: user.id, summary: user.name }],
    });
  }

  async clearSampleData(actor: User) {
    requirePermission(actor, 'sistem.kelola');
    await this.store.clearSampleData(actor);
  }
}

export const exportRow = (
  record: ArchiveRecord,
  locations: Map<string, StorageLocation>,
  labels: { verification: string; lifecycle: string; medium: Record<ReturnType<typeof mediumOf>, string> },
) => [
  record.id,
  record.title,
  record.documentNumber,
  record.documentType,
  record.documentDate ?? '',
  record.unit,
  record.classificationCode ?? '',
  SECURITY_LABEL[record.security],
  labels.medium[mediumOf(record)],
  labels.verification,
  labels.lifecycle,
  record.physical?.locationId ? (locations.get(record.physical.locationId)?.code ?? '') : '',
  record.sample ? 'Data contoh' : '',
];
