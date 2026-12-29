import { formatArchiveId } from '../domain/archiveId';
import { minhash } from '../domain/duplicates';
import { formatDate, todayIso } from '../domain/format';
import type {
  ArchiveRecord,
  AuditEntry,
  LifecycleStage,
  RecordFile,
  RecordSource,
  SecurityLevel,
  StorageLocation,
  User,
  VerificationStatus,
} from '../domain/types';
import { newUuid } from '../domain/uuid';
import { sha256Hex } from '../intake/hash';
import { buildSamplePdf } from './samplePdf';
import type { ArchiveStore, SampleData, StoredFile, StoredText } from './store';

/** Akun simulasi: v1 belum memiliki server, jadi belum ada login sungguhan. */
export const DEFAULT_USERS: User[] = [
  { id: 'u-admin', name: 'Dewi Anggraini', role: 'admin', unit: 'Sekretaris Perusahaan' },
  { id: 'u-arsiparis', name: 'Rizky Maulana', role: 'arsiparis', unit: 'Sekretaris Perusahaan' },
  { id: 'u-pimpinan', name: 'Hendra Wibisono', role: 'pimpinan', unit: 'Sekretaris Perusahaan' },
  { id: 'u-pengguna', name: 'Siti Rahmawati', role: 'pengguna', unit: 'Sarana' },
  { id: 'u-auditor', name: 'Bambang Prakoso', role: 'auditor', unit: 'Keuangan' },
];

const LOCATIONS: Omit<StorageLocation, 'sample' | 'note'>[] = [
  { id: 'loc-1', code: 'BDG-A-01-01', building: 'Depo Arsip Bandung', room: 'Ruang A', rack: '01', box: '01', capacity: 12 },
  { id: 'loc-2', code: 'BDG-A-01-02', building: 'Depo Arsip Bandung', room: 'Ruang A', rack: '01', box: '02', capacity: 12 },
  { id: 'loc-3', code: 'BDG-A-02-01', building: 'Depo Arsip Bandung', room: 'Ruang A', rack: '02', box: '01', capacity: 8 },
  { id: 'loc-4', code: 'BDG-V-01-01', building: 'Depo Arsip Bandung', room: 'Ruang Vital', rack: '01', box: '01', capacity: 6 },
  { id: 'loc-5', code: 'JKT-B-03-04', building: 'Gudang Arsip Jakarta', room: 'Ruang B', rack: '03', box: '04', capacity: 10 },
  { id: 'loc-6', code: 'JKT-B-03-05', building: 'Gudang Arsip Jakarta', room: 'Ruang B', rack: '03', box: '05', capacity: 10 },
  { id: 'loc-7', code: 'SMG-A-01-01', building: 'Pusat Arsip Semarang', room: 'Ruang Peta', rack: '01', box: '01', capacity: 5 },
];

interface Seed {
  title: string;
  no: string;
  type: string;
  date: string | null;
  unit: string;
  code: string | null;
  text: string;
  /** Berapa hari yang lalu arsip didaftarkan. */
  age: number;
  source?: RecordSource;
  app?: string;
  loc?: number;
  physicalOnly?: boolean;
  security?: SecurityLevel;
  status?: VerificationStatus;
  stage?: LifecycleStage;
  flags?: ('vital' | 'safeguarded' | 'historical')[];
  tags?: string[];
  loan?: [borrower: string, sinceDaysAgo: number, dueInDays: number];
  hold?: string;
  proposed?: 'diusulkan' | 'disetujui';
  note?: string;
}

