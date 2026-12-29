import Dexie, { type Table } from 'dexie';
import { GENESIS, hashEntry } from '../domain/audit';
import type {
  ArchiveRecord,
  AuditEntry,
  AuditEvent,
  Classification,
  IntakeItem,
  StorageLocation,
  User,
} from '../domain/types';
import {
  ConflictError,
  type ArchiveStore,
  type ChangeSet,
  type SampleData,
  type StoredFile,
  type StoredText,
  type Topic,
} from './store';

class ArsikaDb extends Dexie {
  records!: Table<ArchiveRecord, string>;
  files!: Table<StoredFile, string>;
  texts!: Table<StoredText, string>;
  locations!: Table<StorageLocation, string>;
  classifications!: Table<Classification, string>;
  users!: Table<User, string>;
  audit!: Table<AuditEntry, number>;
  intake!: Table<IntakeItem, string>;
  intakeFiles!: Table<{ id: string; blob: Blob }, string>;
  counters!: Table<{ name: string; value: number }, string>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      records: 'id',
      files: 'id, recordId',
      texts: 'fileId, recordId',
      locations: 'id',
      classifications: 'code',
      users: 'id',
      audit: '++seq, targetId',
      intake: 'id',
      intakeFiles: 'id',
      counters: 'name',
    });
  }
}

export class DexieStore implements ArchiveStore {
  private readonly db: ArsikaDb;
  private readonly listeners = new Set<(topic: Topic) => void>();
  private readonly channel: BroadcastChannel | null;

  constructor(name = 'arsika') {
    this.db = new ArsikaDb(name);
    this.channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(name);
    if (this.channel) {
      this.channel.onmessage = (event: MessageEvent<Topic>) => this.emit(event.data, false);
    }
  }

  private emit(topic: Topic, broadcast = true) {
    for (const listener of this.listeners) listener(topic);
    if (broadcast) this.channel?.postMessage(topic);
  }

