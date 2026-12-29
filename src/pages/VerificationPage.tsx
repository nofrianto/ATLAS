import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { missingMetadata } from '../domain/workflow';
import { formatDate } from '../domain/format';
import type { ArchiveRecord, VerificationStatus } from '../domain/types';
import { service } from '../services';
import { useApp } from '../ui/app-state';
import { runBulk, type BulkResult } from '../ui/bulk';
import { BulkResultDialog } from '../ui/BulkResultDialog';
import { Button, EmptyState, PageHeader, Panel, Tabs } from '../ui/kit';
import { ReasonDialog, RecordLink } from '../ui/shared';

type Tab = Exclude<VerificationStatus, 'tervalidasi'>;
const EMPTY: Record<Tab, string> = {
  menunggu: 'Semua arsip sudah diperiksa',
  terverifikasi: 'Tidak ada arsip yang menunggu validasi',
  perbaikan: 'Tidak ada arsip yang perlu diperbaiki',
};

export function VerificationPage() {
  const { records, user, can, run, notify } = useApp();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') ?? 'menunggu') as Tab;
  const [returning, setReturning] = useState<ArchiveRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BulkResult | null>(null);
  const active = records.filter((r) => r.lifecycle !== 'musnah');
  const list = active.filter((r) => r.verification === tab).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const count = (status: Tab) => active.filter((r) => r.verification === status).length;

  const action = tab === 'menunggu' ? 'verifikasi' : tab === 'terverifikasi' ? 'validasi' : 'ajukan_ulang';
  const permitted = tab === 'menunggu' ? can('verifikasi') : tab === 'terverifikasi' ? can('validasi') : can('arsip.ubah');
  const verb = { verifikasi: 'Verifikasi', validasi: 'Validasi', ajukan_ulang: 'Ajukan ulang' }[action];
  const isEligible = (r: ArchiveRecord) =>
    tab === 'menunggu' ? missingMetadata(r).length === 0 : tab === 'terverifikasi' ? r.verifiedBy !== user.id : true;
  const eligible = list.filter(isEligible);

  const hint = (r: ArchiveRecord) => {
    if (tab === 'perbaikan') return r.verificationNote;
    if (tab === 'menunggu' && missingMetadata(r).length > 0) return `Belum lengkap: ${missingMetadata(r).join(', ')}`;
    if (tab === 'terverifikasi' && r.verifiedBy === user.id) return 'Anda pemeriksanya, perlu orang lain';
    return tab === 'menunggu' ? 'Metadata lengkap' : 'Siap divalidasi';
  };

  return (
    <>
      <PageHeader
        title="Verifikasi"
        description="Verifikasi memastikan metadata sesuai dokumen. Validasi mengesahkannya dan dilakukan orang yang berbeda."
        actions={
          permitted &&
          tab !== 'perbaikan' &&
          eligible.length > 1 && (
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const outcome = await runBulk(eligible, (r) => service.verify(user, r.id, action));
                setBusy(false);
                if (outcome.failures.length > 0) setResult(outcome);
                else notify(`${outcome.succeeded} arsip selesai diproses`);
              }}
            >
              {verb} {eligible.length} arsip yang memenuhi syarat
            </Button>
          )
        }
      />
      <Tabs
        label="Status verifikasi"
        value={tab}
        onChange={(id) => setParams(id === 'menunggu' ? {} : { tab: id }, { replace: true })}
        tabs={[
          { id: 'menunggu', label: 'Menunggu verifikasi', count: count('menunggu') },
          { id: 'terverifikasi', label: 'Menunggu validasi', count: count('terverifikasi') },
          { id: 'perbaikan', label: 'Perlu perbaikan', count: count('perbaikan') },
        ]}
      />
      <Panel flush>
        {list.length === 0 ? (
          <EmptyState title={EMPTY[tab]} />
        ) : (
          <table className="table-compact">
            <thead>
              <tr>
                <th>Arsip</th>
                <th className="hidden lg:table-cell">Unit kerja</th>
                <th className="hidden md:table-cell">Didaftarkan</th>
                <th className="hidden md:table-cell">Keterangan</th>
                {permitted && <th className="text-right">Tindakan</th>}
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id}>
                  <td className="w-full max-w-0">
                    <RecordLink record={r} />
                    <p className="truncate text-xs text-muted md:hidden">{hint(r)}</p>
                  </td>
                  <td className="hidden whitespace-nowrap lg:table-cell">{r.unit}</td>
                  <td className="hidden whitespace-nowrap tabular-nums md:table-cell">{formatDate(r.createdAt)}</td>
                  <td className="hidden min-w-52 md:table-cell">{hint(r)}</td>
                  {permitted && (
                    <td>
                      <div className="flex justify-end gap-2">
                        {tab !== 'perbaikan' && (
                          <Button size="sm" className="max-sm:hidden" onClick={() => setReturning(r)}>
                            Kembalikan
                          </Button>
                        )}
                        <Button size="sm" variant="primary" disabled={!isEligible(r)} onClick={() => void run(() => service.verify(user, r.id, action), `${r.id} selesai diproses`)}>
                          {verb}
                        </Button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
      {returning && (
        <ReasonDialog
          title="Kembalikan untuk perbaikan"
          description={returning.title}
          label="Yang perlu diperbaiki"
          required
          confirmLabel="Kembalikan"
          onClose={() => setReturning(null)}
          onConfirm={(note) => run(() => service.verify(user, returning.id, 'kembalikan', note), 'Arsip dikembalikan')}
        />
      )}
      {result && <BulkResultDialog result={result} onClose={() => setResult(null)} />}
    </>
  );
}
