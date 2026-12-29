import { Camera, CircleAlert, CircleCheck, File as FileIcon, FileImage, FileText, FolderOpen, RotateCcw, Trash2, TriangleAlert, Upload } from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Link } from 'react-router';
import { formatBytes } from '../domain/format';
import { FORMAT_LABEL, SECURITY_LABEL, SOURCE_LABEL } from '../domain/labels';
import type { IntakeItem, RecordSource, SecurityLevel } from '../domain/types';
import { intake } from '../intake';
import { fromDataTransfer, fromFileList, type CollectedFile } from '../intake/collect';
import { awaitsDecision, isBusy, isRegistrable, type BatchDefaults } from '../intake/manager';
import { useApp, useIntake } from '../ui/app-state';
import { Button, Field, IconButton, Notice, PageHeader, Panel, ProgressBar, Status } from '../ui/kit';
import { ClassificationSelect, UnitSelect } from '../ui/MetadataForm';
import { LocationSelect } from '../ui/shared';
import { IntakeReview } from './IntakeReview';
import { PhysicalForm } from './PhysicalForm';

const DEFAULTS_KEY = 'arsika-batch';

function savedDefaults(unit: string): BatchDefaults {
  const base: BatchDefaults = {
    unit,
    classificationCode: null,
    security: 'biasa',
    source: 'unggah',
    sourceApp: '',
    locationId: null,
    ocrPageLimit: 20,
  };
  try {
    return { ...base, ...(JSON.parse(sessionStorage.getItem(DEFAULTS_KEY) ?? '{}') as Partial<BatchDefaults>) };
  } catch {
    return base;
  }
}

