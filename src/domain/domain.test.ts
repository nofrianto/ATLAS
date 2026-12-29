import { describe, expect, it } from 'vitest';
import { canView, can } from './access';
import { formatArchiveId, isValidArchiveId } from './archiveId';
import { confidentSuggestion, DEFAULT_CLASSIFICATIONS, suggestClassifications } from './classification';
import { findDuplicates, imageHashSimilarity, minhash, minhashSimilarity, needsDecision, type Fingerprint } from './duplicates';
import { extractMetadata, findDate, findDocumentDate, findDocumentNumber, repairOcrNumbers } from './metadata';
import { toCsv } from './record';
import { addYears, computeRetention, disposalBlockers } from './retention';
import { reopenAfterEdit, transitionVerification } from './workflow';
import { makeRecord, USERS } from './fixtures';

const LETTER =
  'Laporan hasil pemeriksaan jembatan pada lintas selatan menyatakan struktur baja dalam kondisi baik dan perlu pengecatan ulang sebelum akhir tahun berjalan oleh unit pemelihara';

describe('nomor identitas arsip', () => {
  it('memakai tahun, nomor urut, dan digit cek', () => {
    expect(formatArchiveId(2026, 1)).toMatch(/^ARS-2026-000001-\d$/);
    expect(formatArchiveId(2026, 1234567)).toMatch(/^ARS-2026-1234567-\d$/);
  });

  it('menangkap setiap salah ketik satu digit', () => {
    const id = formatArchiveId(2026, 482);
    expect(isValidArchiveId(id)).toBe(true);
    for (let i = 4; i < id.length; i++) {
      if (id[i] === '-') continue;
      const wrong = id.slice(0, i) + ((Number(id[i]) + 1) % 10) + id.slice(i + 1);
      expect(isValidArchiveId(wrong)).toBe(false);
    }
  });

  it('menolak nomor urut yang tidak sah', () => {
    expect(() => formatArchiveId(2026, 0)).toThrow();
    expect(isValidArchiveId('ARS-2026-1-1')).toBe(false);
  });
});

describe('deteksi duplikat', () => {
  const subject: Fingerprint = { title: 'Pemeriksaan jembatan', documentNumber: 'BA.1/JJ/2026', sha256: 'aaa', minhash: minhash(LETTER), imageHash: null };
  const candidate = (patch: Partial<Fingerprint>) => {
    const f = { ...subject, title: 'Lain sama sekali', documentNumber: '', sha256: 'bbb', minhash: [], ...patch };
    return [{ target: 'arsip' as const, targetId: 'X', title: f.title, documentNumber: f.documentNumber, files: [f] }];
  };

  it('menandai hash yang sama sebagai identik', () => {
    const [match] = findDuplicates(subject, candidate({ sha256: 'aaa' }));
    expect(match).toMatchObject({ kind: 'identik', score: 1 });
  });

  it('meminta keputusan bila nomor dokumen sama walau ditulis berbeda', () => {
    const matches = findDuplicates(subject, candidate({ documentNumber: 'ba 1 / jj / 2026' }));
    expect(matches[0].kind).toBe('mirip');
    expect(needsDecision(matches)).toBe(true);
  });

  it('mengenali teks yang hampir sama, misalnya hasil OCR dengan sedikit salah baca', () => {
    const noisy = minhash(LETTER.replace('selatan', 'se1atan'));
    expect(minhashSimilarity(subject.minhash, noisy)).toBeGreaterThan(0.7);
    expect(findDuplicates(subject, candidate({ minhash: noisy }))).toHaveLength(1);
  });

  it('tidak memaksa keputusan hanya karena judul laporan berkala serupa', () => {
    const matches = findDuplicates({ ...subject, minhash: [] }, candidate({ title: 'Pemeriksaan jembatan' }));
    expect(needsDecision(matches)).toBe(false);
  });

  it('mengabaikan dokumen yang tidak berhubungan', () => {
    expect(findDuplicates(subject, candidate({}))).toEqual([]);
  });

  it('tidak menganggap dua halaman yang hampir kosong mirip', () => {
    expect(imageHashSimilarity('0'.repeat(64), '0'.repeat(64))).toBe(0);
    expect(imageHashSimilarity('f0'.repeat(32), 'f0'.repeat(32))).toBe(1);
  });
});

