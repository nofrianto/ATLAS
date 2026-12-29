import { Check, Download, Pencil } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { store } from '../data';
import { canTransition, missingMetadata } from '../domain/workflow';
import { titleSimilarity, minhashSimilarity } from '../domain/duplicates';
import { formatBytes, formatDate, formatDateTime } from '../domain/format';
import { ACTION_LABEL, FORMAT_LABEL, MEDIUM_LABEL, SECURITY_LABEL, SOURCE_LABEL, TEXT_METHOD_LABEL } from '../domain/labels';
import { locationPath, mediumOf } from '../domain/record';
import { disposalBlockers } from '../domain/retention';
import type { ArchiveRecord, DraftMetadata } from '../domain/types';
import { service } from '../services';
import { useApp, useAudit } from '../ui/app-state';
import { saveBlob } from '../ui/bulk';
import { FilePreview } from '../ui/FilePreview';
import { Button, DescriptionList, Dialog, EmptyState, Field, LifecycleBadge, Notice, PageHeader, Panel, SampleTag, Status, VerificationBadge } from '../ui/kit';
import { MetadataForm } from '../ui/MetadataForm';
import { LocationSelect, ReasonDialog, useRetention } from '../ui/shared';

type OpenDialog = 'ubah' | 'kembalikan' | 'lokasi' | 'pinjam' | 'tahan' | 'musnah' | null;

