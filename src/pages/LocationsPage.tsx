import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { formatDate } from '../domain/format';
import { locationPath } from '../domain/record';
import type { StorageLocation } from '../domain/types';
import { newUuid } from '../domain/uuid';
import { service } from '../services';
import { useApp } from '../ui/app-state';
import { Button, Dialog, EmptyState, Field, IconButton, PageHeader, Panel, ProgressBar, SampleTag, Status, Tabs } from '../ui/kit';
import { ReasonDialog, RecordLink } from '../ui/shared';

export function LocationsPage() {
  const { records, locations, user, can, run, today } = useApp();
  const [params, setParams] = useSearchParams();
  const view = params.get('tampil') === 'pinjaman' ? 'pinjaman' : 'lokasi';
  const [editing, setEditing] = useState<StorageLocation | null>(null);
  const [deleting, setDeleting] = useState<StorageLocation | null>(null);
  const editable = can('lokasi.kelola');

  const physical = records.filter((r) => r.physical && r.lifecycle !== 'musnah');
  const loans = physical.filter((r) => r.physical?.loan).sort((a, b) => a.physical!.loan!.due.localeCompare(b.physical!.loan!.due));
  const unplaced = physical.filter((r) => !r.physical?.locationId);
  const sorted = [...locations].sort((a, b) => a.code.localeCompare(b.code));
  const buildings = Map.groupBy(sorted, (l) => l.building);
  const wanted = params.get('boks');
  const showUnplaced = wanted === 'belum' && unplaced.length > 0;
  const selected = showUnplaced ? undefined : (sorted.find((l) => l.id === wanted) ?? sorted[0]);
  const contents = showUnplaced ? unplaced : physical.filter((r) => selected && r.physical?.locationId === selected.id);

  const blank = (): StorageLocation => ({ id: newUuid(), code: '', building: '', room: '', rack: '', box: '', capacity: 10, note: '', sample: false });

  return (
    <>
      <PageHeader
        title="Lokasi fisik"
        description="Berkas fisik memakai nomor identitas yang sama dengan file digitalnya."
        actions={
          editable && (
            <Button variant="primary" icon={Plus} onClick={() => setEditing(blank())}>
              Tambah lokasi
            </Button>
          )
        }
      />
      <Tabs
        label="Tampilan"
        value={view}
        onChange={(id) => setParams(id === 'lokasi' ? {} : { tampil: id }, { replace: true })}
        tabs={[
          { id: 'lokasi', label: 'Boks', count: locations.length },
          { id: 'pinjaman', label: 'Pinjaman', count: loans.length },
        ]}
      />

      {view === 'pinjaman' ? (
        <Panel flush>
          {loans.length === 0 ? (
            <EmptyState title="Tidak ada arsip yang dipinjam">Catat peminjaman dari rincian arsip.</EmptyState>
          ) : (
            <table className="table-compact">
              <thead>
                <tr>
                  <th>Arsip</th>
                  <th className="hidden md:table-cell">Peminjam</th>
                  <th>Batas kembali</th>
                  {editable && <th><span className="sr-only">Tindakan</span></th>}
                </tr>
              </thead>
              <tbody>
                {loans.map((r) => {
                  const loan = r.physical!.loan!;
                  return (
                    <tr key={r.id}>
                      <td className="w-full max-w-0">
                        <RecordLink record={r} />
                        <p className="truncate text-xs text-muted md:hidden">{loan.borrower}</p>
                      </td>
                      <td className="hidden whitespace-nowrap md:table-cell">{loan.borrower}</td>
                      <td className="whitespace-nowrap">
                        <Status tone={loan.due < today ? 'danger' : 'neutral'}>
                          {formatDate(loan.due)}
                          {loan.due < today && ', terlambat'}
                        </Status>
                      </td>
                      {editable && (
                        <td className="text-right">
                          <Button size="sm" onClick={() => void run(() => service.returnLoan(user, r.id), 'Pengembalian dicatat')}>
                            Kembali
                          </Button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Panel>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
          <Panel flush>
            {locations.length === 0 && <EmptyState title="Belum ada lokasi">Tambahkan gedung, rak, dan boks penyimpanan.</EmptyState>}
            {unplaced.length > 0 && (
              <button
                type="button"
                aria-pressed={showUnplaced}
                onClick={() => setParams({ boks: 'belum' }, { replace: true })}
                className={`flex w-full items-center justify-between border-b px-4 py-3 text-left outline-offset-[-3px] ${showUnplaced ? 'bg-tint' : 'hover:bg-surface-2'}`}
              >
                <Status tone="warn">Belum ditempatkan</Status>
                <span className="tabular-nums">{unplaced.length}</span>
              </button>
            )}
            {[...buildings].map(([building, boxes]) => (
              <div key={building} className="border-b last:border-b-0">
                <h2 className="px-4 pt-3 pb-1.5 text-[13px] font-semibold">{building}</h2>
                <ul className="pb-2">
                  {boxes.map((l) => {
                    const used = physical.filter((r) => r.physical?.locationId === l.id).length;
                    return (
                      <li key={l.id}>
                        <button
                          type="button"
                          aria-pressed={l.id === selected?.id}
                          onClick={() => setParams({ boks: l.id }, { replace: true })}
                          className={`w-full px-4 py-2 text-left outline-offset-[-3px] ${l.id === selected?.id ? 'bg-tint' : 'hover:bg-surface-2'}`}
                        >
                          <span className="flex justify-between gap-2 text-[13px]">
                            <span className="font-medium tabular-nums">{l.code}</span>
                            <span className="text-muted tabular-nums">
                              {used} / {l.capacity}
                            </span>
                          </span>
                          <span className="mt-1.5 block">
                            <ProgressBar value={Math.min(1, used / l.capacity)} label={`Isi ${l.code}`} />
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </Panel>

          {(selected || showUnplaced) && (
            <Panel
              flush
              title={
                selected ? (
                  <span className="flex items-center gap-2">
                    {selected.code} {selected.sample && <SampleTag />}
                  </span>
                ) : (
                  'Belum ditempatkan'
                )
              }
              action={
                selected &&
                editable && (
                  <span className="flex">
                    <IconButton icon={Pencil} label={`Ubah ${selected.code}`} onClick={() => setEditing(selected)} />
                    <IconButton icon={Trash2} label={`Hapus ${selected.code}`} onClick={() => setDeleting(selected)} />
                  </span>
                )
              }
            >
              {selected && (
                <p className="border-b px-4 py-2.5 text-[13px] text-muted">
                  {locationPath(selected)}
                  {selected.note && `. ${selected.note}`}
                </p>
              )}
              {contents.length === 0 ? (
                <EmptyState title="Boks ini kosong">Tempatkan arsip dari rincian arsip atau lewat tindakan massal di daftar arsip.</EmptyState>
              ) : (
                <table className="table-compact">
                  <tbody>
                    {contents.map((r) => (
                      <tr key={r.id}>
                        <td className="w-full max-w-0">
                          <RecordLink record={r} />
                        </td>
                        <td className="hidden whitespace-nowrap text-muted sm:table-cell">{r.files.length > 0 ? 'Ada file digital' : 'Fisik saja'}</td>
                        <td className="whitespace-nowrap">
                          {r.physical?.loan ? <Status tone="warn">Dipinjam</Status> : <Status tone="ok">Di tempat</Status>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Panel>
          )}
        </div>
      )}

      {editing && (
        <LocationForm
          initial={editing}
          onClose={() => setEditing(null)}
          onSave={async (location) => {
            const done = await run(() => service.saveLocation(user, location), 'Lokasi disimpan');
            if (done) setParams({ boks: location.id }, { replace: true });
            return done;
          }}
        />
      )}
      {deleting && (
        <ReasonDialog
          title={`Hapus ${deleting.code}?`}
          description="Lokasi hanya bisa dihapus bila tidak berisi arsip."
          label={null}
          danger
          confirmLabel="Hapus lokasi"
          onClose={() => setDeleting(null)}
          onConfirm={() => run(() => service.deleteLocation(user, deleting), 'Lokasi dihapus')}
        />
      )}
    </>
  );
}

function LocationForm({ initial, onSave, onClose }: { initial: StorageLocation; onSave: (l: StorageLocation) => Promise<boolean>; onClose: () => void }) {
  const [value, setValue] = useState(initial);
  const input = (key: 'code' | 'building' | 'room' | 'rack' | 'box' | 'note', label: string, required = false) => (
    <Field label={label} required={required}>
      <input className="control" value={value[key]} onChange={(e) => setValue({ ...value, [key]: e.target.value })} />
    </Field>
  );
  return (
    <Dialog
      title={initial.code ? `Ubah ${initial.code}` : 'Tambah lokasi'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button
            variant="primary"
            disabled={!value.code.trim() || !value.building.trim() || !value.rack.trim() || !value.box.trim()}
            onClick={async () => (await onSave(value)) && onClose()}
          >
            Simpan
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {input('code', 'Kode lokasi', true)}
        {input('building', 'Gedung', true)}
        {input('room', 'Ruang')}
        {input('rack', 'Rak', true)}
        {input('box', 'Boks', true)}
        <Field label="Kapasitas berkas">
          <input
            type="number"
            min={1}
            className="control"
            value={value.capacity}
            onChange={(e) => setValue({ ...value, capacity: Number(e.target.value) })}
          />
        </Field>
        <div className="sm:col-span-2">{input('note', 'Catatan')}</div>
      </div>
    </Dialog>
  );
}
