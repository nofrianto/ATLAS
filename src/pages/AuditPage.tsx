import { Download, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { store } from '../data';
import { findBrokenEntry } from '../domain/audit';
import { formatDateTime, formatNumber, todayIso } from '../domain/format';
import { ROLE_LABEL } from '../domain/labels';
import { toCsv } from '../domain/record';
import { service } from '../services';
import { useApp, useAudit } from '../ui/app-state';
import { saveBlob } from '../ui/bulk';
import { Button, EmptyState, Notice, PageHeader, Panel, SampleTag } from '../ui/kit';

const STEP = 50;

export function AuditPage() {
  const { user, can, run } = useApp();
  const entries = useAudit();
  const [query, setQuery] = useState('');
  const [actor, setActor] = useState('');
  const [action, setAction] = useState('');
  const [limit, setLimit] = useState(STEP);
  const [check, setCheck] = useState<{ broken: number | null; total: number } | null>(null);

  if (!can('audit.lihat')) {
    return (
      <>
        <PageHeader title="Jejak audit" />
        <Notice tone="warn">Peran Anda tidak memiliki izin melihat jejak audit.</Notice>
      </>
    );
  }

  const all = entries ?? [];
  const needle = query.trim().toLowerCase();
  const filtered = all.filter(
    (e) =>
      (!actor || e.userName === actor) &&
      (!action || e.action === action) &&
      (!needle || `${e.targetId} ${e.summary} ${e.action}`.toLowerCase().includes(needle)),
  );

  const verify = async () => {
    const chain = await store.listAudit();
    setCheck({ broken: findBrokenEntry(chain), total: chain.filter((e) => !e.sample).length });
  };
  const exportCsv = () =>
    void run(async () => {
      const rows = filtered.map((e) => [
        e.at,
        e.userName,
        ROLE_LABEL[e.role],
        e.action,
        e.targetId,
        e.summary,
        (e.changes ?? []).map((c) => `${c.field}: ${c.from} → ${c.to}`).join('; '),
        e.sample ? 'Data contoh' : e.hash,
      ]);
      saveBlob(
        new Blob(['\ufeff', toCsv([['Waktu (UTC)', 'Pengguna', 'Peran', 'Tindakan', 'Objek', 'Keterangan', 'Perubahan', 'Hash'], ...rows])], { type: 'text/csv;charset=utf-8' }),
        `jejak-audit-${todayIso()}.csv`,
      );
      await service.log(user, { action: 'Mengekspor jejak audit', targetType: 'sistem', targetId: 'jejak-audit', summary: `${rows.length} entri ke CSV` });
    }, 'Jejak audit diekspor');

  return (
    <>
      <PageHeader
        title="Jejak audit"
        description="Setiap entri terikat hash ke entri sebelumnya, sehingga perubahan diam-diam bisa terdeteksi."
        actions={
          <>
            <Button icon={ShieldCheck} onClick={() => void verify()}>
              Periksa rantai audit
            </Button>
            <Button icon={Download} disabled={filtered.length === 0} onClick={exportCsv}>
              Ekspor CSV
            </Button>
          </>
        }
      />
      {check && (
        <div className="mb-4" role="status">
          <Notice tone={check.broken === null ? 'info' : 'danger'}>
            {check.broken === null
              ? `Rantai utuh. ${formatNumber(check.total)} entri diperiksa, entri contoh tidak termasuk.`
              : `Rantai rusak mulai entri ${check.broken}. Entri itu diubah atau ada entri yang hilang.`}
          </Notice>
        </div>
      )}
      <Panel flush>
        <div className="grid gap-2 border-b p-3 sm:grid-cols-[1fr_14rem_16rem]">
          <input type="search" aria-label="Cari jejak audit" placeholder="Cari nomor arsip atau keterangan" className="control" value={query} onChange={(e) => setQuery(e.target.value)} />
          <select aria-label="Pengguna" className="control" value={actor} onChange={(e) => setActor(e.target.value)}>
            <option value="">Semua pengguna</option>
            {[...new Set(all.map((e) => e.userName))].sort().map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <select aria-label="Tindakan" className="control" value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="">Semua tindakan</option>
            {[...new Set(all.map((e) => e.action))].sort().map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </div>
        {entries && filtered.length === 0 ? (
          <EmptyState title="Tidak ada entri yang cocok" />
        ) : (
          <table className="table-compact">
            <thead>
              <tr>
                <th className="hidden sm:table-cell">Waktu</th>
                <th className="hidden md:table-cell">Pengguna</th>
                <th>Tindakan</th>
                <th className="hidden lg:table-cell">Objek</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, limit).map((e) => (
                <tr key={e.seq} className="align-top">
                  <td className="hidden whitespace-nowrap tabular-nums sm:table-cell">{formatDateTime(e.at)}</td>
                  <td className="hidden whitespace-nowrap md:table-cell">
                    {e.userName}
                    <p className="text-xs text-muted">{ROLE_LABEL[e.role]}</p>
                  </td>
                  <td className="w-full max-w-0">
                    <p className="flex items-center gap-2">
                      <span className="font-medium">{e.action}</span>
                      {e.sample && <SampleTag />}
                    </p>
                    <p className="text-xs break-words text-muted">
                      {e.changes?.length ? e.changes.map((c) => `${c.field}: ${c.from} → ${c.to}`).join('; ') : e.summary}
                    </p>
                    <p className="text-xs text-muted md:hidden">
                      {e.userName}, {formatDateTime(e.at)}
                    </p>
                  </td>
                  <td className="hidden whitespace-nowrap tabular-nums lg:table-cell">
                    {e.targetType === 'arsip' ? (
                      <Link to={`/arsip/${e.targetId}`} className="text-link hover:underline">
                        {e.targetId}
                      </Link>
                    ) : (
                      e.targetType === 'pengguna' ? 'Akun pengguna' : e.targetId
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {filtered.length > limit && (
          <div className="border-t p-3 text-center">
            <Button size="sm" onClick={() => setLimit((l) => l + STEP)}>
              Tampilkan {Math.min(STEP, filtered.length - limit)} entri berikutnya
            </Button>
          </div>
        )}
      </Panel>
    </>
  );
}