export function RecordPage() {
  const { id = '' } = useParams();
  const { records, hiddenIds, user } = useApp();
  const record = records.find((r) => r.id === id);
  const sensitive = record && record.security !== 'biasa';

  useEffect(() => {
    // Akses ke arsip berklasifikasi dicatat walau tidak mengubah apa pun.
    if (hiddenIds.has(id)) {
      void service.log(user, { action: 'Akses ditolak', targetType: 'arsip', targetId: id, summary: 'Di luar izin pengguna' });
    } else if (sensitive) {
      void service.log(user, { action: 'Membuka arsip', targetType: 'arsip', targetId: id, summary: 'Arsip dengan klasifikasi keamanan' });
    }
    // Perubahan data lain pada arsip yang sama bukan pembukaan baru.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, user.id, sensitive]);

  if (!record) {
    const hidden = hiddenIds.has(id);
    return (
      <>
        <PageHeader title={hidden ? 'Akses terbatas' : 'Arsip tidak ditemukan'} />
        <EmptyState title={hidden ? 'Peran Anda tidak boleh membuka arsip ini' : `Tidak ada arsip dengan nomor ${id}`}>
          <Link to="/arsip" className="text-link hover:underline">
            Buka daftar arsip
          </Link>
        </EmptyState>
      </>
    );
  }
  return <RecordDetail key={record.id} record={record} />;
}

function RecordDetail({ record }: { record: ArchiveRecord }) {
  const { user, users, can, run, classifications, locations } = useApp();
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const close = () => setDialog(null);
  const destroyed = record.lifecycle === 'musnah';
  const nameOf = (userId: string | null) => users.find((u) => u.id === userId)?.name ?? 'Pengguna dihapus';
  const classification = classifications.find((c) => c.code === record.classificationCode);

  return (
    <>
      <PageHeader
        title={record.title}
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] tabular-nums">
            <span className="font-medium text-ink">{record.id}</span>
            <VerificationBadge status={record.verification} />
            <LifecycleBadge stage={record.lifecycle} />
            <span>{MEDIUM_LABEL[mediumOf(record)]}</span>
            {record.sample && <SampleTag />}
          </span>
        }
        actions={
          can('arsip.ubah') &&
          !destroyed && (
            <Button icon={Pencil} onClick={() => setDialog('ubah')}>
              Ubah metadata
            </Button>
          )
        }
      />

      {destroyed && record.disposal && (
        <div className="mb-5">
          <Notice tone="danger">
            Dimusnahkan {formatDateTime(record.disposal.executedAt)} oleh {nameOf(record.disposal.executedBy)}, berita acara{' '}
            {record.disposal.reportNumber}. File sudah dihapus. Metadata dan riwayat disimpan sebagai bukti.
          </Notice>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px] xl:items-start">
        <div className="min-w-0 space-y-5">
          <Files record={record} />
          <History id={record.id} />
        </div>

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-1">
          <Verification record={record} nameOf={nameOf} onReturn={() => setDialog('kembalikan')} />

          <Panel title="Metadata">
            <DescriptionList
              items={[
                ['Nomor dokumen', record.documentNumber],
                ['Jenis', record.documentType],
                ['Tanggal dokumen', formatDate(record.documentDate)],
                ['Pencipta', record.creator],
                ['Unit kerja', record.unit],
                ['Klasifikasi', classification ? `${classification.code} ${classification.name}` : record.classificationCode],
                ['Keamanan', SECURITY_LABEL[record.security]],
                ['Sumber', record.sourceApp ? `${SOURCE_LABEL[record.source]} (${record.sourceApp})` : SOURCE_LABEL[record.source]],
                ['Tag', record.tags.join(', ')],
                ['Uraian', record.description],
                ['Didaftarkan', `${formatDateTime(record.createdAt)} oleh ${nameOf(record.createdBy)}`],
              ]}
            />
          </Panel>

          <Physical record={record} onMove={() => setDialog('lokasi')} onLend={() => setDialog('pinjam')} />
          <Retention record={record} nameOf={nameOf} onHold={() => setDialog('tahan')} onPropose={() => setDialog('musnah')} />
          <Related record={record} />
        </div>
      </div>

      {dialog === 'ubah' && <EditDialog record={record} onClose={close} />}
      {dialog === 'lokasi' && (
        <LocationDialog
          current={record.physical?.locationId ?? null}
          onClose={close}
          onSave={(locationId) => run(() => service.setLocation(user, record.id, locationId, locations), 'Lokasi diperbarui')}
        />
      )}
      {dialog === 'pinjam' && <LoanDialog record={record} onClose={close} />}
      {dialog === 'kembalikan' && (
        <ReasonDialog
          title="Kembalikan untuk perbaikan"
          label="Yang perlu diperbaiki"
          required
          confirmLabel="Kembalikan"
          onClose={close}
          onConfirm={(note) => run(() => service.verify(user, record.id, 'kembalikan', note), 'Arsip dikembalikan')}
        />
      )}
      {dialog === 'tahan' && (
        <ReasonDialog
          title="Tahan pemusnahan"
          description="Arsip tidak bisa dimusnahkan sampai penahanan dilepas, walau masa retensinya berakhir."
          required
          confirmLabel="Tahan pemusnahan"
          onClose={close}
          onConfirm={(reason) => run(() => service.setHold(user, record.id, reason), 'Pemusnahan ditahan')}
        />
      )}
      {dialog === 'musnah' && (
        <ReasonDialog
          title="Usulkan pemusnahan"
          description="Usulan perlu disetujui orang lain sebelum arsip dimusnahkan."
          confirmLabel="Usulkan"
          onClose={close}
          onConfirm={(reason) => run(() => service.proposeDisposal(user, record.id, reason), 'Usulan pemusnahan dibuat')}
        />
      )}
    </>
  );
}

function Files({ record }: { record: ArchiveRecord }) {
  const { user, can, run } = useApp();
  const [fileId, setFileId] = useState(record.files.at(-1)?.id);
  const file = record.files.find((f) => f.id === fileId) ?? record.files.at(-1);
  const [content, setContent] = useState<{ id: string; blob: Blob | undefined; text: string } | null>(null);
  const [showText, setShowText] = useState(false);
  const available = record.lifecycle !== 'musnah';

  const currentId = available ? file?.id : undefined;
  useEffect(() => {
    if (!currentId) return;
    let active = true;
    void Promise.all([store.getFile(currentId), store.getText(currentId)]).then(([blob, text]) => {
      if (active) setContent({ id: currentId, blob, text });
    });
    return () => {
      active = false;
    };
  }, [currentId]);

  if (!file) {
    return (
      <Panel title="File">
        <EmptyState title="Belum ada file digital">
          Arsip ini hanya berbentuk fisik. Unggah pindaiannya, lalu pilih “Lampirkan ke arsip yang sudah ada” saat meninjau.
        </EmptyState>
      </Panel>
    );
  }
  const loaded = content?.id === file.id ? content : null;

  return (
    <Panel
      flush
      title={record.files.length > 1 ? `File (${record.files.length})` : 'File'}
      action={
        available &&
        can('arsip.unduh') && (
          <Button
            size="sm"
            icon={Download}
            onClick={() =>
              void run(async () => {
                const { name, blob } = await service.download(user, record.id, file.id);
                saveBlob(blob, name);
              })
            }
          >
            Unduh
          </Button>
        )
      }
    >
      {record.files.length > 1 && (
        <div className="flex gap-1 overflow-x-auto border-b px-2 py-1.5">
          {record.files.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={f.id === file.id}
              onClick={() => setFileId(f.id)}
              className={`h-8 max-w-60 shrink-0 truncate rounded px-2.5 text-[13px] ${f.id === file.id ? 'bg-tint font-medium' : 'text-muted hover:text-ink'}`}
            >
              {f.name}
            </button>
          ))}
        </div>
      )}
      {available && (
        <>
          <div className="flex gap-1 border-b px-2 py-1.5">
            {([false, true] as const).map((value) => (
              <button
                key={String(value)}
                type="button"
                aria-pressed={showText === value}
                onClick={() => setShowText(value)}
                className={`h-7 rounded px-2.5 text-[13px] ${showText === value ? 'bg-tint font-medium' : 'text-muted hover:text-ink'}`}
              >
                {value ? 'Teks terbaca' : 'Pratinjau'}
              </button>
            ))}
          </div>
          <div className="h-[62dvh] min-h-80 border-b bg-bg">
            {!loaded ? null : showText ? (
              <pre tabIndex={0} className="h-full overflow-auto bg-surface p-4 font-mono text-xs whitespace-pre-wrap">
                {loaded.text || 'Tidak ada teks yang terbaca dari file ini.'}
              </pre>
            ) : loaded.blob ? (
              <FilePreview blob={loaded.blob} format={file.format} name={file.name} />
            ) : (
              <EmptyState title="File hilang dari penyimpanan browser" />
            )}
          </div>
        </>
      )}
      <div className="p-4">
        <DescriptionList
          items={[
            ['Nama file', file.name],
            ['Format', `${FORMAT_LABEL[file.format]}, ${formatBytes(file.size)}${file.pages ? `, ${file.pages} halaman` : ''}`],
            ['Sumber teks', file.ocrConfidence !== null ? `${TEXT_METHOD_LABEL[file.textMethod]}, keyakinan ${file.ocrConfidence}%` : TEXT_METHOD_LABEL[file.textMethod]],
            ['SHA-256', <span key="hash" className="font-mono text-xs break-all">{file.sha256}</span>],
            ['Keutuhan', file.fixity ? (
              <Status tone={file.fixity.ok ? 'ok' : 'danger'}>
                {file.fixity.ok ? 'Utuh' : 'Rusak atau hilang'}, diperiksa {formatDateTime(file.fixity.checkedAt)}
              </Status>
            ) : 'Belum diperiksa'],
          ]}
        />
        {available && (
          <Button size="sm" className="mt-3" onClick={() => void run(async () => {
            if (!(await service.checkFixity(user, record.id))) throw new Error('Ada file yang rusak atau hilang');
          }, 'Semua file utuh')}>
            Periksa keutuhan
          </Button>
        )}
      </div>
    </Panel>
  );
}

