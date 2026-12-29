import { beforeEach, describe, expect, it } from 'vitest';
import { DexieStore } from '../data/dexieStore';
import { createSampleData } from '../data/sample';
import { isValidArchiveId } from '../domain/archiveId';
import { findBrokenEntry } from '../domain/audit';
import { DEFAULT_CLASSIFICATIONS } from '../domain/classification';
import { makeRecord, USERS } from '../domain/fixtures';
import type { IntakeItem } from '../domain/types';
import { sha256Hex } from '../intake/hash';
import { ArchiveService } from './archive';

let store: DexieStore;
let service: ArchiveService;
let counter = 0;

async function queued(content: string, patch: Partial<IntakeItem> = {}) {
  const bytes = new TextEncoder().encode(content);
  const blob = new Blob([bytes]);
  const { title, documentNumber, documentType, documentDate, creator, unit, description, classificationCode, security, tags } = makeRecord({});
  const item: IntakeItem = {
    id: `file-${++counter}`,
    name: 'uji.txt',
    path: 'uji.txt',
    size: bytes.length,
    mime: 'text/plain',
    addedAt: '',
    source: 'unggah',
    sourceApp: '',
    locationId: null,
    ocrPageLimit: 5,
    stage: 'siap',
    progress: 1,
    detail: '',
    error: null,
    warnings: [],
    format: 'teks',
    sha256: await sha256Hex(bytes.buffer as ArrayBuffer),
    pages: null,
    text: content,
    textMethod: 'teks',
    ocrConfidence: null,
    minhash: [],
    imageHash: null,
    meta: { title, documentNumber, documentType, documentDate, creator, unit, description, classificationCode, security, tags },
    provenance: {},
    suggestions: [],
    matches: [],
    decision: null,
    attachTo: null,
    recordId: null,
    ...patch,
  };
  await store.addIntake(item, blob);
  return { item, blob };
}

const register = async (content: string, patch?: Partial<IntakeItem>) => {
  const { item, blob } = await queued(content, patch);
  return service.registerIntake(USERS.arsiparis, item, blob);
};

beforeEach(async () => {
  store = new DexieStore(`uji-${++counter}`);
  service = new ArchiveService(store);
  await store.initialize(DEFAULT_CLASSIFICATIONS, Object.values(USERS));
});

describe('pendaftaran', () => {
  it('memberi nomor unik walau pendaftaran berjalan bersamaan', async () => {
    const ids = await Promise.all(Array.from({ length: 12 }, (_, i) => register(`isi ${i}`)));
    expect(new Set(ids).size).toBe(12);
    expect(ids.every(isValidArchiveId)).toBe(true);
  });

  it('menolak file identik sampai pengguna memutuskan', async () => {
    const first = await register('sama');
    await expect(register('sama')).rejects.toThrow(/sudah terdaftar/);
    const copy = await register('sama', { decision: 'baru' });
    expect((await store.getRecord(copy))?.relatedIds).toContain(first);
  });

  it('melampirkan pindaian ke identitas arsip fisik yang sudah ada', async () => {
    const id = await service.registerPhysical(USERS.arsiparis, makeRecord({}), { locationId: null, quantity: '1', condition: 'baik', loan: null });
    await service.verify(USERS.arsiparis, id, 'verifikasi');
    expect(await register('pindaian', { decision: 'lampirkan', attachTo: id })).toBe(id);
    const record = await store.getRecord(id);
    expect(record?.files).toHaveLength(1);
    expect(record?.verification).toBe('menunggu');
    expect(await store.listRecords()).toHaveLength(1);
  });

  it('tidak mendaftarkan antrean yang sama dua kali', async () => {
    const { item, blob } = await queued('sekali');
    await service.registerIntake(USERS.arsiparis, item, blob);
    await expect(service.registerIntake(USERS.arsiparis, { ...item, decision: 'baru' }, blob)).rejects.toThrow(/tab lain/);
    expect(await store.listRecords()).toHaveLength(1);
  });

  it('ditolak untuk peran tanpa izin', async () => {
    const { item, blob } = await queued('x');
    await expect(service.registerIntake(USERS.auditor, item, blob)).rejects.toThrow(/izin/);
  });
});

