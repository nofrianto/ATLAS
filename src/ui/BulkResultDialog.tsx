import type { BulkResult } from './bulk';
import { Button, Dialog } from './kit';

export function BulkResultDialog({ result, onClose }: { result: BulkResult; onClose: () => void }) {
  return (
    <Dialog title="Sebagian arsip tidak diproses" onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Tutup</Button>}>
      <p>
        {result.succeeded} berhasil, {result.failures.length} tidak diproses.
      </p>
      <ul className="mt-3 divide-y">
        {result.failures.map((f) => (
          <li key={f.id} className="py-2 text-[13px]">
            <p className="font-medium">{f.title}</p>
            <p className="text-xs text-muted tabular-nums">{f.id}</p>
            <p className="text-danger-ink">{f.reason}</p>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