  subscribe(listener: (topic: Topic) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  listRecords = () => this.db.records.toArray();
  getRecord = (id: string) => this.db.records.get(id);
  listLocations = () => this.db.locations.toArray();
  listClassifications = () => this.db.classifications.toArray();
  listUsers = () => this.db.users.toArray();
  listAudit = () => this.db.audit.orderBy('seq').toArray();
  listTexts = () => this.db.texts.toArray();

  async getFile(fileId: string) {
    return (await this.db.files.get(fileId))?.blob;
  }

  async getText(fileId: string) {
    return (await this.db.texts.get(fileId))?.text ?? '';
  }

  async commit(change: ChangeSet) {
    const { db } = this;
    await db.transaction('rw', db.tables, async () => {
      if (change.consumeIntakeId) {
        if (!(await db.intake.get(change.consumeIntakeId))) {
          throw new ConflictError('File ini sudah diproses di tab lain');
        }
        await db.intake.delete(change.consumeIntakeId);
        await db.intakeFiles.delete(change.consumeIntakeId);
      }
      for (const record of change.records ?? []) {
        const current = await db.records.get(record.id);
        if (current?.version !== record.version) {
          throw new ConflictError(`${record.id} sudah diubah di tempat lain. Muat ulang lalu coba lagi.`);
        }
        await db.records.put({ ...record, version: record.version + 1, updatedAt: new Date().toISOString() });
      }
      if (change.createRecords) await db.records.bulkAdd(change.createRecords);
      if (change.files) await db.files.bulkAdd(change.files);
      if (change.texts) await db.texts.bulkPut(change.texts);
      if (change.deleteFileIds) {
        await db.files.bulkDelete(change.deleteFileIds);
        await db.texts.bulkDelete(change.deleteFileIds);
      }
      if (change.locations) await db.locations.bulkPut(change.locations);
      if (change.deleteLocationIds) await db.locations.bulkDelete(change.deleteLocationIds);
      if (change.classifications) await db.classifications.bulkPut(change.classifications);
      if (change.users) await db.users.bulkPut(change.users);
      if (change.deleteUserIds) await db.users.bulkDelete(change.deleteUserIds);
      await this.appendAudit(change.actor, change.audit);
    });

    if (change.records || change.createRecords) this.emit('arsip');
    if (change.locations || change.deleteLocationIds || change.classifications || change.users || change.deleteUserIds) {
      this.emit('referensi');
    }
    this.emit('audit');
  }

  /** Harus dipanggil di dalam transaksi agar rantai hash tidak bercabang. */
  private async appendAudit(actor: User, events: AuditEvent[]) {
    const last = await this.db.audit.orderBy('seq').reverse().filter((e) => !e.sample).first();
    let prevHash = last?.hash ?? GENESIS;
    for (const event of events) {
      const entry = {
        ...event,
        at: new Date().toISOString(),
        userId: actor.id,
        userName: actor.name,
        role: actor.role,
        sample: false,
        prevHash,
      };
      const hash = hashEntry(entry);
      await this.db.audit.add({ ...entry, hash });
      prevHash = hash;
    }
  }

  nextSequence(name: string) {
    return this.db.transaction('rw', this.db.counters, async () => {
      const value = ((await this.db.counters.get(name))?.value ?? 0) + 1;
      await this.db.counters.put({ name, value });
      return value;
    });
  }

  async listIntake() {
    const [items, files] = await Promise.all([this.db.intake.toArray(), this.db.intakeFiles.toArray()]);
    const blobs = new Map(files.map((f) => [f.id, f.blob]));
    return items.flatMap((item) => {
      const blob = blobs.get(item.id);
      return blob ? [{ item, blob }] : [];
    });
  }

  async addIntake(item: IntakeItem, blob: Blob) {
    await this.db.transaction('rw', this.db.intake, this.db.intakeFiles, async () => {
      await this.db.intake.add(item);
      await this.db.intakeFiles.add({ id: item.id, blob });
    });
  }

  /** `update`, bukan `put`: antrean yang sudah dihapus tidak boleh muncul lagi. */
  async updateIntake(item: IntakeItem) {
    await this.db.intake.update(item.id, { ...item });
  }

  async deleteIntake(ids: string[]) {
    await this.db.intake.bulkDelete(ids);
    await this.db.intakeFiles.bulkDelete(ids);
  }

  async hasSampleData() {
    return (await this.db.records.filter((r) => r.sample).count()) > 0;
  }

  async loadSampleData(data: SampleData) {
    const { db } = this;
    await db.transaction('rw', db.records, db.files, db.texts, db.locations, db.audit, async () => {
      await db.records.bulkAdd(data.records);
      await db.files.bulkAdd(data.files);
      await db.texts.bulkAdd(data.texts);
      await db.locations.bulkPut(data.locations);
      await db.audit.bulkAdd(data.audit);
    });
    this.emit('arsip');
    this.emit('referensi');
    this.emit('audit');
  }

  async clearSampleData(actor: User) {
    const { db } = this;
    await db.transaction('rw', db.tables, async () => {
      const samples = await db.records.filter((r) => r.sample).toArray();
      const ids = new Set(samples.map((r) => r.id));
      const fileIds = (await db.files.where('recordId').anyOf([...ids]).primaryKeys()) as string[];
      await db.records.bulkDelete([...ids]);
      await db.files.bulkDelete(fileIds);
      await db.texts.bulkDelete(fileIds);

      const remaining = await db.records.toArray();
      const queuedLocations = (await db.intake.toArray()).map((i) => i.locationId);
      const inUse = new Set([...remaining.map((r) => r.physical?.locationId), ...queuedLocations]);
      for (const location of await db.locations.filter((l) => l.sample).toArray()) {
        // Lokasi contoh yang sudah dipakai arsip pengguna dipertahankan.
        if (inUse.has(location.id)) await db.locations.put({ ...location, sample: false });
        else await db.locations.delete(location.id);
      }
      for (const record of remaining) {
        if (record.relatedIds.some((id) => ids.has(id))) {
          await db.records.put({ ...record, relatedIds: record.relatedIds.filter((id) => !ids.has(id)) });
        }
      }
      await db.audit.filter((e) => e.sample).delete();
      await this.appendAudit(actor, [
        {
          action: 'Menghapus data contoh',
          targetType: 'sistem',
          targetId: 'data-contoh',
          summary: `${samples.length} arsip contoh dihapus`,
        },
      ]);
    });
    this.emit('arsip');
    this.emit('referensi');
    this.emit('audit');
  }

  async initialize(classifications: Classification[], users: User[]) {
    const { db } = this;
    return db.transaction('rw', db.classifications, db.users, async () => {
      if ((await db.users.count()) > 0) return false;
      await db.classifications.bulkPut(classifications);
      await db.users.bulkPut(users);
      return true;
    });
  }
}
