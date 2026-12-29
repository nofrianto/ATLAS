import { ChevronRight, Upload } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { formatDateTime, formatNumber } from '../domain/format';
import { mediumOf } from '../domain/record';
import { awaitsDecision } from '../intake/manager';
import { useApp, useAudit, useIntake } from '../ui/app-state';
import { Button, EmptyState, PageHeader, Panel, SampleTag, VerificationBadge } from '../ui/kit';
import { RecordLink, useRetention } from '../ui/shared';

const monthLabel = new Intl.DateTimeFormat('id-ID', { month: 'short', timeZone: 'Asia/Jakarta' });
const monthLong = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });

function lastMonths(today: string, count: number) {
  const [year, month] = today.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(Date.UTC(year, month - count + i, 15));
    return { key: date.toISOString().slice(0, 7), short: monthLabel.format(date), long: monthLong.format(date) };
  });
}

export function DashboardPage() {
  const { records, can, today, hasSample } = useApp();
  const items = useIntake();
  const audit = useAudit();
  const retention = useRetention();
  const navigate = useNavigate();

  const living = records.filter((r) => r.lifecycle !== 'musnah');
  const due = living.filter((r) => !r.disposal).map((r) => retention(r).due);
  const count = (test: (r: (typeof records)[number]) => boolean) => living.filter(test).length;

  const tasks = [
    { label: 'Unggahan menunggu keputusan duplikat', count: items.filter(awaitsDecision).length, to: '/unggah', late: true },
    { label: 'Pinjaman fisik melewati batas kembali', count: count((r) => !!r.physical?.loan && r.physical.loan.due < today), to: '/lokasi?tampil=pinjaman', late: true },
    { label: 'Arsip menunggu verifikasi', count: count((r) => r.verification === 'menunggu'), to: '/verifikasi' },
    { label: 'Arsip menunggu validasi', count: count((r) => r.verification === 'terverifikasi'), to: '/verifikasi?tab=terverifikasi' },
    { label: 'Arsip perlu perbaikan', count: count((r) => r.verification === 'perbaikan'), to: '/verifikasi?tab=perbaikan' },
    { label: 'Masa aktif berakhir, pindahkan ke inaktif', count: due.filter((d) => d === 'pindah_inaktif').length, to: '/retensi' },
    { label: 'Masa retensi berakhir, tentukan nasib akhir', count: due.filter((d) => ['usul_musnah', 'serah_permanen', 'nilai_kembali'].includes(d)).length, to: '/retensi' },
    { label: 'Usulan pemusnahan menunggu persetujuan', count: count((r) => r.disposal?.state === 'diusulkan'), to: '/retensi?tab=usulan' },
  ].filter((t) => t.count > 0);

  const stats: [string, number, string][] = [
    ['Total arsip', living.length, '/arsip'],
    ['Digital', count((r) => mediumOf(r) === 'digital'), '/arsip?medium=digital'],
    ['Fisik', count((r) => mediumOf(r) === 'fisik'), '/arsip?medium=fisik'],
    ['Digital dan fisik', count((r) => mediumOf(r) === 'hibrida'), '/arsip?medium=hibrida'],
    ['Vital dan terjaga', count((r) => r.vital || r.safeguarded), '/perlindungan'],
    ['Permanen', count((r) => r.lifecycle === 'permanen'), '/permanen'],
  ];

  const months = lastMonths(today, 6).map((m) => ({ ...m, total: records.filter((r) => r.createdAt.startsWith(m.key)).length }));
  const peak = Math.max(1, ...months.map((m) => m.total));
  const units = [...Map.groupBy(living, (r) => r.unit)]
    .map(([unit, list]) => ({ unit, total: list.length }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 8);
  const recent = [...records].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6);

  return (
    <>
      <PageHeader
        title="Dasbor"
        description={hasSample ? 'Sebagian angka berasal dari data contoh. Hapus lewat Pengaturan.' : undefined}
        actions={
          can('arsip.daftar') && (
            <Button variant="primary" icon={Upload} onClick={() => void navigate('/unggah')}>
              Unggah dokumen
            </Button>
          )
        }
      />

      <ul className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-line sm:grid-cols-3 xl:grid-cols-6">
        {stats.map(([label, value, to]) => (
          <li key={label} className="bg-surface">
            <Link to={to} className="block h-full px-4 py-3.5 outline-offset-[-3px] hover:bg-surface-2">
              <span className="block text-[13px] text-muted">{label}</span>
              <span className="mt-0.5 block text-2xl font-semibold tracking-tight tabular-nums">{formatNumber(value)}</span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="grid gap-5 xl:grid-cols-3">
        <Panel title="Perlu tindakan" flush className="xl:col-span-2">
          {tasks.length === 0 ? (
            <EmptyState title="Tidak ada pekerjaan yang tertunda">Tugas verifikasi, retensi, dan pinjaman akan muncul di sini.</EmptyState>
          ) : (
            <ul className="divide-y">
              {tasks.map((task) => (
                <li key={task.label}>
                  <Link to={task.to} className="flex min-h-12 items-center gap-4 px-4 outline-offset-[-3px] hover:bg-surface-2">
                    <span className={`w-8 text-right text-lg font-semibold tabular-nums ${task.late ? 'text-danger-ink' : ''}`}>{task.count}</span>
                    <span className="flex-1 py-2">{task.label}</span>
                    <ChevronRight size={16} className="text-muted" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Arsip terdaftar per bulan">
          <ol className="flex h-full min-h-52 items-end gap-3">
            {months.map((m) => (
              <li key={m.key} className="flex h-full flex-1 flex-col justify-end text-center" aria-label={`${m.long}: ${m.total} arsip`}>
                <span className="mb-1 text-xs tabular-nums">{m.total}</span>
                <span className="mx-auto w-full max-w-11 rounded-t-sm bg-primary" style={{ height: `${(m.total / peak) * 76}%`, minHeight: 2 }} />
                <span className="mt-1.5 border-t pt-1.5 text-xs text-muted">{m.short}</span>
              </li>
            ))}
          </ol>
        </Panel>

        <Panel title="Terakhir didaftarkan" flush className="xl:col-span-2" action={<Link to="/arsip" className="text-[13px] font-medium text-link hover:underline">Lihat semua</Link>}>
          {recent.length === 0 ? (
            <EmptyState title="Belum ada arsip">Unggah dokumen pertama untuk memulai.</EmptyState>
          ) : (
            <table className="table-compact">
              <tbody>
                {recent.map((r) => (
                  <tr key={r.id}>
                    <td className="max-w-0">
                      <RecordLink record={r} />
                    </td>
                    <td className="hidden w-px whitespace-nowrap text-muted md:table-cell">{r.unit}</td>
                    <td className="w-px whitespace-nowrap">
                      <VerificationBadge status={r.verification} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>

        <Panel title="Arsip per unit kerja">
          {units.length === 0 && <p className="text-muted">Belum ada data.</p>}
          <ul className="space-y-2.5">
            {units.map(({ unit, total }) => (
              <li key={unit}>
                <Link to={`/arsip?unit=${encodeURIComponent(unit)}`} className="group block text-[13px]">
                  <span className="flex justify-between gap-3">
                    <span className="truncate group-hover:underline">{unit}</span>
                    <span className="tabular-nums">{total}</span>
                  </span>
                  <span className="mt-1 block h-1.5 rounded-full bg-line">
                    <span className="block h-full rounded-full bg-primary" style={{ width: `${(total / units[0].total) * 100}%` }} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>

        {can('audit.lihat') && (
          <Panel title="Aktivitas terbaru" flush className="xl:col-span-3" action={<Link to="/audit" className="text-[13px] font-medium text-link hover:underline">Buka jejak audit</Link>}>
            <table className="table-compact">
              <tbody>
                {(audit ?? []).slice(0, 6).map((e) => (
                  <tr key={e.seq}>
                    <td className="hidden w-px whitespace-nowrap text-muted tabular-nums sm:table-cell">{formatDateTime(e.at)}</td>
                    <td className="max-w-0">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate">
                          <span className="font-medium">{e.action}</span> <span className="text-muted">{e.summary}</span>
                        </span>
                        {e.sample && <SampleTag />}
                      </span>
                    </td>
                    <td className="w-px whitespace-nowrap">{e.userName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        )}
      </div>
    </>
  );
}
