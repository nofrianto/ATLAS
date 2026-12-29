import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { formatDate } from '../domain/format';
import { ACTION_LABEL } from '../domain/labels';
import { disposalBlockers, type RetentionDue } from '../domain/retention';
import type { ArchiveRecord, Classification, RetentionAction } from '../domain/types';
import { service } from '../services';
import { useApp } from '../ui/app-state';
import { Button, Dialog, EmptyState, Field, Notice, PageHeader, Panel, Status, Tabs } from '../ui/kit';
import { ReasonDialog, RecordLink, useRetention } from '../ui/shared';

type Tab = 'jatuh-tempo' | 'usulan' | 'dimusnahkan' | 'jadwal';
type Pending = { kind: 'usul' | 'permanen' | 'batal' | 'musnah'; record: ArchiveRecord };

const DUE_LABEL: Partial<Record<RetentionDue, string>> = {
  pindah_inaktif: 'Masa aktif berakhir',
  usul_musnah: 'Dapat diusulkan musnah',
  serah_permanen: 'Dapat ditetapkan permanen',
  nilai_kembali: 'Perlu dinilai kembali',
};

export function RetentionPage() {
  const { records, users, classifications, user, can, run, today } = useApp();
  const retention = useRetention();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') ?? 'jatuh-tempo') as Tab;
  const [pending, setPending] = useState<Pending | null>(null);
  const [editing, setEditing] = useState<Classification | null>(null);
  const nameOf = (id: string | null) => users.find((u) => u.id === id)?.name ?? 'Pengguna dihapus';

  const due = records
    .filter((r) => !r.disposal)
    .map((record) => ({ record, status: retention(record) }))
    .filter(({ status }) => DUE_LABEL[status.due])
    .sort((a, b) => (a.status.nextDate ?? '').localeCompare(b.status.nextDate ?? ''));
  const proposals = records.filter((r) => r.disposal && r.disposal.state !== 'dilaksanakan');
  const destroyed = records.filter((r) => r.lifecycle === 'musnah');
  const unscheduled = records.filter((r) => retention(r).due === 'tanpa_jadwal').length;
  const blockersOf = (r: ArchiveRecord) => disposalBlockers(r, classifications.find((c) => c.code === r.classificationCode), today);

  const dueAction = (record: ArchiveRecord, status: RetentionDue) => {
    if (status === 'pindah_inaktif') {
      return (
        can('retensi.usul') && (
          <Button size="sm" onClick={() => void run(() => service.moveToInactive(user, record.id), 'Arsip dipindahkan ke inaktif')}>
            Ke inaktif
          </Button>
        )
      );
    }
    return (
      <>
        {status !== 'serah_permanen' && can('retensi.usul') && (
          <Button size="sm" disabled={blockersOf(record).length > 0} onClick={() => setPending({ kind: 'usul', record })}>
            Usulkan musnah
          </Button>
        )}
        {status !== 'usul_musnah' && can('retensi.setujui') && (
          <Button size="sm" disabled={record.verification !== 'tervalidasi'} onClick={() => setPending({ kind: 'permanen', record })}>
            Jadikan permanen
          </Button>
        )}
      </>
    );
  };

  return (
    <>
      <PageHeader title="Retensi dan penyusutan" description="Masa retensi dihitung dari tanggal dokumen menurut klasifikasinya." />
      <Tabs
        label="Bagian retensi"
        value={tab}
        onChange={(id) => setParams(id === 'jatuh-tempo' ? {} : { tab: id }, { replace: true })}
        tabs={[
          { id: 'jatuh-tempo', label: 'Jatuh tempo', count: due.length },
          { id: 'usulan', label: 'Usulan pemusnahan', count: proposals.length },
          { id: 'dimusnahkan', label: 'Sudah dimusnahkan', count: destroyed.length },
          { id: 'jadwal', label: 'Jadwal retensi' },
        ]}
      />

      {tab === 'jatuh-tempo' && (
        <>
          {unscheduled > 0 && (
            <div className="mb-4">
              <Notice tone="warn">{unscheduled} arsip belum punya klasifikasi, sehingga retensinya belum bisa dihitung.</Notice>
            </div>
          )}
          <Panel flush>
            {due.length === 0 ? (
              <EmptyState title="Tidak ada arsip yang jatuh tempo" />
            ) : (
              <table className="table-compact">
                <thead>
                  <tr>
                    <th>Arsip</th>
                    <th className="hidden lg:table-cell">Klasifikasi</th>
                    <th className="hidden sm:table-cell">Jatuh tempo</th>
                    <th className="hidden md:table-cell">Langkah berikutnya</th>
                    <th><span className="sr-only">Tindakan</span></th>
                  </tr>
                </thead>
                <tbody>
                  {due.map(({ record, status }) => {
                    const blockers = status.due === 'pindah_inaktif' || status.due === 'serah_permanen' ? [] : blockersOf(record);
                    return (
                      <tr key={record.id}>
                        <td className="w-full max-w-0">
                          <RecordLink record={record} />
                          <p className="truncate text-xs text-muted md:hidden">{DUE_LABEL[status.due]}</p>
                        </td>
                        <td className="hidden whitespace-nowrap lg:table-cell">{record.classificationCode}</td>
                        <td className="hidden whitespace-nowrap tabular-nums sm:table-cell">{formatDate(status.nextDate)}</td>
                        <td className="hidden min-w-52 md:table-cell">
                          {DUE_LABEL[status.due]}
                          {blockers.length > 0 && <p className="text-xs text-warn-ink">Tertahan: {blockers.join(', ').toLowerCase()}</p>}
                        </td>
                        <td>
                          <div className="flex flex-wrap justify-end gap-2">{dueAction(record, status.due)}</div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Panel>
        </>
      )}

      {tab === 'usulan' && (
        <Panel flush>
          {proposals.length === 0 ? (
            <EmptyState title="Tidak ada usulan pemusnahan" />
          ) : (
            <table className="table-compact">
              <thead>
                <tr>
                  <th>Arsip</th>
                  <th className="hidden lg:table-cell">Pengusul</th>
                  <th className="hidden sm:table-cell">Status</th>
                  <th><span className="sr-only">Tindakan</span></th>
                </tr>
              </thead>
              <tbody>
                {proposals.map((r) => {
                  const approved = r.disposal!.state === 'disetujui';
                  const own = r.disposal!.proposedBy === user.id;
                  return (
                    <tr key={r.id}>
                      <td className="w-full max-w-0">
                        <RecordLink record={r} />
                        <p className="truncate text-xs text-muted">{r.disposal!.reason}</p>
                      </td>
                      <td className="hidden whitespace-nowrap lg:table-cell">
                        {nameOf(r.disposal!.proposedBy)}
                        <p className="text-xs text-muted">{formatDate(r.disposal!.proposedAt)}</p>
                      </td>
                      <td className="hidden sm:table-cell">
                        <Status tone={approved ? 'info' : 'warn'}>{approved ? 'Disetujui, belum dimusnahkan' : 'Menunggu persetujuan'}</Status>
                      </td>
                      <td>
                        <div className="flex flex-wrap justify-end gap-2">
                          {(can('retensi.setujui') || can('retensi.usul')) && (
                            <Button size="sm" onClick={() => setPending({ kind: 'batal', record: r })}>
                              Batalkan
                            </Button>
                          )}
                          {can('retensi.setujui') &&
                            (approved ? (
                              <Button size="sm" variant="danger" onClick={() => setPending({ kind: 'musnah', record: r })}>
                                Musnahkan
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="primary"
                                disabled={own}
                                title={own ? 'Persetujuan harus diberikan orang lain' : undefined}
                                onClick={() => void run(() => service.approveDisposal(user, r.id), 'Pemusnahan disetujui')}
                              >
                                Setujui
                              </Button>
                            ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Panel>
      )}

      {tab === 'dimusnahkan' && (
        <Panel flush>
          {destroyed.length === 0 ? (
            <EmptyState title="Belum ada arsip yang dimusnahkan">Metadata dan nomor berita acaranya akan tetap tercatat di sini.</EmptyState>
          ) : (
            <table className="table-compact">
              <thead>
                <tr>
                  <th>Arsip</th>
                  <th>Berita acara</th>
                  <th className="hidden sm:table-cell">Dimusnahkan</th>
                  <th className="hidden md:table-cell">Pelaksana</th>
                </tr>
              </thead>
              <tbody>
                {destroyed.map((r) => (
                  <tr key={r.id}>
                    <td className="w-full max-w-0">
                      <RecordLink record={r} />
                    </td>
                    <td className="whitespace-nowrap tabular-nums">{r.disposal?.reportNumber}</td>
                    <td className="hidden whitespace-nowrap sm:table-cell">{formatDate(r.disposal?.executedAt)}</td>
                    <td className="hidden whitespace-nowrap md:table-cell">{nameOf(r.disposal?.executedBy ?? null)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      )}

      {tab === 'jadwal' && (
        <>
          <div className="mb-4">
            <Notice>Klasifikasi dan masa retensi ini contoh awal, bukan jadwal retensi resmi. Sesuaikan sebelum dipakai untuk arsip sebenarnya.</Notice>
          </div>
          <Panel flush>
            <table className="table-compact">
              <thead>
                <tr>
                  <th>Kode</th>
                  <th>Klasifikasi</th>
                  <th className="text-right">Aktif</th>
                  <th className="text-right">Inaktif</th>
                  <th>Nasib akhir</th>
                  {can('retensi.jadwal') && <th><span className="sr-only">Tindakan</span></th>}
                </tr>
              </thead>
              <tbody>
                {classifications.map((c) => (
                  <tr key={c.code}>
                    <td className="font-medium whitespace-nowrap">{c.code}</td>
                    <td className="w-full min-w-40">{c.name}</td>
                    <td className="text-right whitespace-nowrap tabular-nums">{c.activeYears} th</td>
                    <td className="text-right whitespace-nowrap tabular-nums">{c.inactiveYears} th</td>
                    <td className="whitespace-nowrap">{ACTION_LABEL[c.action]}</td>
                    {can('retensi.jadwal') && (
                      <td className="text-right">
                        <Button size="sm" onClick={() => setEditing(c)} aria-label={`Ubah retensi ${c.code}`}>
                          Ubah
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </>
      )}

      {pending && <PendingDialog pending={pending} onClose={() => setPending(null)} />}
      {editing && <ScheduleDialog initial={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function PendingDialog({ pending: { kind, record }, onClose }: { pending: Pending; onClose: () => void }) {
  const { user, run } = useApp();
  switch (kind) {
    case 'usul':
      return (
        <ReasonDialog
          title="Usulkan pemusnahan"
          description={`${record.title}. Usulan perlu disetujui orang lain sebelum arsip dimusnahkan.`}
          confirmLabel="Usulkan"
          onClose={onClose}
          onConfirm={(reason) => run(() => service.proposeDisposal(user, record.id, reason), 'Usulan pemusnahan dibuat')}
        />
      );
    case 'permanen':
      return (
        <ReasonDialog
          title="Jadikan arsip permanen"
          description={`${record.title}. Arsip permanen tidak bisa dimusnahkan.`}
          label="Pertimbangan"
          confirmLabel="Jadikan permanen"
          onClose={onClose}
          onConfirm={(reason) => run(() => service.makePermanent(user, record.id, reason), 'Arsip ditetapkan permanen')}
        />
      );
    case 'batal':
      return (
        <ReasonDialog
          title="Batalkan usulan pemusnahan"
          description={record.title}
          confirmLabel="Batalkan usulan"
          onClose={onClose}
          onConfirm={(reason) => run(() => service.cancelDisposal(user, record.id, reason), 'Usulan dibatalkan')}
        />
      );
    case 'musnah':
      return (
        <ReasonDialog
          title="Musnahkan arsip"
          description={`${record.title}. ${record.files.length} file dihapus permanen dari penyimpanan ini dan tidak bisa dikembalikan. ${record.physical ? 'Pastikan berkas fisiknya juga dimusnahkan. ' : ''}Metadata dan riwayat tetap disimpan.`}
          label={null}
          danger
          confirmText={record.id}
          confirmLabel="Musnahkan permanen"
          onClose={onClose}
          onConfirm={() => run(() => service.executeDisposal(user, record.id), 'Arsip dimusnahkan, berita acara dicatat')}
        />
      );
  }
}

function ScheduleDialog({ initial, onClose }: { initial: Classification; onClose: () => void }) {
  const { user, run } = useApp();
  const [value, setValue] = useState(initial);
  const years = (key: 'activeYears' | 'inactiveYears', label: string) => (
    <Field label={label}>
      <input type="number" min={0} max={100} className="control" value={value[key]} onChange={(e) => setValue({ ...value, [key]: Number(e.target.value) })} />
    </Field>
  );
  return (
    <Dialog
      title={`Retensi ${initial.code} ${initial.name}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button
            variant="primary"
            onClick={async () =>
              (await run(() => service.saveRetention(user, value.code, value.activeYears, value.inactiveYears, value.action), 'Jadwal retensi disimpan')) &&
              onClose()
            }
          >
            Simpan
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-3">
        {years('activeYears', 'Masa aktif (tahun)')}
        {years('inactiveYears', 'Masa inaktif (tahun)')}
        <Field label="Nasib akhir">
          <select className="control" value={value.action} onChange={(e) => setValue({ ...value, action: e.target.value as RetentionAction })}>
            {Object.entries(ACTION_LABEL).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <p className="mt-3 text-[13px] text-muted">Berlaku langsung untuk semua arsip dengan klasifikasi ini.</p>
    </Dialog>
  );
}
