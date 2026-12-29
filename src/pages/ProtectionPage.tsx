import { useState } from 'react';
import { SECURITY_LABEL } from '../domain/labels';
import { useApp } from '../ui/app-state';
import { FixityTable } from '../ui/FixityTable';
import { EmptyState, PageHeader, Panel, Status, Tabs } from '../ui/kit';

type Tab = 'vital' | 'terjaga' | 'ditahan';

export function ProtectionPage() {
  const { records } = useApp();
  const [tab, setTab] = useState<Tab>('vital');
  const living = records.filter((r) => r.lifecycle !== 'musnah');
  const lists = {
    vital: living.filter((r) => r.vital),
    terjaga: living.filter((r) => r.safeguarded),
    ditahan: living.filter((r) => r.legalHold),
  };
  const description = {
    vital: 'Arsip yang dibutuhkan agar perusahaan tetap bisa beroperasi setelah bencana.',
    terjaga: 'Arsip yang wajib dijaga keutuhan, keamanan, dan keselamatannya.',
    ditahan: 'Arsip yang tidak boleh dimusnahkan karena masih dibutuhkan, misalnya untuk perkara atau klaim.',
  }[tab];

  return (
    <>
      <PageHeader title="Vital dan terjaga" description="Arsip di sini terkunci dari pemusnahan. Ubah statusnya dari rincian arsip." />
      <Tabs
        label="Jenis perlindungan"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'vital', label: 'Arsip vital', count: lists.vital.length },
          { id: 'terjaga', label: 'Arsip terjaga', count: lists.terjaga.length },
          { id: 'ditahan', label: 'Pemusnahan ditahan', count: lists.ditahan.length },
        ]}
      />
      <p className="mb-3 text-muted">{description}</p>
      {lists[tab].length === 0 ? (
        <Panel>
          <EmptyState title="Belum ada arsip pada kategori ini" />
        </Panel>
      ) : (
        <FixityTable
          records={lists[tab]}
          columns={
            tab === 'ditahan'
              ? [{ label: 'Alasan', render: (r) => r.legalHold?.reason }]
              : [
                  { label: 'Keamanan', render: (r) => SECURITY_LABEL[r.security] },
                  {
                    label: 'Salinan',
                    render: (r) =>
                      r.physical && r.files.length > 0 ? (
                        <Status tone="ok">Digital dan fisik</Status>
                      ) : (
                        <Status tone="warn">{r.physical ? 'Hanya fisik' : 'Hanya digital'}</Status>
                      ),
                  },
                ]
          }
        />
      )}
    </>
  );
}
