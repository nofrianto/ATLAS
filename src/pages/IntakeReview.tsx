import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { TEXT_METHOD_LABEL } from '../domain/labels';
import type { IntakeItem } from '../domain/types';
import { intake } from '../intake';
import { awaitsDecision, isRegistrable } from '../intake/manager';
import { useSearchIndex } from '../services/search';
import { useApp, useIntake } from '../ui/app-state';
import { FilePreview } from '../ui/FilePreview';
import { Button, Dialog, Field, IconButton, Notice } from '../ui/kit';
import { MetadataForm } from '../ui/MetadataForm';
import { LocationSelect } from '../ui/shared';

export function IntakeReview({ id, onNavigate, onClose }: { id: string; onNavigate: (id: string) => void; onClose: () => void }) {
  const { user, run } = useApp();
  const items = useIntake();
  const reviewable = items.filter((i) => i.stage === 'siap' || i.id === id);
  const position = reviewable.findIndex((i) => i.id === id);
  const item = reviewable[position];
  const previous = reviewable[position - 1];
  const next = reviewable[position + 1];
  const [showText, setShowText] = useState(false);
  const blob = useMemo(() => intake.getBlob(id), [id]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.altKey) return;
      const target = event.key === 'ArrowRight' ? next : event.key === 'ArrowLeft' ? previous : undefined;
      if (!target) return;
      event.preventDefault();
      onNavigate(target.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, previous, onNavigate]);

  const register = async () => {
    const following = next ?? previous;
    const done = await run(() => intake.register(id, user), item.decision === 'lampirkan' ? 'File dilampirkan' : 'Arsip didaftarkan');
    if (!done) return;
    if (following) onNavigate(following.id);
    else onClose();
  };

  return (
    <Dialog
      size="full"
      title={item.name}
      onClose={onClose}
      footer={
        <>
          <div className="mr-auto flex items-center">
            <IconButton icon={ChevronLeft} label="File sebelumnya (Alt ←)" disabled={!previous} onClick={() => onNavigate(previous.id)} />
            <span className="px-1 text-[13px] text-muted tabular-nums">
              {position + 1} dari {reviewable.length}
            </span>
            <IconButton icon={ChevronRight} label="File berikutnya (Alt →)" disabled={!next} onClick={() => onNavigate(next.id)} />
          </div>
          {item.decision !== 'lewati' && (
            <Button
              onClick={() => {
                intake.decide(id, 'lewati');
                if (next) onNavigate(next.id);
                else onClose();
              }}
            >
              Lewati file ini
            </Button>
          )}
          <Button variant="primary" disabled={!isRegistrable(item)} onClick={() => void register()}>
            {item.decision === 'lampirkan' ? 'Lampirkan ke arsip' : 'Daftarkan arsip'}
          </Button>
        </>
      }
    >
      <div className="grid h-full lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="flex h-[45dvh] min-h-0 flex-col border-b bg-bg lg:h-full lg:border-r lg:border-b-0">
          <div className="flex items-center gap-1 border-b bg-surface px-2 py-1.5 text-[13px]">
            {([false, true] as const).map((value) => (
              <button
                key={String(value)}
                type="button"
                aria-pressed={showText === value}
                onClick={() => setShowText(value)}
                className={`h-7 rounded px-2.5 ${showText === value ? 'bg-tint font-medium' : 'text-muted hover:text-ink'}`}
              >
                {value ? 'Teks terbaca' : 'Pratinjau'}
              </button>
            ))}
            <span className="ml-auto truncate px-2 text-xs text-muted">
              {TEXT_METHOD_LABEL[item.textMethod]}
              {item.ocrConfidence !== null && `, keyakinan ${item.ocrConfidence}%`}
            </span>
          </div>
          <div className="min-h-0 flex-1">
            {showText ? (
              <pre className="h-full overflow-auto bg-surface p-4 font-mono text-xs whitespace-pre-wrap" tabIndex={0}>
                {item.text || 'Tidak ada teks yang terbaca dari file ini.'}
              </pre>
            ) : (
              blob && <FilePreview blob={blob} format={item.format} name={item.name} />
            )}
          </div>
        </div>
        <div className="min-h-0 space-y-5 p-5 lg:overflow-y-auto">
          {item.error && <Notice tone="danger">{item.error}</Notice>}
          {item.warnings.map((w) => (
            <Notice key={w} tone="warn">
              {w}
            </Notice>
          ))}
          <DuplicateDecision item={item} />
          {item.decision !== 'lampirkan' && (
            <>
              <MetadataForm
                key={item.id}
                value={item.meta}
                onChange={(patch) => intake.updateMeta(id, patch)}
                provenance={item.provenance}
                suggestions={item.suggestions}
              />
              <Field label="Lokasi arsip fisik" hint="Isi bila dokumen aslinya juga disimpan">
                <LocationSelect empty="Tidak ada fisik" value={item.locationId} onChange={(value) => intake.setLocation(id, value)} />
              </Field>
            </>
          )}
          <p className="text-xs break-all text-muted">SHA-256 {item.sha256}</p>
        </div>
      </div>
    </Dialog>
  );
}

