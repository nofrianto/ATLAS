import type {
  ArchiveRecord,
  AuditEntry,
  AuditEvent,
  Classification,
  IntakeItem,
  StorageLocation,
  User,
} from '../domain/types';

export interface StoredFile {
  id: string;
  recordId: string;
  blob: Blob;
}

export interface StoredText {
  fileId: string;
  recordId: string;
  text: string;
}

/**
 * Satu perubahan yang disimpan seluruhnya atau tidak sama sekali, bersama entri
 * auditnya. `version` pada rekod adalah versi yang dibaca pemanggil; penyimpanan
 * menolak bila rekod sudah berubah sejak itu.
 */
export interface ChangeSet {
  actor: User;
  records?: ArchiveRecord[];
  createRecords?: ArchiveRecord[];
  files?: StoredFile[];
  texts?: StoredText[];
  deleteFileIds?: string[];
  locations?: StorageLocation[];
  deleteLocationIds?: string[];
  classifications?: Classification[];
  users?: User[];
  deleteUserIds?: string[];
  /** Antrean unggah yang selesai; gagal bila sudah diproses di tab lain. */
  consumeIntakeId?: string;
  audit: AuditEvent[];
}

export type Topic = 'arsip' | 'referensi' | 'audit';

export class ConflictError extends Error {}

/**
 * Batas antara aplikasi dan penyimpanan. Implementasi v1 memakai IndexedDB
 * (dexieStore.ts); backend nyata cukup mengimplementasikan antarmuka ini.
 */
export interface ArchiveStore {
  listRecords(): Promise<ArchiveRecord[]>;
  getRecord(id: string): Promise<ArchiveRecord | undefined>;
  listLocations(): Promise<StorageLocation[]>;
  listClassifications(): Promise<Classification[]>;
  listUsers(): Promise<User[]>;
  listAudit(): Promise<AuditEntry[]>;
  getFile(fileId: string): Promise<Blob | undefined>;
  getText(fileId: string): Promise<string>;
  listTexts(): Promise<StoredText[]>;

  commit(change: ChangeSet): Promise<void>;
  /** Nomor urut berikutnya; tidak pernah mengembalikan nomor yang sama dua kali. */
  nextSequence(name: string): Promise<number>;

  listIntake(): Promise<{ item: IntakeItem; blob: Blob }[]>;
  addIntake(item: IntakeItem, blob: Blob): Promise<void>;
  updateIntake(item: IntakeItem): Promise<void>;
  deleteIntake(ids: string[]): Promise<void>;

  hasSampleData(): Promise<boolean>;
  loadSampleData(data: SampleData): Promise<void>;
  clearSampleData(actor: User): Promise<void>;
  /** Menyiapkan data referensi; true bila ini pembukaan pertama. */
  initialize(classifications: Classification[], users: User[]): Promise<boolean>;

  subscribe(listener: (topic: Topic) => void): () => void;
}

export interface SampleData {
  records: ArchiveRecord[];
  files: StoredFile[];
  texts: StoredText[];
  locations: StorageLocation[];
  audit: AuditEntry[];
}