describe('perubahan dan audit', () => {
  it('menolak menimpa perubahan orang lain', async () => {
    const id = await register('a');
    const opened = (await store.getRecord(id))!;
    await service.updateMetadata(USERS.admin, id, opened.version, { ...opened, title: 'Pertama' });
    await expect(service.updateMetadata(USERS.arsiparis, id, opened.version, { ...opened, title: 'Kedua' })).rejects.toThrow(/sudah diubah/);
    expect((await store.getRecord(id))?.title).toBe('Pertama');
  });

  it('mencatat perubahan dan mendeteksi entri audit yang dimanipulasi', async () => {
    const id = await register('b');
    const record = (await store.getRecord(id))!;
    await service.updateMetadata(USERS.arsiparis, id, record.version, { ...record, title: 'Judul baru' });
    const entries = await store.listAudit();
    expect(entries.map((e) => e.action)).toEqual(['Mendaftarkan arsip', 'Mengubah metadata']);
    expect(entries[1].changes).toEqual([{ field: 'Judul', from: 'Laporan uji', to: 'Judul baru' }]);
    expect(findBrokenEntry(entries)).toBeNull();
    expect(findBrokenEntry([{ ...entries[0], userName: 'Orang lain' }, entries[1]])).toBe(entries[0].seq);
    expect(findBrokenEntry(entries.slice(1))).toBe(entries[1].seq);
  });

  it('tidak menulis audit bila tindakannya gagal', async () => {
    const id = await register('c');
    const before = (await store.listAudit()).length;
    await expect(service.verify(USERS.pimpinan, id, 'validasi')).rejects.toThrow();
    expect(await store.listAudit()).toHaveLength(before);
  });
});

describe('pemusnahan', () => {
  it('perlu dua orang, menghapus file, dan menyimpan metadata', async () => {
    const meta = { ...makeRecord({}), classificationCode: 'KU.02', documentDate: '2010-01-01' };
    const id = await register('lama', { meta });
    await service.verify(USERS.arsiparis, id, 'verifikasi');
    await service.verify(USERS.pimpinan, id, 'validasi');
    await expect(service.proposeDisposal(USERS.arsiparis, id, '')).rejects.toThrow(/masih aktif/);
    await service.moveToInactive(USERS.arsiparis, id);

    await service.proposeDisposal(USERS.admin, id, '');
    await expect(service.approveDisposal(USERS.admin, id)).rejects.toThrow(/orang yang berbeda/);
    await expect(service.executeDisposal(USERS.pimpinan, id)).rejects.toThrow(/belum disetujui/);
    await service.approveDisposal(USERS.pimpinan, id);

    // Perlindungan yang ditambahkan setelah persetujuan tetap menghentikan pemusnahan.
    await service.setHold(USERS.pimpinan, id, 'Perkara berjalan');
    await expect(service.executeDisposal(USERS.pimpinan, id)).rejects.toThrow(/penahanan/);
    await service.setHold(USERS.pimpinan, id, null);

    const fileId = (await store.getRecord(id))!.files[0].id;
    expect(await service.executeDisposal(USERS.pimpinan, id)).toMatch(/^BAP-\d{4}-0001$/);
    expect(await store.getFile(fileId)).toBeUndefined();
    expect(await store.getText(fileId)).toBe('');
    expect(await store.getRecord(id)).toMatchObject({ lifecycle: 'musnah', title: 'Laporan uji' });
  });
});

describe('data contoh', () => {
  it('bisa dihapus tanpa menyentuh arsip pengguna atau merusak rantai audit', async () => {
    await store.loadSampleData(await createSampleData(store));
    const location = (await store.listLocations())[0];
    const own = await register('milik saya', { locationId: location.id });
    const sample = (await store.listRecords()).find((r) => r.sample && r.verification === 'menunggu' && r.classificationCode)!;
    await service.verify(USERS.arsiparis, sample.id, 'verifikasi').catch(() => {});

    await service.clearSampleData(USERS.admin);

    expect((await store.listRecords()).map((r) => r.id)).toEqual([own]);
    expect((await store.listLocations()).map((l) => l.id)).toEqual([location.id]);
    expect(await store.listTexts()).toHaveLength(1);
    const audit = await store.listAudit();
    expect(audit.some((e) => e.sample)).toBe(false);
    expect(findBrokenEntry(audit)).toBeNull();
  });
});