function DuplicateDecision({ item }: { item: IntakeItem }) {
  const { records } = useApp();
  const queue = useIntake();
  const [picking, setPicking] = useState(false);
  const identical = item.matches.some((m) => m.kind === 'identik');
  const strong = awaitsDecision(item);

  if (item.matches.length === 0 && item.decision === null) {
    return picking ? (
      <RecordPicker item={item} onClose={() => setPicking(false)} />
    ) : (
      <p className="text-[13px] text-muted">
        Tidak ada duplikat yang terdeteksi.{' '}
        <button type="button" className="font-medium text-link hover:underline" onClick={() => setPicking(true)}>
          Lampirkan ke arsip yang sudah ada
        </button>
      </p>
    );
  }

  const describe = (match: IntakeItem['matches'][number]) => {
    if (match.target === 'antrean') {
      return { title: queue.find((q) => q.id === match.targetId)?.name ?? 'File lain', sub: 'File lain di antrean ini', canAttach: false };
    }
    const record = records.find((r) => r.id === match.targetId);
    if (!record) return { title: 'Arsip dengan akses terbatas', sub: match.targetId, canAttach: false };
    const gone = record.lifecycle === 'musnah';
    return {
      title: record.title,
      sub: gone ? `${record.id}, sudah dimusnahkan` : record.files.length === 0 ? `${record.id}, arsip fisik tanpa file digital` : record.id,
      canAttach: match.kind !== 'identik' && !gone && !record.disposal,
    };
  };

  return (
    <section className={`rounded-md border border-l-4 p-3 ${strong ? 'border-l-warn' : 'border-l-line-strong'}`} aria-label="Pemeriksaan duplikat">
      <h3 className="font-semibold">
        {item.decision === 'baru'
          ? 'Didaftarkan sebagai arsip tersendiri'
          : item.decision === 'lampirkan'
            ? `Dilampirkan ke ${item.attachTo}`
            : item.decision === 'lewati'
              ? 'Dilewati, tidak didaftarkan'
              : identical
                ? 'File yang sama persis sudah ada'
                : strong
                  ? 'Kemungkinan dokumen yang sama'
                  : 'Ada dokumen yang agak mirip'}
      </h3>
      {item.decision === null ? (
        <>
          <ul className="mt-2 space-y-2">
            {item.matches.map((match) => {
              const target = describe(match);
              return (
                <li key={match.targetId} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-[13px]">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="font-medium">{target.title}</p>
                    <p className="text-xs text-muted tabular-nums">{target.sub}</p>
                    <p className="text-xs">{match.reasons.join('. ')}</p>
                  </div>
                  {target.canAttach && (
                    <Button size="sm" onClick={() => intake.decide(item.id, 'lampirkan', match.targetId)}>
                      Lampirkan ke arsip ini
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
          {strong && (
            <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
              <Button size="sm" onClick={() => intake.decide(item.id, 'lewati')}>
                Lewati file ini
              </Button>
              <Button size="sm" onClick={() => intake.decide(item.id, 'baru')}>
                {identical ? 'Daftarkan sebagai salinan' : 'Bukan duplikat, daftarkan terpisah'}
              </Button>
            </div>
          )}
        </>
      ) : (
        <button type="button" className="mt-1 text-[13px] font-medium text-link hover:underline" onClick={() => intake.decide(item.id, null)}>
          Ubah keputusan
        </button>
      )}
    </section>
  );
}

function RecordPicker({ item, onClose }: { item: IntakeItem; onClose: () => void }) {
  const { records } = useApp();
  const index = useSearchIndex(records);
  const [query, setQuery] = useState('');
  const results = index
    .search(query)
    .map((hit) => records.find((r) => r.id === hit.id))
    .filter((r) => r !== undefined && r.lifecycle !== 'musnah' && !r.disposal)
    .slice(0, 5);
  return (
    <div className="rounded-md border p-3">
      <Field label="Cari arsip tujuan">
        <input autoFocus className="control" placeholder="Nomor identitas, judul, atau nomor dokumen" value={query} onChange={(e) => setQuery(e.target.value)} />
      </Field>
      <ul className="mt-2 divide-y">
        {results.map(
          (r) =>
            r && (
              <li key={r.id}>
                <button
                  type="button"
                  className="w-full rounded px-1 py-1.5 text-left text-[13px] hover:bg-tint"
                  onClick={() => intake.decide(item.id, 'lampirkan', r.id)}
                >
                  <span className="block font-medium">{r.title}</span>
                  <span className="text-xs text-muted tabular-nums">{r.id}</span>
                </button>
              </li>
            ),
        )}
      </ul>
      {query.length > 1 && results.length === 0 && <p className="mt-2 text-[13px] text-muted">Arsip tidak ditemukan</p>}
      <Button size="sm" className="mt-2" onClick={onClose}>
        Batal
      </Button>
    </div>
  );
}