describe('ekstraksi metadata', () => {
  it('membaca tanggal format Indonesia dan menolak tanggal mustahil', () => {
    expect(findDate('pada 5 Agustus 2024')).toBe('2024-08-05');
    expect(findDate('03/04/2024')).toBe('2024-04-03');
    expect(findDate('31 Februari 2024')).toBeNull();
    expect(findDate('IMG 20240229')).toBe('2024-02-29');
  });

  it('tidak memakai tanggal di isi tabel sebagai tanggal dokumen', () => {
    expect(findDocumentDate('Bulan\tTanggal\nJanuari\t2026-01-25', true)).toBeNull();
    expect(findDocumentDate('Tanggal: 3 Februari 2026\n2026-01-25', true)).toBe('2026-02-03');
  });

  it('mendahulukan tanggal dokumen daripada tanggal rujukan', () => {
    expect(findDocumentDate('Merujuk surat 1 Januari 2020.\nTanggal: 7 Maret 2024')).toBe('2024-03-07');
    expect(findDocumentDate('Merujuk surat 1 Januari 2020.\nBandung, 9 Mei 2024')).toBe('2024-05-09');
  });

  it('membaca nomor dokumen berlabel maupun tanpa label', () => {
    expect(findDocumentNumber('Nomor : KEP.U/HK.101/2024 tentang')).toBe('KEP.U/HK.101/2024');
    expect(findDocumentNumber('surat ND.12/KU/V/2025 perihal')).toBe('ND.12/KU/V/2025');
    expect(findDocumentNumber('tanpa nomor sama sekali')).toBe('');
  });

  it('memperbaiki bulan Romawi yang salah dibaca OCR tanpa mengubah angka lain', () => {
    expect(repairOcrNumbers('Nomor: BA.114/)).202/111/2021')).toBe('Nomor: BA.114/JJ.202/III/2021');
    expect(repairOcrNumbers('Nomor: ND.111/SDM/X11/2026')).toBe('Nomor: ND.111/SDM/XII/2026');
    expect(repairOcrNumbers('Nomor: ND.5/111/ABC')).toBe('Nomor: ND.5/111/ABC');
  });

  it('mencatat asal tiap nilai', () => {
    const result = extractMetadata({
      fileName: 'scan001.pdf',
      text: 'NOTA DINAS\nNomor: ND.12/KU/V/2025\nPerihal: Permohonan data aset\nTanggal: 2 Mei 2025',
      fromOcr: true,
      format: 'pdf',
      properties: { title: 'Untitled' },
    });
    expect(result).toMatchObject({ title: 'Permohonan data aset', documentType: 'Nota Dinas', documentDate: '2025-05-02' });
    expect(result.provenance.title).toBe('ocr');
  });

  it('kembali ke nama file bila isi tidak terbaca', () => {
    const result = extractMetadata({ fileName: 'laporan_2024-03-01.dwg', text: '', fromOcr: false, format: 'lain', properties: {} });
    expect(result.provenance).toMatchObject({ title: 'nama_file', documentDate: 'nama_file' });
    expect(result.documentDate).toBe('2024-03-01');
  });
});

describe('saran klasifikasi', () => {
  it('memilih klasifikasi yang didukung beberapa kata kunci', () => {
    const suggestions = suggestClassifications('Laporan perawatan lokomotif', 'bogie diperiksa di balai yasa', DEFAULT_CLASSIFICATIONS);
    expect(confidentSuggestion(suggestions)).toBe('TS.01');
    expect(suggestions[0].matched).toContain('lokomotif');
  });

  it('tidak memaksakan saran tanpa bukti', () => {
    expect(confidentSuggestion(suggestClassifications('Catatan', 'tidak ada kata yang cocok', DEFAULT_CLASSIFICATIONS))).toBeNull();
  });
});

