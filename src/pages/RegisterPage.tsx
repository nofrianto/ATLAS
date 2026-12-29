import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { formatDate, formatNumber, todayIso } from '../domain/format';
import { LIFECYCLE_LABEL, MEDIUM_LABEL, SECURITY_LABEL, SOURCE_LABEL, UNITS, VERIFICATION_LABEL } from '../domain/labels';
import { mediumOf, toCsv } from '../domain/record';
import type { ArchiveRecord } from '../domain/types';
import { service } from '../services';
import { exportRow } from '../services/archive';
import { useSearchIndex, type SearchHit } from '../services/search';
import { useApp } from '../ui/app-state';
import { runBulk, saveBlob, type BulkResult } from '../ui/bulk';
import { BulkResultDialog } from '../ui/BulkResultDialog';
import { Button, Dialog, EmptyState, Field, IconButton, LifecycleBadge, PageHeader, Panel, VerificationBadge } from '../ui/kit';
import { ClassificationSelect } from '../ui/MetadataForm';
import { LocationSelect, RecordLink } from '../ui/shared';

const PAGE_SIZE = 25;

const SORTS = {
  terdaftar: (r: ArchiveRecord) => r.createdAt,
  judul: (r: ArchiveRecord) => r.title.toLowerCase(),
  tanggal: (r: ArchiveRecord) => r.documentDate ?? '',
  unit: (r: ArchiveRecord) => r.unit,
  klasifikasi: (r: ArchiveRecord) => r.classificationCode ?? '',
  status: (r: ArchiveRecord) => VERIFICATION_LABEL[r.verification],
} satisfies Record<string, (r: ArchiveRecord) => string>;
type SortKey = keyof typeof SORTS;

const FILTERS: { key: string; label: string; options: [string, string][]; test: (r: ArchiveRecord, value: string) => boolean }[] = [
  { key: 'status', label: 'Status', options: Object.entries(VERIFICATION_LABEL), test: (r, v) => r.verification === v },
  { key: 'unit', label: 'Unit kerja', options: UNITS.map((u) => [u, u]), test: (r, v) => r.unit === v },
  { key: 'siklus', label: 'Siklus hidup', options: Object.entries(LIFECYCLE_LABEL), test: (r, v) => r.lifecycle === v },
  { key: 'medium', label: 'Media', options: Object.entries(MEDIUM_LABEL), test: (r, v) => mediumOf(r) === v },
  { key: 'keamanan', label: 'Keamanan', options: Object.entries(SECURITY_LABEL), test: (r, v) => r.security === v },
  { key: 'sumber', label: 'Sumber', options: Object.entries(SOURCE_LABEL), test: (r, v) => r.source === v },
];

type BulkAction = 'klasifikasi' | 'lokasi';