export function UploadPage() {
  const { can, user, notify } = useApp();
  const items = useIntake();
  const [defaults, setDefaults] = useState(() => savedDefaults(user.unit));
  const [dragging, setDragging] = useState(false);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [physical, setPhysical] = useState(false);
  const [registering, setRegistering] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const depth = useRef(0);

  useEffect(() => {
    sessionStorage.setItem(DEFAULTS_KEY, JSON.stringify(defaults));
  }, [defaults]);

  // File yang meleset dari area unggah akan dibuka browser dan mengganti aplikasi.
  useEffect(() => {
    const prevent = (event: globalThis.DragEvent) => event.preventDefault();
    window.addEventListener('dragover', prevent);
    window.addEventListener('drop', prevent);
    return () => {
      window.removeEventListener('dragover', prevent);
      window.removeEventListener('drop', prevent);
    };
  }, []);

  if (!can('arsip.daftar')) {
    return (
      <>
        <PageHeader title="Unggah dokumen" />
        <Notice tone="warn">Peran Anda tidak memiliki izin mendaftarkan arsip. Ganti akun simulasi untuk mencoba fitur ini.</Notice>
      </>
    );
  }

  const add = ({ files, skipped }: { files: CollectedFile[]; skipped: number }) => {
    if (files.length === 0) {
      notify(skipped > 0 ? 'Hanya file sistem yang ditemukan, tidak ada yang ditambahkan' : 'Tidak ada file yang ditemukan', 'danger');
      return;
    }
    void intake.add(files, defaults);
    notify(`${files.length} file masuk antrean${skipped > 0 ? `, ${skipped} file sistem dilewati` : ''}`);
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    depth.current = 0;
    setDragging(false);
    fromDataTransfer(event.dataTransfer).then(add, () => notify('Folder tidak bisa dibaca', 'danger'));
  };
  const set = (patch: Partial<BatchDefaults>) => setDefaults((d) => ({ ...d, ...patch }));

  const ready = items.filter(isRegistrable);
  const decisions = items.filter(awaitsDecision).length;
  const busy = items.filter(isBusy).length;
  const finished = items.filter((i) => i.stage === 'terdaftar' || (i.stage === 'siap' && i.decision === 'lewati')).length;
  const failed = items.filter((i) => i.stage === 'galat').length;
  const summary = [
    busy > 0 && `${busy} diproses`,
    ready.length > 0 && `${ready.length} siap didaftarkan`,
    decisions > 0 && `${decisions} perlu keputusan`,
    failed > 0 && `${failed} gagal`,
    finished > 0 && `${finished} selesai`,
  ].filter(Boolean);

  return (
    <>
      <PageHeader
        title="Unggah dokumen"
        description="Isi file dibaca di browser ini. Tidak ada yang dikirim ke server."
        actions={<Button onClick={() => setPhysical(true)}>Daftarkan arsip fisik saja</Button>}
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="min-w-0 space-y-5">
          <div
            onDragEnter={(e) => {
              e.preventDefault();
              depth.current++;
              setDragging(true);
            }}
            onDragLeave={() => {
              depth.current--;
              if (depth.current <= 0) setDragging(false);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
            }}
            onDrop={onDrop}
            className={`rounded-lg border-2 border-dashed px-4 py-9 text-center ${dragging ? 'border-primary bg-tint' : 'border-line-strong bg-surface'}`}
          >
            <p className="text-lg font-semibold">{dragging ? 'Lepaskan untuk menambahkan' : 'Seret file atau folder ke sini'}</p>
            <p className="mx-auto mt-1 max-w-lg text-muted">
              PDF, DOCX, XLSX, PPTX, JPG, PNG, TIFF, dan format lain. Maksimal 200 MB per file.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button variant="primary" icon={Upload} onClick={() => fileInput.current?.click()}>
                Pilih file
              </Button>
              <Button icon={FolderOpen} onClick={() => folderInput.current?.click()}>
                Pilih folder
              </Button>
              <Button icon={Camera} className="pointer-fine:hidden" onClick={() => cameraInput.current?.click()}>
                Foto dokumen
              </Button>
            </div>
            {(
              [
                [fileInput, { multiple: true }],
                [folderInput, { webkitdirectory: '', multiple: true }],
                [cameraInput, { accept: 'image/*', capture: 'environment' }],
              ] as const
            ).map(([ref, props], i) => (
              <input
                key={i}
                ref={ref}
                type="file"
                hidden
                data-testid={['pilih-file', 'pilih-folder', 'pilih-kamera'][i]}
                {...(props as object)}
                onChange={(e) => {
                  if (e.target.files) add(fromFileList(e.target.files));
                  e.target.value = '';
                }}
              />
            ))}
          </div>

          <Panel
            flush
            title={
              <span>
                Antrean <span className="ml-1 text-[13px] font-normal text-muted">{summary.join(', ')}</span>
              </span>
            }
            action={
              <div className="flex flex-wrap justify-end gap-2 py-0.5">
                {finished > 0 && (
                  <Button size="sm" onClick={() => void intake.clearFinished()}>
                    Bersihkan yang selesai
                  </Button>
                )}
                {ready.length > 0 && (
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={registering}
                    onClick={async () => {
                      setRegistering(true);
                      const result = await intake.registerAll(user);
                      setRegistering(false);
                      if (result.failed > 0) notify(`${result.registered} didaftarkan, ${result.failed} gagal. Lihat keterangan di antrean.`, 'danger');
                      else notify(`${result.registered} arsip didaftarkan`);
                    }}
                  >
                    Daftarkan {ready.length} file siap
                  </Button>
                )}
              </div>
            }
          >
            {items.length === 0 ? (
              <p className="px-4 py-10 text-center text-muted">Antrean kosong. File yang ditambahkan muncul di sini beserta kemajuannya.</p>
            ) : (
              <ul className="divide-y" aria-label="Antrean unggah">
                {items.map((item) => (
                  <QueueRow key={item.id} item={item} onReview={() => setReviewId(item.id)} />
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <Panel title="Pengaturan batch">
          <p className="mb-4 text-[13px] text-muted">Berlaku untuk file yang ditambahkan berikutnya. Tiap file tetap bisa diubah.</p>
          <div className="space-y-3.5">
            <Field label="Sumber">
              <select className="control" value={defaults.source} onChange={(e) => set({ source: e.target.value as RecordSource })}>
                {(['unggah', 'pindai', 'aplikasi'] as const).map((s) => (
                  <option key={s} value={s}>
                    {SOURCE_LABEL[s]}
                  </option>
                ))}
              </select>
            </Field>
            {defaults.source === 'aplikasi' && (
              <Field label="Nama aplikasi" hint="Dicatat sebagai asal arsip. Belum ada integrasi otomatis.">
                <input className="control" value={defaults.sourceApp} onChange={(e) => set({ sourceApp: e.target.value })} />
              </Field>
            )}
            <Field label="Unit kerja">
              <UnitSelect value={defaults.unit} onChange={(unit) => set({ unit })} />
            </Field>
            <Field label="Klasifikasi">
              <ClassificationSelect empty="Isi otomatis dari saran" value={defaults.classificationCode} onChange={(classificationCode) => set({ classificationCode })} />
            </Field>
            <Field label="Klasifikasi keamanan">
              <select className="control" value={defaults.security} onChange={(e) => set({ security: e.target.value as SecurityLevel })}>
                {Object.entries(SECURITY_LABEL).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Lokasi arsip fisik" hint="Pilih bila dokumen aslinya disimpan. Identitasnya sama dengan file digital.">
              <LocationSelect empty="Tidak ada fisik" value={defaults.locationId} onChange={(locationId) => set({ locationId })} />
            </Field>
            <Field label="Batas halaman OCR" hint="OCR berbahasa Indonesia dan Inggris. Halaman banyak perlu waktu lebih lama.">
              <select className="control" value={defaults.ocrPageLimit} onChange={(e) => set({ ocrPageLimit: Number(e.target.value) })}>
                {[5, 20, 50, 200].map((n) => (
                  <option key={n} value={n}>
                    {n} halaman per file
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </Panel>
      </div>

      {reviewId && items.some((i) => i.id === reviewId) && (
        <IntakeReview id={reviewId} onNavigate={setReviewId} onClose={() => setReviewId(null)} />
      )}
      {physical && <PhysicalForm onClose={() => setPhysical(false)} />}
    </>
  );
}

const STAGE_LABEL: Partial<Record<IntakeItem['stage'], string>> = {
  antre: 'Menunggu giliran',
  membaca: 'Membaca file',
  sidik_jari: 'Menghitung SHA-256',
  ekstraksi: 'Membaca isi dokumen',
  ocr: 'Mengenali teks (OCR)',
  analisis: 'Menyusun metadata',
  mendaftar: 'Mendaftarkan',
};

function QueueRow({ item, onReview }: { item: IntakeItem; onReview: () => void }) {
  const Icon = ['jpg', 'png', 'tiff', 'gambar'].includes(item.format) ? FileImage : item.format === 'lain' ? FileIcon : FileText;
  const folder = item.path.includes('/') ? item.path.slice(0, item.path.lastIndexOf('/')) : '';
  const details = [
    folder,
    item.sha256 && FORMAT_LABEL[item.format],
    formatBytes(item.size),
    item.pages && item.pages > 1 && `${item.pages} ${item.format === 'xlsx' ? 'lembar' : item.format === 'pptx' ? 'salindia' : 'halaman'}`,
    item.stage === 'siap' && item.textMethod === 'ocr' && `OCR ${item.ocrConfidence}%`,
  ].filter(Boolean);

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5" data-testid="baris-antrean" data-stage={item.stage}>
      <Icon size={20} className="shrink-0 text-muted" aria-hidden />
      <div className="min-w-0 flex-1 basis-52">
        <p className="truncate font-medium" title={item.path}>
          {item.name}
        </p>
        <p className="truncate text-xs text-muted">{details.join(' · ')}</p>
      </div>
      <div className="order-last w-full text-[13px] sm:order-none sm:w-64">
        <QueueStatus item={item} />
      </div>
      <div className="flex items-center justify-end sm:w-32">
        {item.stage === 'siap' && (
          <Button size="sm" onClick={onReview}>
            {awaitsDecision(item) ? 'Putuskan' : 'Tinjau'}
          </Button>
        )}
        {item.stage === 'galat' && item.sha256 && (
          <Button size="sm" onClick={() => intake.acceptUnread(item.id)}>
            Tetap terima
          </Button>
        )}
        {item.stage === 'galat' && !item.sha256 && item.size > 0 && (
          <IconButton icon={RotateCcw} label={`Coba lagi ${item.name}`} onClick={() => intake.retry(item.id)} />
        )}
        {item.stage !== 'mendaftar' && item.stage !== 'terdaftar' && (
          <IconButton icon={Trash2} label={`Hapus ${item.name} dari antrean`} onClick={() => void intake.remove([item.id])} />
        )}
      </div>
    </li>
  );
}

function QueueStatus({ item }: { item: IntakeItem }) {
  if (isBusy(item)) {
    const label = item.detail || STAGE_LABEL[item.stage]!;
    return (
      <div>
        <p className="mb-1 flex justify-between gap-2 text-xs text-muted">
          <span className="truncate">{label}</span>
          {item.stage !== 'antre' && <span className="tabular-nums">{Math.round(item.progress * 100)}%</span>}
        </p>
        <ProgressBar value={item.progress} label={`${item.name}: ${label}`} />
      </div>
    );
  }
  if (item.stage === 'galat') {
    return (
      <p className="flex gap-1.5 text-danger-ink">
        <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden /> {item.error}
      </p>
    );
  }
  if (item.stage === 'terdaftar') {
    return (
      <p className="flex items-center gap-1.5">
        <CircleCheck size={16} className="shrink-0 text-ok" aria-hidden />
        <Link to={`/arsip/${item.recordId}`} className="font-medium text-link tabular-nums hover:underline">
          {item.recordId}
        </Link>
      </p>
    );
  }
  if (item.error) {
    return (
      <p className="flex gap-1.5 text-danger-ink">
        <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden /> {item.error}
      </p>
    );
  }
  if (item.decision === 'lewati') return <Status tone="neutral">Dilewati, tidak didaftarkan</Status>;
  if (awaitsDecision(item)) {
    return (
      <Status tone="warn">{item.matches[0].kind === 'identik' ? 'Duplikat identik' : `Kemungkinan duplikat ${Math.round(item.matches[0].score * 100)}%`}</Status>
    );
  }
  if (!item.meta.unit) return <Status tone="warn">Unit kerja belum dipilih</Status>;
  return (
    <div>
      <Status tone="info">{item.decision === 'lampirkan' ? `Siap dilampirkan ke ${item.attachTo}` : 'Siap didaftarkan'}</Status>
      {item.warnings.length > 0 && (
        <p className="mt-0.5 flex gap-1.5 text-xs text-warn-ink">
          <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden />
          {item.warnings[0]}
        </p>
      )}
    </div>
  );
}
