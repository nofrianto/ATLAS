import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { DraftMetadata, PhysicalHolding } from '../domain/types';
import { service } from '../services';
import { useApp } from '../ui/app-state';
import { Button, Dialog, Field } from '../ui/kit';
import { EMPTY_METADATA, MetadataForm } from '../ui/MetadataForm';
import { LocationSelect } from '../ui/shared';

export function PhysicalForm({ onClose }: { onClose: () => void }) {
  const { user, run } = useApp();
  const navigate = useNavigate();
  const [meta, setMeta] = useState<DraftMetadata>({ ...EMPTY_METADATA, unit: user.unit });
  const [physical, setPhysical] = useState<PhysicalHolding>({ locationId: null, quantity: '1 berkas', condition: 'baik', loan: null });
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    let id = '';
    const done = await run(async () => {
      id = await service.registerPhysical(user, meta, physical);
    }, 'Arsip fisik didaftarkan');
    setBusy(false);
    if (done) void navigate(`/arsip/${id}`);
  };

  return (
    <Dialog
      size="lg"
      title="Daftarkan arsip fisik"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button variant="primary" disabled={busy || !meta.title.trim() || !meta.unit} onClick={() => void save()}>
            Daftarkan arsip
          </Button>
        </>
      }
    >
      <p className="mb-4 text-muted">Pindaiannya bisa dilampirkan nanti ke nomor identitas yang sama.</p>
      <MetadataForm value={meta} onChange={(patch) => setMeta((m) => ({ ...m, ...patch }))} />
      <div className="mt-5 grid gap-x-4 gap-y-3.5 border-t pt-4 sm:grid-cols-3">
        <Field label="Lokasi">
          <LocationSelect empty="Belum ditempatkan" value={physical.locationId} onChange={(locationId) => setPhysical({ ...physical, locationId })} />
        </Field>
        <Field label="Jumlah">
          <input className="control" value={physical.quantity} onChange={(e) => setPhysical({ ...physical, quantity: e.target.value })} />
        </Field>
        <Field label="Kondisi">
          <select
            className="control"
            value={physical.condition}
            onChange={(e) => setPhysical({ ...physical, condition: e.target.value as PhysicalHolding['condition'] })}
          >
            <option value="baik">Baik</option>
            <option value="rapuh">Rapuh</option>
            <option value="rusak">Rusak</option>
          </select>
        </Field>
      </div>
    </Dialog>
  );
}
