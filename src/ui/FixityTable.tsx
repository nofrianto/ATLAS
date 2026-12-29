import { useState } from 'react';
import { formatDateTime } from '../domain/format';
import type { ArchiveRecord } from '../domain/types';
import { service } from '../services';
import { useApp } from './app-state';
import { runBulk } from './bulk';
import { Button, Panel, Status } from './kit';
import { RecordLink } from './shared';

export function fixityOf(record: ArchiveRecord) {
  const checks = record.files.map((f) => f.fixity);
  if (checks.length === 0) return { tone: 'neutral', label: 'Fisik saja' } as const;
  if (checks.some((c) => c === null)) return { tone: 'warn', label: 'Belum diperiksa' } as const;
  const oldest = checks.map((c) => c!.checkedAt).sort()[0];
  return checks.every((c) => c!.ok)
    ? ({ tone: 'ok', label: `Utuh, ${formatDateTime(oldest)}` } as const)
    : ({ tone: 'danger', label: 'Rusak atau hilang' } as const);
}

/** Dipakai arsip permanen dan arsip vital: keduanya perlu bukti bahwa file tidak berubah. */
export function FixityTable({ records, columns }: { records: ArchiveRecord[]; columns: { label: string; render: (r: ArchiveRecord) => React.ReactNode }[] }) {
  const { user, notify } = useApp();
  const [busy, setBusy] = useState(false);
  const withFiles = records.filter((r) => r.files.length > 0);

  const checkAll = async () => {
    setBusy(true);
    let damaged = 0;
    const result = await runBulk(withFiles, async (r) => {
      if (!(await service.checkFixity(user, r.id))) damaged++;
    });
    setBusy(false);
    const problems = damaged + result.failures.length;
    if (problems > 0) notify(`${problems} arsip bermasalah. Lihat kolom keutuhan.`, 'danger');
    else notify(`${withFiles.length} arsip diperiksa, semua file utuh`);
  };

  return (
    <Panel
      flush
      title={`${records.length} arsip`}
      action={
        withFiles.length > 0 && (
          <Button size="sm" disabled={busy} onClick={() => void checkAll()}>
            {busy ? 'Memeriksa…' : 'Periksa keutuhan semua file'}
          </Button>
        )
      }
    >
      <table className="table-compact">
        <thead>
          <tr>
            <th>Arsip</th>
            {columns.map((c) => (
              <th key={c.label} className="hidden md:table-cell">
                {c.label}
              </th>
            ))}
            <th>Keutuhan file</th>
          </tr>
        </thead>
        <tbody>
          {records.map((r) => {
            const fixity = fixityOf(r);
            return (
              <tr key={r.id}>
                <td className="w-full max-w-0">
                  <RecordLink record={r} />
                </td>
                {columns.map((c) => (
                  <td key={c.label} className="hidden min-w-32 md:table-cell">
                    {c.render(r)}
                  </td>
                ))}
                <td>
                  <Status tone={fixity.tone}>
                    <span className="max-w-28 whitespace-normal sm:max-w-none sm:whitespace-nowrap">{fixity.label}</span>
                  </Status>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Panel>
  );
}