describe('retensi', () => {
  const invoice = DEFAULT_CLASSIFICATIONS.find((c) => c.code === 'KU.02')!;
  const record = makeRecord({ classificationCode: 'KU.02', documentDate: '2015-06-30', lifecycle: 'inaktif', verification: 'tervalidasi' });

  it('menangani 29 Februari', () => {
    expect(addYears('2024-02-29', 1)).toBe('2025-02-28');
    expect(addYears('2024-02-29', 4)).toBe('2028-02-29');
  });

  it('jatuh tempo tepat pada harinya, bukan sehari sebelumnya', () => {
    expect(computeRetention(record, invoice, '2025-06-29').due).toBe('berjalan');
    expect(computeRetention(record, invoice, '2025-06-30').due).toBe('usul_musnah');
  });

  it('meminta pemindahan ke inaktif sebelum penyusutan', () => {
    expect(computeRetention({ ...record, lifecycle: 'aktif' }, invoice, '2030-01-01').due).toBe('pindah_inaktif');
  });

  it('memakai tanggal pendaftaran bila tanggal dokumen kosong', () => {
    const undated = { ...record, documentDate: null, createdAt: '2020-01-01T00:00:00.000Z' };
    expect(computeRetention(undated, invoice, '2026-01-01').activeUntil).toBe('2021-01-01');
  });

  it('melindungi arsip vital, terjaga, ditahan, dan yang belum divalidasi', () => {
    const today = '2026-01-01';
    expect(disposalBlockers(record, invoice, today)).toEqual([]);
    expect(disposalBlockers({ ...record, vital: true }, invoice, today)).toHaveLength(1);
    expect(disposalBlockers({ ...record, safeguarded: true }, invoice, today)).toHaveLength(1);
    expect(disposalBlockers({ ...record, legalHold: { reason: 'x', by: 'u', at: today } }, invoice, today)).toHaveLength(1);
    expect(disposalBlockers({ ...record, verification: 'menunggu' }, invoice, today)).toHaveLength(1);
    expect(disposalBlockers(record, undefined, today)).toContain('Klasifikasi belum ditetapkan');
    expect(disposalBlockers(record, { ...invoice, action: 'permanen' }, today)).toHaveLength(1);
  });
});

describe('verifikasi dan validasi', () => {
  const now = '2026-01-01T00:00:00.000Z';
  const complete = makeRecord({});

  it('berjalan dari menunggu ke terverifikasi ke tervalidasi oleh dua orang', () => {
    const verified = transitionVerification(complete, 'verifikasi', USERS.arsiparis, '', now);
    expect(verified).toMatchObject({ verification: 'terverifikasi', verifiedBy: 'u-arsiparis' });
    expect(transitionVerification(verified, 'validasi', USERS.pimpinan, '', now).verification).toBe('tervalidasi');
    expect(() => transitionVerification({ ...verified, verifiedBy: 'u-pimpinan' }, 'validasi', USERS.pimpinan, '', now)).toThrow(/orang yang berbeda/);
  });

  it('menolak lompatan status dan metadata yang belum lengkap', () => {
    expect(() => transitionVerification(complete, 'validasi', USERS.pimpinan, '', now)).toThrow();
    expect(() => transitionVerification({ ...complete, classificationCode: null }, 'verifikasi', USERS.arsiparis, '', now)).toThrow(/Klasifikasi/);
  });

  it('mewajibkan alasan pengembalian dan menghapus pengesahan lama', () => {
    const verified = transitionVerification(complete, 'verifikasi', USERS.arsiparis, '', now);
    expect(() => transitionVerification(verified, 'kembalikan', USERS.pimpinan, ' ', now)).toThrow();
    const returned = transitionVerification(verified, 'kembalikan', USERS.pimpinan, 'Tanggal salah', now);
    expect(returned).toMatchObject({ verification: 'perbaikan', verifiedBy: null, verificationNote: 'Tanggal salah' });
    expect(transitionVerification(returned, 'ajukan_ulang', USERS.arsiparis, '', now).verification).toBe('menunggu');
  });

  it('membuka kembali pemeriksaan setelah arsip tervalidasi diubah', () => {
    const edited = reopenAfterEdit(makeRecord({ verification: 'tervalidasi', validatedBy: 'u-pimpinan' }));
    expect(edited).toMatchObject({ verification: 'menunggu', validatedBy: null });
  });
});

describe('hak akses', () => {
  it('membatasi menurut klasifikasi keamanan dan unit', () => {
    const own = { security: 'terbatas', unit: USERS.pengguna.unit } as const;
    expect(canView(USERS.pengguna, own)).toBe(true);
    expect(canView(USERS.pengguna, { ...own, unit: 'Keuangan' })).toBe(false);
    expect(canView(USERS.pengguna, { security: 'biasa', unit: 'Keuangan' })).toBe(true);
    expect(canView(USERS.arsiparis, { security: 'sangat_rahasia', unit: 'Keuangan' })).toBe(false);
  });

  it('memisahkan pengusul dan penyetuju lewat peran', () => {
    expect(can(USERS.arsiparis, 'retensi.setujui')).toBe(false);
    expect(can(USERS.auditor, 'arsip.ubah')).toBe(false);
  });
});

it('CSV menetralkan rumus dan mengutip pemisah', () => {
  expect(toCsv([['=1+1', 'a,b', 'c"d']])).toBe(`'=1+1,"a,b","c""d"`);
});