function Verification({ record, nameOf, onReturn }: { record: ArchiveRecord; nameOf: (id: string | null) => string; onReturn: () => void }) {
  const { user, can, run } = useApp();
  const missing = missingMetadata(record);
  const active = record.lifecycle !== 'musnah';
  const allows = (action: Parameters<typeof canTransition>[1]) => active && canTransition(record.verification, action);
  const steps: [string, string | null][] = [
    ['Terdaftar', `${formatDate(record.createdAt)}, ${nameOf(record.createdBy)}`],
    ['Terverifikasi', record.verifiedAt && `${formatDate(record.verifiedAt)}, ${nameOf(record.verifiedBy)}`],
    ['Tervalidasi', record.validatedAt && `${formatDate(record.validatedAt)}, ${nameOf(record.validatedBy)}`],
  ];
  const act = (action: 'verifikasi' | 'validasi' | 'ajukan_ulang', message: string) => void run(() => service.verify(user, record.id, action), message);
  const sameVerifier = record.verification === 'terverifikasi' && record.verifiedBy === user.id;

  return (
    <Panel title="Verifikasi dan validasi">
      <ol>
        {steps.map(([label, detail], i) => (
          <li key={label} className="relative flex gap-3 pb-4 last:pb-0">
            {i < steps.length - 1 && <span className="absolute top-6 bottom-0 left-[11px] w-px bg-line-strong" aria-hidden />}
            <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-medium ${detail ? 'bg-primary text-white' : 'border border-line-strong text-muted'}`}>
              {detail ? <Check size={14} aria-hidden /> : i + 1}
            </span>
            <div className="text-[13px]">
              <p className="font-medium">{label}</p>
              <p className="text-muted">{detail ?? 'Belum'}</p>
            </div>
          </li>
        ))}
      </ol>
      {record.verificationNote && (
        <div className="mt-3">
          <Notice tone={record.verification === 'perbaikan' ? 'danger' : 'info'}>{record.verificationNote}</Notice>
        </div>
      )}
      {allows('verifikasi') && missing.length > 0 && (
        <p className="mt-3 text-[13px] text-warn-ink">Lengkapi sebelum verifikasi: {missing.join(', ')}</p>
      )}
      {allows('validasi') && can('validasi') && sameVerifier && (
        <p className="mt-3 text-[13px] text-warn-ink">Anda yang memverifikasi arsip ini, jadi validasi perlu dilakukan pengguna lain.</p>
      )}
      <div className="mt-4 flex flex-wrap gap-2 empty:hidden">
        {allows('verifikasi') && can('verifikasi') && (
          <Button size="sm" variant="primary" disabled={missing.length > 0} onClick={() => act('verifikasi', 'Arsip terverifikasi')}>
            Verifikasi
          </Button>
        )}
        {allows('validasi') && can('validasi') && (
          <Button size="sm" variant="primary" disabled={sameVerifier} onClick={() => act('validasi', 'Arsip tervalidasi')}>
            Validasi
          </Button>
        )}
        {allows('ajukan_ulang') && can('arsip.ubah') && (
          <Button size="sm" variant="primary" onClick={() => act('ajukan_ulang', 'Diajukan ulang')}>
            Ajukan ulang
          </Button>
        )}
        {allows('kembalikan') && (can('verifikasi') || can('validasi')) && (
          <Button size="sm" onClick={onReturn}>
            Kembalikan
          </Button>
        )}
      </div>
    </Panel>
  );
}

function Physical({ record, onMove, onLend }: { record: ArchiveRecord; onMove: () => void; onLend: () => void }) {
  const { locations, can, run, user, today } = useApp();
  const location = locations.find((l) => l.id === record.physical?.locationId);
  const loan = record.physical?.loan;
  const editable = can('lokasi.kelola') && record.lifecycle !== 'musnah';
  return (
    <Panel title="Arsip fisik">
      {record.physical ? (
        <DescriptionList
          items={[
            ['Lokasi', location ? <Link key="l" to={`/lokasi?boks=${location.id}`} className="text-link hover:underline">{location.code}</Link> : 'Belum ditempatkan'],
            ['Rincian', location && locationPath(location)],
            ['Jumlah', record.physical.quantity],
            ['Kondisi', record.physical.condition[0].toUpperCase() + record.physical.condition.slice(1)],
            ['Pinjaman', loan ? (
              <Status tone={loan.due < today ? 'danger' : 'warn'}>
                <span className="whitespace-normal">{loan.borrower}, kembali {formatDate(loan.due)}{loan.due < today && ' (terlambat)'}</span>
              </Status>
            ) : 'Tersedia di tempat'],
          ]}
        />
      ) : (
        <p className="text-[13px] text-muted">Tidak ada dokumen fisik yang tercatat untuk identitas ini.</p>
      )}
      {editable && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" disabled={!!loan} onClick={onMove}>
            {record.physical ? 'Pindahkan lokasi' : 'Catat lokasi fisik'}
          </Button>
          {record.physical && !loan && !record.disposal && (
            <Button size="sm" onClick={onLend}>
              Pinjamkan
            </Button>
          )}
          {loan && (
            <Button size="sm" variant="primary" onClick={() => void run(() => service.returnLoan(user, record.id), 'Pengembalian dicatat')}>
              Catat pengembalian
            </Button>
          )}
        </div>
      )}
    </Panel>
  );
}

function Retention({
  record,
  nameOf,
  onHold,
  onPropose,
}: {
  record: ArchiveRecord;
  nameOf: (id: string | null) => string;
  onHold: () => void;
  onPropose: () => void;
}) {
  const { user, can, run, classifications, today } = useApp();
  const retention = useRetention()(record);
  const classification = classifications.find((c) => c.code === record.classificationCode);
  const editable = record.lifecycle !== 'musnah';
  const blockers = disposalBlockers(record, classification, today);
  const toggle = (key: 'vital' | 'safeguarded' | 'historical', value: boolean) =>
    void run(
      () => service.setProtection(user, record.id, { vital: record.vital, safeguarded: record.safeguarded, historical: record.historical, [key]: value }),
      'Status perlindungan diperbarui',
    );

  return (
    <Panel title="Retensi dan perlindungan">
      <DescriptionList
        items={[
          ['Aktif sampai', formatDate(retention.activeUntil)],
          ['Inaktif sampai', formatDate(retention.inactiveUntil)],
          ['Nasib akhir', classification ? ACTION_LABEL[classification.action] : 'Menunggu klasifikasi'],
          ...(record.disposal && editable
            ? ([['Pemusnahan', record.disposal.state === 'disetujui' ? `Disetujui ${nameOf(record.disposal.approvedBy)}` : `Diusulkan ${nameOf(record.disposal.proposedBy)}`]] as [string, string][])
            : []),
          ...(record.legalHold ? ([['Penahanan', record.legalHold.reason]] as [string, string][]) : []),
        ]}
      />
      <fieldset disabled={!editable || !can('perlindungan.kelola')} className="mt-4 space-y-1.5 border-t pt-3 text-[13px]">
        <legend className="sr-only">Status perlindungan</legend>
        {(
          [
            ['vital', 'Arsip vital'],
            ['safeguarded', 'Arsip terjaga'],
            ['historical', 'Bernilai sejarah'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="flex items-center gap-2">
            <input type="checkbox" className="size-4 accent-primary" checked={record[key]} onChange={(e) => toggle(key, e.target.checked)} />
            {label}
          </label>
        ))}
      </fieldset>
      {editable && (
        <div className="mt-4 flex flex-wrap gap-2 empty:hidden">
          {can('perlindungan.kelola') &&
            (record.legalHold ? (
              <Button size="sm" onClick={() => void run(() => service.setHold(user, record.id, null), 'Penahanan dilepas')}>
                Lepas penahanan
              </Button>
            ) : (
              <Button size="sm" onClick={onHold}>
                Tahan pemusnahan
              </Button>
            ))}
          {retention.due === 'pindah_inaktif' && can('retensi.usul') && (
            <Button size="sm" onClick={() => void run(() => service.moveToInactive(user, record.id), 'Arsip dipindahkan ke inaktif')}>
              Pindahkan ke inaktif
            </Button>
          )}
          {record.lifecycle !== 'permanen' && record.verification === 'tervalidasi' && !record.disposal && can('retensi.setujui') && (
            <Button size="sm" onClick={() => void run(() => service.makePermanent(user, record.id, 'Ditetapkan dari rincian arsip'), 'Arsip ditetapkan permanen')}>
              Tetapkan permanen
            </Button>
          )}
          {blockers.length === 0 && !record.disposal && can('retensi.usul') && (
            <Button size="sm" onClick={onPropose}>
              Usulkan pemusnahan
            </Button>
          )}
          {record.disposal && (
            <Link to="/retensi?tab=usulan" className="inline-flex h-8 items-center text-[13px] font-medium text-link hover:underline">
              Buka usulan pemusnahan
            </Link>
          )}
        </div>
      )}
    </Panel>
  );
}

function Related({ record }: { record: ArchiveRecord }) {
  const { records } = useApp();
  const related = useMemo(() => {
    const signature = record.files.at(-1)?.minhash ?? [];
    return records
      .filter((r) => r.id !== record.id && r.lifecycle !== 'musnah')
      .map((r) => {
        const linked = record.relatedIds.includes(r.id) || r.relatedIds.includes(record.id);
        const score = Math.max(
          titleSimilarity(record.title, r.title),
          ...r.files.map((f) => minhashSimilarity(signature, f.minhash)),
        );
        return { record: r, linked, score };
      })
      .filter((r) => r.linked || r.score >= 0.35)
      .sort((a, b) => Number(b.linked) - Number(a.linked) || b.score - a.score)
      .slice(0, 5);
  }, [record, records]);
  if (related.length === 0) return null;
  return (
    <Panel title="Arsip serupa">
      <ul className="space-y-2.5 text-[13px]">
        {related.map(({ record: r, linked, score }) => (
          <li key={r.id}>
            <Link to={`/arsip/${r.id}`} className="font-medium hover:text-link hover:underline">
              {r.title}
            </Link>
            <p className="text-xs text-muted">{linked ? 'Ditandai mirip saat didaftarkan' : `Kemiripan ${Math.round(score * 100)}%`}</p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted">Dihitung lokal dari judul dan isi teks.</p>
    </Panel>
  );
}

function History({ id }: { id: string }) {
  const entries = useAudit()?.filter((e) => e.targetId === id) ?? [];
  return (
    <Panel title="Riwayat">
      {entries.length === 0 && <p className="text-muted">Belum ada riwayat.</p>}
      <ol className="space-y-3">
        {entries.map((e) => (
          <li key={e.seq} className="grid gap-x-4 text-[13px] sm:grid-cols-[11.5rem_1fr]">
            <span className="text-muted tabular-nums">{formatDateTime(e.at)}</span>
            <div className="min-w-0">
              <p>
                <span className="font-medium">{e.action}</span> oleh {e.userName}
              </p>
              {e.changes?.length ? (
                <ul className="text-muted">
                  {e.changes.map((c) => (
                    <li key={c.field} className="break-words">
                      {c.field}: {c.from} → {c.to}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="break-words text-muted">{e.summary}</p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

function EditDialog({ record, onClose }: { record: ArchiveRecord; onClose: () => void }) {
  const { user, run } = useApp();
  // Versi saat formulir dibuka, supaya perubahan orang lain sesudahnya tidak tertimpa.
  const [opened] = useState(record);
  const [meta, setMeta] = useState<DraftMetadata>(record);
  const [busy, setBusy] = useState(false);
  const checked = record.verification === 'terverifikasi' || record.verification === 'tervalidasi';
  return (
    <Dialog
      size="lg"
      title="Ubah metadata"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button
            variant="primary"
            disabled={busy || !meta.title.trim() || !meta.unit}
            onClick={async () => {
              setBusy(true);
              const done = await run(() => service.updateMetadata(user, opened.id, opened.version, meta), 'Metadata disimpan');
              setBusy(false);
              if (done) onClose();
            }}
          >
            Simpan
          </Button>
        </>
      }
    >
      {checked && (
        <div className="mb-4">
          <Notice tone="warn">Arsip ini sudah diperiksa. Setelah disimpan, statusnya kembali menunggu verifikasi.</Notice>
        </div>
      )}
      <MetadataForm value={meta} onChange={(patch) => setMeta((m) => ({ ...m, ...patch }))} />
    </Dialog>
  );
}

function LocationDialog({ current, onSave, onClose }: { current: string | null; onSave: (id: string | null) => Promise<boolean>; onClose: () => void }) {
  const [value, setValue] = useState(current);
  return (
    <Dialog
      title="Lokasi fisik"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button variant="primary" onClick={async () => (await onSave(value)) && onClose()}>
            Simpan
          </Button>
        </>
      }
    >
      <Field label="Boks">
        <LocationSelect empty="Belum ditempatkan" value={value} onChange={setValue} />
      </Field>
    </Dialog>
  );
}

function LoanDialog({ record, onClose }: { record: ArchiveRecord; onClose: () => void }) {
  const { user, run, today } = useApp();
  const [borrower, setBorrower] = useState('');
  const [due, setDue] = useState('');
  return (
    <Dialog
      title="Pinjamkan arsip fisik"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button
            variant="primary"
            disabled={!borrower.trim() || !due}
            onClick={async () => (await run(() => service.lend(user, record.id, borrower, due), 'Peminjaman dicatat')) && onClose()}
          >
            Catat peminjaman
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Peminjam" required>
          <input className="control" value={borrower} onChange={(e) => setBorrower(e.target.value)} />
        </Field>
        <Field label="Batas kembali" required>
          <input type="date" min={today} className="control" value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
      </div>
    </Dialog>
  );
}
