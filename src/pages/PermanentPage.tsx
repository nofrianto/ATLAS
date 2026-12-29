import { FORMAT_LABEL } from '../domain/labels';
import type { ArchiveRecord } from '../domain/types';
import { useApp } from '../ui/app-state';
import { FixityTable } from '../ui/FixityTable';
import { EmptyState, PageHeader, Panel, Status } from '../ui/kit';

/** Format terbuka dan terdokumentasi lebih aman dibaca puluhan tahun ke depan. */
const DURABLE = new Set(['pdf', 'tiff', 'png', 'teks']);

function formatRisk(record: ArchiveRecord) {
  if (record.files.length === 0) return <Status tone="warn">Belum didigitalkan</Status>;
  const risky = record.files.filter((f) => !DURABLE.has(f.format));
  if (risky.length === 0) return <Status tone="ok">Format awet</Status>;
  return <Status tone="warn">Pertimbangkan konversi {[...new Set(risky.map((f) => FORMAT_LABEL[f.format]))].join(', ')}</Status>;
}

export function PermanentPage() {
  const { records, locations } = useApp();
  const permanent = records.filter((r) => r.lifecycle === 'permanen').sort((a, b) => (a.documentDate ?? '').localeCompare(b.documentDate ?? ''));
  return (
    <>
      <PageHeader title="Arsip permanen" description="Arsip yang dilestarikan dan tidak bisa dimusnahkan. Periksa keutuhan filenya secara berkala." />
      {permanent.length === 0 ? (
        <Panel>
          <EmptyState title="Belum ada arsip permanen">Tetapkan arsip permanen dari layar retensi atau rincian arsip.</EmptyState>
        </Panel>
      ) : (
        <FixityTable
          records={permanent}
          columns={[
            { label: 'Tahun', render: (r) => r.documentDate?.slice(0, 4) ?? '–' },
            { label: 'Pelestarian digital', render: formatRisk },
            {
              label: 'Fisik',
              render: (r) =>
                r.physical ? `${locations.find((l) => l.id === r.physical?.locationId)?.code ?? 'Belum ditempatkan'}, ${r.physical.condition}` : 'Tidak ada',
            },
          ]}
        />
      )}
    </>
  );
}
