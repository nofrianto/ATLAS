export type SecurityLevel = 'biasa' | 'terbatas' | 'rahasia' | 'sangat_rahasia';
export type VerificationStatus = 'menunggu' | 'perbaikan' | 'terverifikasi' | 'tervalidasi';
export type LifecycleStage = 'aktif' | 'inaktif' | 'permanen' | 'musnah';
export type RecordSource = 'unggah' | 'pindai' | 'aplikasi' | 'fisik';
export type RetentionAction = 'musnah' | 'permanen' | 'dinilai';
export type Medium = 'digital' | 'fisik' | 'hibrida';

export type FileFormat =
  | 'pdf'
  | 'docx'
  | 'xlsx'
  | 'pptx'
  | 'jpg'
  | 'png'
  | 'tiff'
  | 'gambar'
  | 'teks'
  | 'ole'
  | 'lain';

export type TextMethod = 'teks' | 'ocr' | 'campuran' | 'tidak_ada';

export interface RecordFile {
  id: string;
  name: string;
  path: string;
  size: number;
  mime: string;
  format: FileFormat;
  sha256: string;
  pages: number | null;
  textMethod: TextMethod;
  ocrConfidence: number | null;
  minhash: number[];
  imageHash: string | null;
  addedAt: string;
  addedBy: string;
  fixity: { checkedAt: string; ok: boolean } | null;
}

export interface PhysicalHolding {
  locationId: string | null;
  quantity: string;
  condition: 'baik' | 'rapuh' | 'rusak';
  loan: { borrower: string; since: string; due: string } | null;
}

export interface DisposalCase {
  state: 'diusulkan' | 'disetujui' | 'dilaksanakan';
  reason: string;
  proposedBy: string;
  proposedAt: string;
  approvedBy: string | null;
  approvedAt: string | null;
  executedBy: string | null;
  executedAt: string | null;
  reportNumber: string | null;
}

export interface ArchiveRecord {
  id: string;
  /** Naik setiap perubahan; penyimpanan menolak perubahan dari versi lama. */
  version: number;
  title: string;
  documentNumber: string;
  documentType: string;
  documentDate: string | null;
  creator: string;
  unit: string;
  description: string;
  classificationCode: string | null;
  security: SecurityLevel;
  tags: string[];
  source: RecordSource;
  sourceApp: string;
  vital: boolean;
  safeguarded: boolean;
  historical: boolean;
  legalHold: { reason: string; by: string; at: string } | null;
  verification: VerificationStatus;
  verificationNote: string;
  verifiedBy: string | null;
  verifiedAt: string | null;
  validatedBy: string | null;
  validatedAt: string | null;
  lifecycle: LifecycleStage;
  disposal: DisposalCase | null;
  files: RecordFile[];
  physical: PhysicalHolding | null;
  relatedIds: string[];
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  sample: boolean;
}

export interface StorageLocation {
  id: string;
  code: string;
  building: string;
  room: string;
  rack: string;
  box: string;
  capacity: number;
  note: string;
  sample: boolean;
}

export interface Classification {
  code: string;
  name: string;
  activeYears: number;
  inactiveYears: number;
  action: RetentionAction;
  keywords: string[];
}

export type RoleId = 'admin' | 'arsiparis' | 'pimpinan' | 'pengguna' | 'auditor';

export interface User {
  id: string;
  name: string;
  role: RoleId;
  unit: string;
}

export interface FieldChange {
  field: string;
  from: string;
  to: string;
}

export interface AuditEvent {
  action: string;
  targetType: 'arsip' | 'lokasi' | 'pengguna' | 'klasifikasi' | 'sistem';
  targetId: string;
  summary: string;
  changes?: FieldChange[];
}

export interface AuditEntry extends AuditEvent {
  seq?: number;
  at: string;
  userId: string;
  userName: string;
  role: RoleId;
  /** Entri contoh berada di luar rantai hash agar bisa dibersihkan. */
  sample: boolean;
  prevHash: string;
  hash: string;
}

export type MetadataField =
  | 'title'
  | 'documentNumber'
  | 'documentType'
  | 'documentDate'
  | 'creator'
  | 'unit'
  | 'classificationCode';

export type Provenance = 'nama_file' | 'properti' | 'isi' | 'ocr' | 'saran' | 'bawaan' | 'manual';

export interface DraftMetadata {
  title: string;
  documentNumber: string;
  documentType: string;
  documentDate: string | null;
  creator: string;
  unit: string;
  description: string;
  classificationCode: string | null;
  security: SecurityLevel;
  tags: string[];
}

export interface ClassificationSuggestion {
  code: string;
  score: number;
  matched: string[];
}

export interface DuplicateMatch {
  kind: 'identik' | 'mirip';
  target: 'arsip' | 'antrean';
  targetId: string;
  score: number;
  reasons: string[];
}

export type IntakeStage =
  | 'antre'
  | 'membaca'
  | 'sidik_jari'
  | 'ekstraksi'
  | 'ocr'
  | 'analisis'
  | 'siap'
  | 'galat'
  | 'mendaftar'
  | 'terdaftar';

export type IntakeDecision = 'baru' | 'lampirkan' | 'lewati';

export interface IntakeItem {
  id: string;
  name: string;
  path: string;
  size: number;
  mime: string;
  addedAt: string;
  source: RecordSource;
  sourceApp: string;
  locationId: string | null;
  ocrPageLimit: number;
  stage: IntakeStage;
  progress: number;
  detail: string;
  error: string | null;
  warnings: string[];
  format: FileFormat;
  sha256: string;
  pages: number | null;
  text: string;
  textMethod: TextMethod;
  ocrConfidence: number | null;
  minhash: number[];
  imageHash: string | null;
  meta: DraftMetadata;
  provenance: Partial<Record<MetadataField, Provenance>>;
  suggestions: ClassificationSuggestion[];
  matches: DuplicateMatch[];
  decision: IntakeDecision | null;
  attachTo: string | null;
  recordId: string | null;
}
