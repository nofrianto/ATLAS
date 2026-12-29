import { tokenize } from './duplicates';
import type { Classification, ClassificationSuggestion } from './types';

/**
 * Skema awal untuk v1, bukan klasifikasi atau Jadwal Retensi Arsip resmi KAI.
 * Masa retensi dapat diubah administrator pada layar Retensi.
 */
export const DEFAULT_CLASSIFICATIONS: Classification[] = [
  { code: 'KU.01', name: 'Anggaran dan laporan keuangan', activeYears: 2, inactiveYears: 8, action: 'permanen', keywords: ['anggaran', 'laporan keuangan', 'neraca', 'laba rugi', 'rkap', 'realisasi', 'akuntansi', 'audit'] },
  { code: 'KU.02', name: 'Bukti transaksi dan pajak', activeYears: 1, inactiveYears: 9, action: 'musnah', keywords: ['invoice', 'faktur', 'pajak', 'kuitansi', 'pembayaran', 'tagihan', 'ppn', 'voucher'] },
  { code: 'SDM.01', name: 'Berkas dan mutasi pegawai', activeYears: 5, inactiveYears: 10, action: 'dinilai', keywords: ['pegawai', 'mutasi', 'pengangkatan', 'kepegawaian', 'pensiun', 'jabatan', 'nipp', 'pekerja'] },
  { code: 'SDM.02', name: 'Pendidikan dan pelatihan', activeYears: 2, inactiveYears: 3, action: 'musnah', keywords: ['pelatihan', 'diklat', 'sertifikasi', 'peserta', 'kurikulum', 'brevet', 'pendidikan'] },
  { code: 'HK.01', name: 'Perjanjian dan kontrak', activeYears: 5, inactiveYears: 10, action: 'dinilai', keywords: ['perjanjian', 'kontrak', 'pihak pertama', 'pihak kedua', 'pasal', 'addendum', 'kerja sama', 'agreement'] },
  { code: 'HK.02', name: 'Produk hukum dan keputusan', activeYears: 5, inactiveYears: 5, action: 'permanen', keywords: ['keputusan direksi', 'surat keputusan', 'peraturan', 'menetapkan', 'memutuskan', 'menimbang', 'mengingat', 'direksi'] },
  { code: 'PL.01', name: 'Pengadaan barang dan jasa', activeYears: 2, inactiveYears: 8, action: 'musnah', keywords: ['pengadaan', 'lelang', 'tender', 'penawaran', 'vendor', 'purchase order', 'spesifikasi', 'pemenang'] },
  { code: 'TS.01', name: 'Perawatan sarana', activeYears: 3, inactiveYears: 7, action: 'musnah', keywords: ['lokomotif', 'kereta', 'gerbong', 'perawatan', 'sarana', 'overhaul', 'depo', 'balai yasa', 'bogie', 'krl', 'krd'] },
  { code: 'TP.01', name: 'Jalan rel dan jembatan', activeYears: 5, inactiveYears: 10, action: 'permanen', keywords: ['jalan rel', 'jembatan', 'bantalan', 'wesel', 'rel', 'bh', 'ballast', 'lintas', 'terowongan', 'gambar teknik'] },
  { code: 'TP.02', name: 'Sinyal dan telekomunikasi', activeYears: 3, inactiveYears: 7, action: 'musnah', keywords: ['sinyal', 'persinyalan', 'interlocking', 'telekomunikasi', 'radio', 'axle counter', 'signal'] },
  { code: 'OP.01', name: 'Perjalanan kereta api', activeYears: 1, inactiveYears: 4, action: 'musnah', keywords: ['gapeka', 'jadwal', 'perjalanan', 'masinis', 'ka', 'stasiun', 'penumpang', 'angkutan', 'keterlambatan'] },
  { code: 'KS.01', name: 'Keselamatan dan investigasi', activeYears: 5, inactiveYears: 15, action: 'permanen', keywords: ['keselamatan', 'kecelakaan', 'investigasi', 'insiden', 'perlintasan', 'k3', 'anjlokan', 'safety'] },
  { code: 'AS.01', name: 'Tanah dan bangunan', activeYears: 5, inactiveYears: 20, action: 'permanen', keywords: ['tanah', 'sertifikat', 'hak pakai', 'bangunan', 'aset', 'grondkaart', 'sewa', 'lahan'] },
  { code: 'UM.01', name: 'Surat menyurat dan rapat', activeYears: 1, inactiveYears: 2, action: 'musnah', keywords: ['undangan', 'rapat', 'notulen', 'nota dinas', 'agenda', 'surat tugas', 'perihal', 'hadir'] },
];

/**
 * Saran klasifikasi berbasis kecocokan kata kunci. Judul berbobot tiga kali isi,
 * dan pengulangan kata diredam agar dokumen panjang tidak otomatis menang.
 */
export function suggestClassifications(
  title: string,
  text: string,
  classifications: Classification[],
): ClassificationSuggestion[] {
  const titleText = ` ${tokenize(title).join(' ')} `;
  const bodyText = ` ${tokenize(text.slice(0, 40_000)).join(' ')} `;

  const scored = classifications
    .map((item) => {
      let raw = 0;
      const matched: string[] = [];
      for (const keyword of item.keywords) {
        const needle = ` ${tokenize(keyword).join(' ')} `;
        const inTitle = titleText.includes(needle);
        const inBody = bodyText.split(needle).length - 1;
        if (!inTitle && inBody === 0) continue;
        matched.push(keyword);
        raw += (inTitle ? 3 : 0) + Math.log2(1 + inBody);
      }
      return { code: item.code, raw, matched };
    })
    .filter((s) => s.raw >= 1.5)
    .sort((a, b) => b.raw - a.raw);

  const total = scored.reduce((sum, s) => sum + s.raw, 0);
  return scored.slice(0, 3).map(({ code, raw, matched }) => ({ code, matched, score: raw / total }));
}

/** Saran hanya diisikan otomatis bila unggul jelas dan didukung lebih dari satu kata. */
export function confidentSuggestion(suggestions: ClassificationSuggestion[]): string | null {
  const [first, second] = suggestions;
  if (!first || first.matched.length < 2) return null;
  return !second || first.score >= second.score * 1.3 ? first.code : null;
}
