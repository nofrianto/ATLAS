import { useEffect, useState } from 'react';
import { store } from '../data';
import { createSampleData } from '../data/sample';
import { formatBytes, formatNumber } from '../domain/format';
import { service } from '../services';
import { useApp } from '../ui/app-state';
import { Button, DescriptionList, PageHeader, Panel } from '../ui/kit';
import { ReasonDialog } from '../ui/shared';

export function SettingsPage() {
  const { records, hasSample, can, run, user, dark, toggleDark } = useApp();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [storage, setStorage] = useState<{ usage: number; quota: number; persisted: boolean } | null>(null);
  const samples = records.filter((r) => r.sample).length;

  useEffect(() => {
    let active = true;
    void (async () => {
      const estimate = await navigator.storage?.estimate?.();
      const persisted = (await navigator.storage?.persisted?.()) ?? false;
      if (active && estimate) setStorage({ usage: estimate.usage ?? 0, quota: estimate.quota ?? 0, persisted });
    })();
    return () => {
      active = false;
    };
  }, [records]);

  return (
    <>
      <PageHeader title="Pengaturan" />
      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        <Panel title="Data contoh">
          <p>
            {hasSample
              ? `${formatNumber(samples)} arsip bertanda “Data contoh” tersedia untuk mencoba alur kerja. Isinya fiktif.`
              : 'Tidak ada data contoh. Semua arsip di sini Anda daftarkan sendiri.'}
          </p>
          {can('sistem.kelola') ? (
            <div className="mt-4">
              {hasSample ? (
                <Button variant="danger" onClick={() => setConfirming(true)}>
                  Hapus data contoh
                </Button>
              ) : (
                <Button
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    await run(async () => {
                      await store.loadSampleData(await createSampleData(store));
                      await service.log(user, { action: 'Memuat data contoh', targetType: 'sistem', targetId: 'data-contoh', summary: 'Data contoh dimuat ulang' });
                    }, 'Data contoh dimuat');
                    setBusy(false);
                  }}
                >
                  Muat data contoh
                </Button>
              )}
            </div>
          ) : (
            <p className="mt-3 text-[13px] text-muted">Hanya administrator yang bisa mengelola data contoh.</p>
          )}
        </Panel>

        <Panel title="Penyimpanan browser">
          <DescriptionList
            items={[
              ['Terpakai', storage ? `${formatBytes(storage.usage)} dari sekitar ${formatBytes(storage.quota)}` : 'Tidak diketahui'],
              ['Perlindungan', storage?.persisted ? 'Browser tidak akan menghapus data otomatis' : 'Browser bisa menghapus data saat ruang habis'],
            ]}
          />
          <p className="mt-3 text-[13px] text-muted">
            Arsip, file, dan jejak audit hanya ada di browser ini. Menghapus data situs akan menghapus semuanya, jadi jangan jadikan ini
            satu-satunya salinan.
          </p>
          {storage && !storage.persisted && (
            <Button
              className="mt-3"
              onClick={() =>
                void run(async () => {
                  const granted = await navigator.storage.persist();
                  if (!granted) throw new Error('Browser menolak permintaan ini. Coba lagi setelah situs lebih sering dipakai.');
                  setStorage({ ...storage, persisted: true });
                }, 'Penyimpanan dilindungi')
              }
            >
              Minta perlindungan
            </Button>
          )}
        </Panel>

        <Panel title="Tampilan">
          <label className="flex items-center gap-2.5">
            <input type="checkbox" className="size-4 accent-primary" checked={dark} onChange={toggleDark} />
            Mode gelap
          </label>
        </Panel>

        <Panel title="Pemrosesan dokumen">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>OCR Indonesia dan Inggris berjalan di perangkat ini dengan Tesseract.</li>
            <li>Saran klasifikasi memakai kecocokan kata kunci, bukan model AI.</li>
            <li>Pencarian mencakup metadata dan isi dokumen yang terbaca.</li>
            <li>Belum ada integrasi dengan aplikasi perusahaan lain.</li>
          </ul>
        </Panel>
      </div>
      {confirming && (
        <ReasonDialog
          title="Hapus data contoh?"
          description={`Semua arsip contoh beserta file, lokasi, dan riwayat contohnya dihapus. Arsip yang Anda daftarkan sendiri tidak terpengaruh.`}
          label={null}
          danger
          confirmLabel="Hapus data contoh"
          onClose={() => setConfirming(false)}
          onConfirm={() => run(() => service.clearSampleData(user), 'Data contoh dihapus')}
        />
      )}
    </>
  );
}