const SEEDS: Seed[] = [
  { title: 'Berita acara pemeriksaan jembatan BH 1120', no: 'BA.114/JJ.202/III/2021', type: 'Berita Acara', date: '2021-03-18', unit: 'Jalan Rel dan Jembatan', code: 'TP.01', age: 171, loc: 3, physicalOnly: true, source: 'fisik', status: 'terverifikasi', tags: ['jembatan', 'inspeksi'], text: 'Pemeriksaan rinci struktur baja, perletakan, dan pilar jembatan pada lintas Cikampek Padalarang.' },
  { title: 'Gambar as-built jembatan BH 542 lintas selatan', no: 'GT.542/JJ/1987', type: 'Gambar Teknik', date: '1987-08-04', unit: 'Jalan Rel dan Jembatan', code: 'TP.01', age: 168, loc: 7, source: 'pindai', status: 'tervalidasi', stage: 'permanen', flags: ['historical', 'vital'], tags: ['jembatan', 'gambar'], text: 'Gambar terbangun bentang utama, detail sambungan, dan fondasi pilar jembatan kereta api.' },
  { title: 'Perjanjian pemanfaatan lahan stasiun untuk area parkir', no: 'PKS.077/HK.221/V/2022', type: 'Surat Perjanjian', date: '2022-05-23', unit: 'Aset dan Properti', code: 'HK.01', age: 166, loc: 1, status: 'tervalidasi', security: 'terbatas', tags: ['sewa', 'lahan'], text: 'Pihak pertama menyerahkan hak pemanfaatan lahan kepada pihak kedua selama lima tahun dengan pembayaran tahunan.' },
  { title: 'Laporan keuangan tahunan 2014', no: 'LK.001/KU.101/III/2015', type: 'Laporan', date: '2015-03-31', unit: 'Keuangan', code: 'KU.01', age: 160, loc: 2, status: 'tervalidasi', stage: 'inaktif', flags: ['vital'], tags: ['tahunan'], text: 'Neraca, laba rugi, arus kas, dan catatan atas laporan keuangan untuk tahun buku 2014.' },
  { title: 'Invoice pengadaan bantalan beton tahap II', no: 'INV/2014/11/0382', type: 'Invoice', date: '2014-11-12', unit: 'Keuangan', code: 'KU.02', age: 158, loc: 5, status: 'tervalidasi', stage: 'inaktif', tags: ['bantalan'], text: 'Tagihan pembayaran tahap kedua atas pengiriman bantalan beton beserta faktur pajak dan PPN.' },
  { title: 'Invoice jasa kebersihan stasiun triwulan IV', no: 'INV/2015/12/0117', type: 'Invoice', date: '2015-12-20', unit: 'Keuangan', code: 'KU.02', age: 155, status: 'tervalidasi', stage: 'inaktif', proposed: 'diusulkan', text: 'Tagihan pembayaran jasa kebersihan stasiun periode Oktober sampai Desember 2015.' },
  { title: 'Bukti pembayaran sewa kendaraan operasional 2013', no: 'KW/2013/06/0051', type: 'Invoice', date: '2013-06-14', unit: 'Keuangan', code: 'KU.02', age: 151, loc: 5, status: 'tervalidasi', stage: 'inaktif', proposed: 'disetujui', text: 'Kuitansi pembayaran sewa kendaraan operasional kantor untuk semester pertama tahun 2013.' },
  { title: 'Laporan perawatan 24 bulanan lokomotif seri CC', no: 'LP.208/TS.310/VIII/2023', type: 'Laporan', date: '2023-08-09', unit: 'Sarana', code: 'TS.01', age: 149, source: 'aplikasi', app: 'Sistem perawatan sarana', status: 'tervalidasi', tags: ['lokomotif', 'overhaul'], text: 'Hasil perawatan 24 bulanan di balai yasa meliputi motor diesel, bogie, dan sistem pengereman lokomotif.' },
  { title: 'Berita acara uji dinamis kereta penumpang', no: 'BA.061/TS.205/II/2024', type: 'Berita Acara', date: '2024-02-15', unit: 'Sarana', code: 'TS.01', age: 143, status: 'tervalidasi', text: 'Uji dinamis kereta penumpang hasil perawatan akhir dengan pengukuran getaran dan jarak pengereman.' },
  { title: 'Grafik perjalanan kereta api lintas Bandung', no: 'GP.012/OP.101/XII/2024', type: 'Laporan', date: '2024-12-02', unit: 'Operasi', code: 'OP.01', age: 139, source: 'aplikasi', app: 'Sistem operasi perjalanan', status: 'tervalidasi', tags: ['gapeka'], text: 'Jadwal perjalanan kereta api penumpang dan barang beserta persilangan pada lintas Bandung.' },
  { title: 'Laporan investigasi anjlokan emplasemen', no: 'LI.009/KS.402/VII/2020', type: 'Laporan', date: '2020-07-27', unit: 'Keselamatan', code: 'KS.01', age: 133, loc: 4, status: 'tervalidasi', security: 'rahasia', flags: ['vital'], hold: 'Diperlukan untuk proses klaim asuransi', text: 'Investigasi anjlokan di emplasemen, urutan kejadian, faktor penyebab, dan rekomendasi keselamatan.' },
  { title: 'Sertifikat hak pakai tanah emplasemen blok C', no: 'SHP.10.15.08.01.4.00021', type: 'Lainnya', date: '1996-04-11', unit: 'Aset dan Properti', code: 'AS.01', age: 127, loc: 4, source: 'pindai', status: 'tervalidasi', flags: ['vital', 'safeguarded'], security: 'terbatas', tags: ['sertifikat'], text: 'Sertifikat hak pakai atas tanah emplasemen beserta surat ukur dan batas bidang.' },
  { title: 'Peta grondkaart lintas utara lembar 14', no: 'GK.14/1912', type: 'Gambar Teknik', date: '1912-01-01', unit: 'Aset dan Properti', code: 'AS.01', age: 124, loc: 7, source: 'pindai', status: 'tervalidasi', stage: 'permanen', flags: ['safeguarded', 'historical'], tags: ['peta', 'sejarah'], text: 'Peta tanah perkeretaapian lintas utara yang memuat batas lahan dan bangunan pada awal abad ke-20.' },
  { title: 'Surat keputusan pembentukan tim digitalisasi arsip', no: 'KEP.031/DU/II/2025', type: 'Surat Keputusan', date: '2025-02-10', unit: 'Sekretaris Perusahaan', code: 'HK.02', age: 118, status: 'tervalidasi', tags: ['digitalisasi'], text: 'Direksi menetapkan pembentukan tim digitalisasi arsip beserta tugas dan masa kerjanya.' },
  { title: 'Notulen rapat koordinasi angkutan akhir tahun', no: 'NT.118/OP/XI/2025', type: 'Notulen Rapat', date: '2025-11-19', unit: 'Operasi', code: 'UM.01', age: 112, status: 'tervalidasi', text: 'Rapat membahas kesiapan sarana, petugas stasiun, dan jadwal tambahan angkutan akhir tahun.' },
  { title: 'Kontrak pemeliharaan sistem persinyalan elektrik', no: 'KTR.045/PL.301/VI/2023', type: 'Surat Perjanjian', date: '2023-06-05', unit: 'Sinyal dan Telekomunikasi', code: 'HK.01', age: 105, loc: 1, status: 'tervalidasi', loan: ['Unit Sinyal dan Telekomunikasi', 24, -10], text: 'Kontrak pemeliharaan sistem persinyalan elektrik dan interlocking untuk jangka waktu tiga tahun.' },
  { title: 'Laporan gangguan wesel elektrik semester I', no: 'LG.077/ST.110/VII/2025', type: 'Laporan', date: '2025-07-08', unit: 'Sinyal dan Telekomunikasi', code: 'TP.02', age: 98, status: 'terverifikasi', text: 'Rekapitulasi gangguan wesel dan sinyal pada semester pertama serta waktu pemulihannya.' },
  { title: 'Berkas mutasi pegawai golongan operasional 2018', no: 'MT.202/SDM.12/IX/2018', type: 'Surat Keputusan', date: '2018-09-03', unit: 'Sumber Daya Manusia', code: 'SDM.01', age: 92, loc: 2, physicalOnly: true, source: 'fisik', status: 'tervalidasi', security: 'rahasia', text: 'Kumpulan surat mutasi dan penempatan pegawai golongan operasional tahun 2018.' },
  { title: 'Daftar peserta diklat calon masinis angkatan 12', no: 'DK.012/SDM.30/III/2019', type: 'Data / Lembar Kerja', date: '2019-03-11', unit: 'Sumber Daya Manusia', code: 'SDM.02', age: 88, status: 'tervalidasi', stage: 'inaktif', security: 'terbatas', text: 'Daftar peserta pendidikan dan pelatihan calon masinis beserta hasil uji sertifikasi.' },
  { title: 'Dokumen pemenang tender penggantian rel R54', no: 'PL.210/TND/IV/2024', type: 'Laporan', date: '2024-04-26', unit: 'Pengadaan', code: 'PL.01', age: 81, status: 'tervalidasi', text: 'Hasil evaluasi penawaran dan penetapan pemenang tender penggantian rel tipe R54.' },
  { title: 'Spesifikasi teknis pengadaan kereta makan', no: 'SP.033/PL/VIII/2025', type: 'Standar Prosedur', date: '2025-08-13', unit: 'Pengadaan', code: 'PL.01', age: 74, status: 'terverifikasi', text: 'Spesifikasi teknis, jadwal pengiriman, dan syarat penerimaan pengadaan kereta makan.' },
  { title: 'Nota dinas permohonan data aset bangunan dinas', no: 'ND.401/AS/VIII/2026', type: 'Nota Dinas', date: '2026-08-21', unit: 'Aset dan Properti', code: 'UM.01', age: 66, status: 'tervalidasi', text: 'Permohonan pemutakhiran data bangunan dinas untuk keperluan inventarisasi aset.' },
  { title: 'Standar prosedur penanganan barang tertinggal', no: 'SOP.018/OP/I/2026', type: 'Standar Prosedur', date: '2026-01-15', unit: 'Operasi', code: 'OP.01', age: 59, status: 'tervalidasi', text: 'Tata cara penerimaan, pencatatan, dan pengembalian barang tertinggal milik penumpang di stasiun.' },
  { title: 'Laporan audit internal persediaan suku cadang', no: 'LA.024/AI/VI/2026', type: 'Laporan', date: '2026-06-30', unit: 'Keuangan', code: 'KU.01', age: 52, status: 'terverifikasi', security: 'rahasia', text: 'Hasil audit persediaan suku cadang lokomotif dan kereta di gudang sarana.' },
  { title: 'Perjanjian kerja sama pengolahan data pelanggan', no: 'PKS.102/HK/VII/2026', type: 'Surat Perjanjian', date: '2026-07-07', unit: 'Teknologi Informasi', code: 'HK.01', age: 45, status: 'menunggu', security: 'sangat_rahasia', text: 'Perjanjian pengolahan data pelanggan termasuk kewajiban kerahasiaan dan pelindungan data pribadi.' },
  { title: 'Foto dokumentasi pembangunan stasiun lama', no: '', type: 'Foto', date: '1954-01-01', unit: 'Sekretaris Perusahaan', code: 'AS.01', age: 38, loc: 7, physicalOnly: true, source: 'fisik', status: 'tervalidasi', stage: 'permanen', flags: ['historical'], tags: ['foto', 'sejarah'], text: 'Album foto pembangunan stasiun, 24 lembar cetak hitam putih.' },
  { title: 'Berita acara serah terima radio lokomotif', no: 'BA.133/ST/IX/2026', type: 'Berita Acara', date: '2026-09-17', unit: 'Sinyal dan Telekomunikasi', code: 'TP.02', age: 33, status: 'menunggu', text: 'Serah terima perangkat radio lokomotif beserta hasil uji fungsi telekomunikasi.' },
  { title: 'Laporan inspeksi terowongan lintas selatan', no: 'LI.051/JJ/X/2026', type: 'Laporan', date: '2026-10-06', unit: 'Jalan Rel dan Jembatan', code: 'TP.01', age: 27, status: 'menunggu', text: 'Inspeksi dinding terowongan, drainase, dan kondisi jalan rel pada lintas selatan.' },
  { title: 'Undangan rapat evaluasi keselamatan perlintasan', no: 'UND.077/KS/X/2026', type: 'Surat Dinas', date: '2026-10-22', unit: 'Keselamatan', code: null, age: 21, status: 'perbaikan', note: 'Klasifikasi belum diisi', text: 'Undangan rapat evaluasi keselamatan perlintasan sebidang bersama pemangku kepentingan daerah.' },
  { title: 'Rencana kerja dan anggaran perawatan sarana 2027', no: 'RKA.009/TS/XI/2026', type: 'Data / Lembar Kerja', date: '2026-11-10', unit: 'Sarana', code: 'KU.01', age: 14, status: 'menunggu', security: 'terbatas', text: 'Rencana anggaran perawatan lokomotif, kereta, dan gerbong untuk tahun 2027.' },
  { title: 'Surat tugas inspeksi perlintasan sebidang', no: 'ST.219/KS/XII/2026', type: 'Surat Tugas', date: '2026-12-03', unit: 'Keselamatan', code: 'UM.01', age: 9, status: 'menunggu', loan: ['Tim inspeksi keselamatan', 6, 12], loc: 6, text: 'Penugasan tim inspeksi untuk memeriksa perlintasan sebidang prioritas.' },
  { title: 'Laporan realisasi volume angkutan barang November', no: 'LR.311/OP/XII/2026', type: 'Laporan', date: '2026-12-07', unit: 'Operasi', code: null, age: 4, source: 'aplikasi', app: 'Sistem angkutan barang', status: 'menunggu', text: 'Realisasi volume angkutan barang, ketepatan perjalanan, dan utilisasi gerbong bulan November.' },
];

