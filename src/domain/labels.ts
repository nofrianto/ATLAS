import type {
  FileFormat,
  LifecycleStage,
  Medium,
  Provenance,
  RecordSource,
  RetentionAction,
  RoleId,
  SecurityLevel,
  TextMethod,
  VerificationStatus,
} from './types';

export const SECURITY_LABEL: Record<SecurityLevel, string> = {
  biasa: 'Biasa',
  terbatas: 'Terbatas',
  rahasia: 'Rahasia',
  sangat_rahasia: 'Sangat rahasia',
};

export const VERIFICATION_LABEL: Record<VerificationStatus, string> = {
  menunggu: 'Menunggu verifikasi',
  perbaikan: 'Perlu perbaikan',
  terverifikasi: 'Terverifikasi',
  tervalidasi: 'Tervalidasi',
};

export const LIFECYCLE_LABEL: Record<LifecycleStage, string> = {
  aktif: 'Aktif',
  inaktif: 'Inaktif',
  permanen: 'Permanen',
  musnah: 'Dimusnahkan',
};

export const SOURCE_LABEL: Record<RecordSource, string> = {
  unggah: 'Dokumen digital',
  pindai: 'Hasil digitalisasi',
  aplikasi: 'Aplikasi lain',
  fisik: 'Arsip fisik',
};

export const MEDIUM_LABEL: Record<Medium, string> = {
  digital: 'Digital',
  fisik: 'Fisik',
  hibrida: 'Digital + fisik',
};

export const ACTION_LABEL: Record<RetentionAction, string> = {
  musnah: 'Musnah',
  permanen: 'Permanen',
  dinilai: 'Dinilai kembali',
};

export const ROLE_LABEL: Record<RoleId, string> = {
  admin: 'Administrator',
  arsiparis: 'Arsiparis',
  pimpinan: 'Pimpinan unit kearsipan',
  pengguna: 'Pengguna unit',
  auditor: 'Auditor',
};

export const FORMAT_LABEL: Record<FileFormat, string> = {
  pdf: 'PDF',
  docx: 'DOCX',
  xlsx: 'XLSX',
  pptx: 'PPTX',
  jpg: 'JPG',
  png: 'PNG',
  tiff: 'TIFF',
  gambar: 'Gambar',
  teks: 'Teks',
  ole: 'Office lama',
  lain: 'Lainnya',
};

export const TEXT_METHOD_LABEL: Record<TextMethod, string> = {
  teks: 'Teks asli file',
  ocr: 'OCR',
  campuran: 'Teks asli dan OCR',
  tidak_ada: 'Tidak ada teks',
};

export const PROVENANCE_LABEL: Record<Provenance, string> = {
  nama_file: 'dari nama file',
  properti: 'dari properti file',
  isi: 'dari isi dokumen',
  ocr: 'dari hasil OCR',
  saran: 'saran kata kunci',
  bawaan: 'dari pengaturan batch',
  manual: 'diisi manual',
};

export const FIELD_LABEL: Record<string, string> = {
  title: 'Judul',
  documentNumber: 'Nomor dokumen',
  documentType: 'Jenis dokumen',
  documentDate: 'Tanggal dokumen',
  creator: 'Pencipta',
  unit: 'Unit kerja',
  description: 'Uraian',
  classificationCode: 'Klasifikasi',
  security: 'Klasifikasi keamanan',
  tags: 'Tag',
};

export const DOCUMENT_TYPES = [
  'Surat Keputusan',
  'Surat Dinas',
  'Nota Dinas',
  'Surat Perjanjian',
  'Berita Acara',
  'Laporan',
  'Notulen Rapat',
  'Gambar Teknik',
  'Invoice',
  'Standar Prosedur',
  'Surat Tugas',
  'Presentasi',
  'Data / Lembar Kerja',
  'Foto',
  'Lainnya',
];

/** Daftar awal untuk v1; struktur organisasi resmi perlu dipasok pengguna. */
export const UNITS = [
  'Sekretaris Perusahaan',
  'Keuangan',
  'Sumber Daya Manusia',
  'Hukum',
  'Pengadaan',
  'Sarana',
  'Jalan Rel dan Jembatan',
  'Sinyal dan Telekomunikasi',
  'Operasi',
  'Keselamatan',
  'Aset dan Properti',
  'Teknologi Informasi',
];