export function RegisterPage() {
  const { records, locations, classifications, user, can, run, notify } = useApp();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [cursor, setCursor] = useState(-1);
  const [showFilters, setShowFilters] = useState(() => FILTERS.slice(2).some((f) => params.has(f.key)) || params.has('kode'));
  const [bulk, setBulk] = useState<BulkAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BulkResult | null>(null);
  const table = useRef<HTMLTableSectionElement>(null);
  const index = useSearchIndex(records);

  const query = params.get('q') ?? '';
  const sort = (params.get('urut') ?? (query ? 'relevansi' : 'terdaftar')) as SortKey | 'relevansi';
  const descending = params.get('arah') !== 'naik';

  const update = (patch: Record<string, string | null>, resetPage = true) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(patch)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        if (resetPage) next.delete('hal');
        return next;
      },
      { replace: true },
    );
    setCursor(-1);
  };

  const { rows, snippets } = useMemo(() => {
    let list = records;
    const found = new Map<string, SearchHit['snippet']>();
    if (query.trim()) {
      const byId = new Map(records.map((r) => [r.id, r]));
      const hits = index.search(query);
      list = hits.flatMap((h) => byId.get(h.id) ?? []);
      for (const hit of hits) found.set(hit.id, hit.snippet);
    }
    for (const filter of FILTERS) {
      const value = params.get(filter.key);
      if (value) list = list.filter((r) => filter.test(r, value));
    }
    const code = params.get('kode');
    if (code) list = list.filter((r) => r.classificationCode === code);
    if (sort !== 'relevansi') {
      const key = SORTS[sort] ?? SORTS.terdaftar;
      const direction = descending ? -1 : 1;
      list = [...list].sort((a, b) => key(a).localeCompare(key(b)) * direction);
    }
    return { rows: list, snippets: found };
  }, [records, index, query, params, sort, descending]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number(params.get('hal')) || 1));
  const visible = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  // Pilihan hanya berlaku untuk hasil yang sedang tersaring agar tindakan massal tidak mengenai baris tersembunyi.
  const chosen = rows.filter((r) => selected.has(r.id));
  const allVisible = visible.length > 0 && visible.every((r) => selected.has(r.id));
  const activeFilters = [...FILTERS.map((f) => f.key), 'kode'].filter((k) => params.has(k));

  const toggle = (ids: string[], on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || document.querySelector('dialog[open]')) return;
      const target = event.target as HTMLElement;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) && (target as HTMLInputElement).type !== 'checkbox') return;
      if (event.key === 'j' || event.key === 'k') {
        const next = Math.min(visible.length - 1, Math.max(0, cursor + (event.key === 'j' ? 1 : -1)));
        setCursor(next);
        table.current?.rows[next]?.scrollIntoView({ block: 'nearest' });
      } else if (event.key === 'x' && visible[cursor]) {
        toggle([visible[cursor].id], !selected.has(visible[cursor].id));
      } else if (event.key === 'Enter' && visible[cursor] && !/^(A|BUTTON)$/.test(target.tagName)) {
        void navigate(`/arsip/${visible[cursor].id}`);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const perform = async (label: string, action: (r: ArchiveRecord) => Promise<unknown>) => {
    setBusy(true);
    const outcome = await runBulk(chosen, action);
    setBusy(false);
    setBulk(null);
    if (outcome.failures.length > 0) setResult(outcome);
    else {
      notify(`${outcome.succeeded} arsip ${label}`);
      setSelected(new Set());
    }
  };

  const exportCsv = (list: ArchiveRecord[]) =>
    void run(async () => {
      const byId = new Map(locations.map((l) => [l.id, l]));
      const header = ['Nomor identitas', 'Judul', 'Nomor dokumen', 'Jenis', 'Tanggal dokumen', 'Unit kerja', 'Klasifikasi', 'Keamanan', 'Media', 'Status verifikasi', 'Siklus hidup', 'Lokasi fisik', 'Keterangan'];
      const csv = toCsv([
        header,
        ...list.map((r) =>
          exportRow(r, byId, { verification: VERIFICATION_LABEL[r.verification], lifecycle: LIFECYCLE_LABEL[r.lifecycle], medium: MEDIUM_LABEL }),
        ),
      ]);
      await service.log(user, { action: 'Mengekspor daftar arsip', targetType: 'sistem', targetId: 'daftar-arsip', summary: `${list.length} arsip ke CSV` });
      saveBlob(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }), `daftar-arsip-${todayIso()}.csv`);
    }, `${list.length} arsip diekspor`);

  const header = (key: SortKey, label: string, className = '') => {
    const isActive = sort === key;
    return (
      <th className={className} aria-sort={isActive ? (descending ? 'descending' : 'ascending') : 'none'}>
        <button
          type="button"
          onClick={() => update({ urut: key, arah: isActive && descending ? 'naik' : isActive ? null : key === 'judul' || key === 'unit' ? 'naik' : null })}
          className="inline-flex items-center gap-1 hover:text-ink"
        >
          {label}
          {isActive && (descending ? <ArrowDown size={13} aria-hidden /> : <ArrowUp size={13} aria-hidden />)}
        </button>
      </th>
    );
  };

  const filterSelect = (filter: (typeof FILTERS)[number]) => (
    <select
      key={filter.key}
      aria-label={filter.label}
      className={`control sm:w-44 ${params.has(filter.key) ? 'border-primary font-medium' : ''}`}
      value={params.get(filter.key) ?? ''}
      onChange={(e) => update({ [filter.key]: e.target.value })}
    >
      <option value="">{filter.label}: semua</option>
      {filter.options.map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </select>
  );

  return (
    <>
      <PageHeader
        title="Daftar arsip"
        actions={
          <Button icon={Download} disabled={rows.length === 0} onClick={() => exportCsv(rows)}>
            Ekspor CSV
          </Button>
        }
      />

      <Panel flush>
        <div className="space-y-2 border-b p-3">
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-0 flex-1 basis-60">
              <Search size={16} className="pointer-events-none absolute top-2.5 left-2.5 text-muted" aria-hidden />
              <input
                id="cari-arsip"
                type="search"
                aria-label="Cari arsip"
                placeholder="Cari judul, nomor, tag, atau isi dokumen"
                className="control pl-8.5"
                value={query}
                onChange={(e) => update({ q: e.target.value, urut: null, arah: null })}
              />
            </div>
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">{FILTERS.slice(0, 2).map(filterSelect)}</div>
            <Button icon={SlidersHorizontal} aria-expanded={showFilters} onClick={() => setShowFilters((s) => !s)}>
              Filter lain
            </Button>
          </div>
          {showFilters && (
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {FILTERS.slice(2).map(filterSelect)}
              <div className="sm:w-64">
                <ClassificationSelect
                  aria-label="Klasifikasi"
                  empty="Klasifikasi: semua"
                  value={params.get('kode')}
                  onChange={(kode) => update({ kode })}
                />
              </div>
            </div>
          )}
          <div className="flex min-h-7 flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
            <span role="status">
              {formatNumber(rows.length)} arsip{query && sort === 'relevansi' ? ', diurutkan menurut relevansi' : ''}
            </span>
            {(activeFilters.length > 0 || query) && (
              <button
                type="button"
                className="inline-flex items-center gap-1 font-medium text-link hover:underline"
                onClick={() => update(Object.fromEntries([...activeFilters, 'q', 'urut', 'arah'].map((k) => [k, null])))}
              >
                <X size={14} aria-hidden /> Hapus pencarian dan filter
              </button>
            )}
          </div>
        </div>

        {rows.length === 0 ? (
          <EmptyState title={records.length === 0 ? 'Belum ada arsip' : 'Tidak ada arsip yang cocok'}>
            {records.length === 0 ? 'Unggah dokumen untuk mendaftarkan arsip pertama.' : 'Ubah kata kunci atau hapus filter.'}
          </EmptyState>
        ) : (
          <table className="table-compact">
            <thead>
              <tr>
                <th className="w-px pr-0">
                  <input
                    type="checkbox"
                    aria-label="Pilih semua di halaman ini"
                    className="size-4 align-middle accent-primary"
                    checked={allVisible}
                    onChange={(e) => toggle(visible.map((r) => r.id), e.target.checked)}
                  />
                </th>
                {header('judul', 'Arsip')}
                <th className="hidden xl:table-cell">Jenis</th>
                {header('unit', 'Unit kerja', 'hidden lg:table-cell')}
                {header('klasifikasi', 'Klasifikasi', 'hidden xl:table-cell')}
                {header('tanggal', 'Tanggal', 'hidden md:table-cell')}
                <th className="hidden 2xl:table-cell">Media</th>
                <th className="hidden 2xl:table-cell">Siklus</th>
                {header('status', 'Status', 'hidden sm:table-cell')}
              </tr>
            </thead>
            <tbody ref={table}>
              {visible.map((r, i) => {
                const snippet = snippets.get(r.id);
                return (
                  <tr key={r.id} className={`${i === cursor ? 'outline-2 -outline-offset-2 outline-(--focus)' : ''} ${selected.has(r.id) ? 'bg-tint/60' : ''}`}>
                    <td className="w-px pr-0">
                      <input
                        type="checkbox"
                        aria-label={`Pilih ${r.title}`}
                        className="size-4 align-middle accent-primary"
                        checked={selected.has(r.id)}
                        onChange={(e) => toggle([r.id], e.target.checked)}
                      />
                    </td>
                    <td className="w-full max-w-0">
                      <RecordLink record={r} sub={[r.id, r.documentNumber].filter(Boolean).join('  ')} />
                      {snippet && (
                        <p className="mt-0.5 truncate text-xs text-muted">
                          {snippet.before}
                          <mark>{snippet.match}</mark>
                          {snippet.after}
                        </p>
                      )}
                      <p className="mt-0.5 text-xs sm:hidden">
                        <VerificationBadge status={r.verification} />
                      </p>
                    </td>
                    <td className="hidden whitespace-nowrap xl:table-cell">{r.documentType || '–'}</td>
                    <td className="hidden whitespace-nowrap lg:table-cell">{r.unit}</td>
                    <td
                      className="hidden whitespace-nowrap xl:table-cell"
                      title={classifications.find((c) => c.code === r.classificationCode)?.name}
                    >
                      {r.classificationCode ?? '–'}
                    </td>
                    <td className="hidden whitespace-nowrap tabular-nums md:table-cell">{formatDate(r.documentDate)}</td>
                    <td className="hidden whitespace-nowrap 2xl:table-cell">{MEDIUM_LABEL[mediumOf(r)]}</td>
                    <td className="hidden 2xl:table-cell">
                      <LifecycleBadge stage={r.lifecycle} />
                    </td>
                    <td className="hidden sm:table-cell">
                      <VerificationBadge status={r.verification} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {pages > 1 && (
          <div className="flex items-center justify-end gap-1 border-t px-3 py-1.5 text-[13px]">
            <IconButton icon={ChevronLeft} label="Halaman sebelumnya" disabled={page === 1} onClick={() => update({ hal: String(page - 1) }, false)} />
            <span className="tabular-nums">
              {page} / {pages}
            </span>
            <IconButton icon={ChevronRight} label="Halaman berikutnya" disabled={page === pages} onClick={() => update({ hal: String(page + 1) }, false)} />
          </div>
        )}
      </Panel>

      {chosen.length > 0 && (
        <div role="region" aria-label="Tindakan massal" className="sticky bottom-3 z-10 mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-line-strong bg-surface p-2.5 shadow-lg">
          <span className="px-1.5 font-medium">{chosen.length} dipilih</span>
          {can('verifikasi') && (
            <Button size="sm" disabled={busy} onClick={() => void perform('diverifikasi', (r) => service.verify(user, r.id, 'verifikasi'))}>
              Verifikasi
            </Button>
          )}
          {can('validasi') && (
            <Button size="sm" disabled={busy} onClick={() => void perform('divalidasi', (r) => service.verify(user, r.id, 'validasi'))}>
              Validasi
            </Button>
          )}
          {can('arsip.ubah') && (
            <Button size="sm" disabled={busy} onClick={() => setBulk('klasifikasi')}>
              Ubah klasifikasi
            </Button>
          )}
          {can('lokasi.kelola') && (
            <Button size="sm" disabled={busy} onClick={() => setBulk('lokasi')}>
              Pindahkan lokasi
            </Button>
          )}
          <Button size="sm" disabled={busy} onClick={() => exportCsv(chosen)}>
            Ekspor CSV
          </Button>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSelected(new Set())}>
            Batalkan pilihan
          </Button>
        </div>
      )}

      {bulk && (
        <BulkValueDialog
          action={bulk}
          count={chosen.length}
          busy={busy}
          onClose={() => setBulk(null)}
          onApply={(value) =>
            void (bulk === 'lokasi'
              ? perform('dipindahkan', (r) => service.setLocation(user, r.id, value, locations))
              : perform('diperbarui', (r) => service.updateMetadata(user, r.id, r.version, { ...r, classificationCode: value })))
          }
        />
      )}
      {result && <BulkResultDialog result={result} onClose={() => setResult(null)} />}
    </>
  );
}

function BulkValueDialog({
  action,
  count,
  busy,
  onApply,
  onClose,
}: {
  action: BulkAction;
  count: number;
  busy: boolean;
  onApply: (value: string) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState<string | null>(null);
  const isLocation = action === 'lokasi';
  return (
    <Dialog
      title={isLocation ? `Pindahkan ${count} arsip` : `Ubah klasifikasi ${count} arsip`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button variant="primary" disabled={!value || busy} onClick={() => value && onApply(value)}>
            Terapkan
          </Button>
        </>
      }
    >
      {isLocation ? (
        <Field label="Lokasi baru" hint="Arsip digital yang dipilih akan dicatat memiliki dokumen fisik di lokasi ini.">
          <LocationSelect empty="Pilih lokasi" value={value} onChange={setValue} />
        </Field>
      ) : (
        <Field label="Klasifikasi baru" hint="Arsip yang sudah diperiksa akan kembali menunggu verifikasi.">
          <ClassificationSelect empty="Pilih klasifikasi" value={value} onChange={setValue} />
        </Field>
      )}
    </Dialog>
  );
}