const DAY = 86_400_000;

export async function createSampleData(store: ArchiveStore): Promise<SampleData> {
  const now = Date.now();
  const ago = (days: number, minutes = 0) => new Date(now - days * DAY + minutes * 60_000).toISOString();
  const records: ArchiveRecord[] = [];
  const files: StoredFile[] = [];
  const texts: StoredText[] = [];
  const audit: AuditEntry[] = [];
  const user = (id: string) => DEFAULT_USERS.find((u) => u.id === id)!;
  const log = (at: string, userId: string, action: string, targetId: string, summary: string) => {
    const { id, name, role } = user(userId);
    audit.push({ at, userId: id, userName: name, role, action, targetType: 'arsip', targetId, summary, sample: true, prevHash: '', hash: '' });
  };

  for (const seed of SEEDS) {
    const createdAt = ago(seed.age);
    const year = Number(createdAt.slice(0, 4));
    const id = formatArchiveId(year, await store.nextSequence(`arsip-${year}`));
    const status = seed.status ?? 'menunggu';
    const verified = status === 'terverifikasi' || status === 'tervalidasi';
    const validated = status === 'tervalidasi';
    const recordFiles: RecordFile[] = [];

    if (!seed.physicalOnly) {
      const lines = [
        `Nomor: ${seed.no || '-'}`,
        `Tanggal: ${formatDate(seed.date)}`,
        `Unit kerja: ${seed.unit}`,
        seed.text,
      ];
      const bytes = buildSamplePdf(seed.title, lines);
      const text = [seed.title, ...lines].join('\n');
      const fileId = newUuid();
      files.push({ id: fileId, recordId: id, blob: new Blob([bytes], { type: 'application/pdf' }) });
      texts.push({ fileId, recordId: id, text });
      recordFiles.push({
        id: fileId,
        name: `${seed.title.replace(/[^\p{L}\p{N}]+/gu, '_')}.pdf`,
        path: '',
        size: bytes.length,
        mime: 'application/pdf',
        format: 'pdf',
        sha256: await sha256Hex(bytes.buffer),
        pages: 1,
        textMethod: 'teks',
        ocrConfidence: null,
        minhash: minhash(text),
        imageHash: null,
        addedAt: createdAt,
        addedBy: 'u-arsiparis',
        fixity: null,
      });
    }

    records.push({
      id,
      version: 1,
      title: seed.title,
      documentNumber: seed.no,
      documentType: seed.type,
      documentDate: seed.date,
      creator: seed.unit,
      unit: seed.unit,
      description: seed.text,
      classificationCode: seed.code,
      security: seed.security ?? 'biasa',
      tags: seed.tags ?? [],
      source: seed.source ?? 'unggah',
      sourceApp: seed.app ?? '',
      vital: seed.flags?.includes('vital') ?? false,
      safeguarded: seed.flags?.includes('safeguarded') ?? false,
      historical: seed.flags?.includes('historical') ?? false,
      legalHold: seed.hold ? { reason: seed.hold, by: 'u-pimpinan', at: ago(seed.age - 3) } : null,
      verification: status,
      verificationNote: seed.note ?? '',
      verifiedBy: verified ? 'u-arsiparis' : null,
      verifiedAt: verified ? ago(seed.age - 1) : null,
      validatedBy: validated ? 'u-pimpinan' : null,
      validatedAt: validated ? ago(seed.age - 2) : null,
      lifecycle: seed.stage ?? 'aktif',
      disposal: seed.proposed
        ? {
            state: seed.proposed,
            reason: 'Masa retensi berakhir',
            proposedBy: 'u-arsiparis',
            proposedAt: ago(12),
            approvedBy: seed.proposed === 'disetujui' ? 'u-pimpinan' : null,
            approvedAt: seed.proposed === 'disetujui' ? ago(8) : null,
            executedBy: null,
            executedAt: null,
            reportNumber: null,
          }
        : null,
      files: recordFiles,
      physical: seed.loc
        ? {
            locationId: `loc-${seed.loc}`,
            quantity: '1 berkas',
            condition: seed.flags?.includes('historical') ? 'rapuh' : 'baik',
            loan: seed.loan
              ? {
                  borrower: seed.loan[0],
                  since: todayIso(new Date(now - seed.loan[1] * DAY)),
                  due: todayIso(new Date(now + seed.loan[2] * DAY)),
                }
              : null,
          }
        : null,
      relatedIds: [],
      createdAt,
      createdBy: 'u-arsiparis',
      updatedAt: createdAt,
      sample: true,
    });

    log(createdAt, 'u-arsiparis', 'Mendaftarkan arsip', id, seed.title);
    if (status === 'perbaikan') log(ago(seed.age - 1), 'u-arsiparis', 'Mengembalikan untuk perbaikan', id, seed.note ?? '');
    if (verified) log(ago(seed.age - 1), 'u-arsiparis', 'Memverifikasi arsip', id, seed.title);
    if (validated) log(ago(seed.age - 2), 'u-pimpinan', 'Memvalidasi arsip', id, seed.title);
    if (seed.hold) log(ago(seed.age - 3), 'u-pimpinan', 'Menahan pemusnahan', id, seed.hold);
    if (seed.loan) log(ago(seed.loan[1]), 'u-arsiparis', 'Meminjamkan arsip fisik', id, seed.loan[0]);
    if (seed.proposed) log(ago(12), 'u-arsiparis', 'Mengusulkan pemusnahan', id, 'Masa retensi berakhir');
    if (seed.proposed === 'disetujui') log(ago(8), 'u-pimpinan', 'Menyetujui pemusnahan', id, 'Masa retensi berakhir');
  }

  return {
    records,
    files,
    texts,
    audit: audit.sort((a, b) => a.at.localeCompare(b.at)),
    locations: LOCATIONS.map((l) => ({ ...l, note: '', sample: true })),
  };
}
