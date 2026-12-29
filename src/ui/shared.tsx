import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { computeRetention, type RetentionStatus } from '../domain/retention';
import type { ArchiveRecord } from '../domain/types';
import { useApp } from './app-state';
import { Button, Dialog, Field, SampleTag } from './kit';

export function useRetention(): (record: ArchiveRecord) => RetentionStatus {
  const { classifications, today } = useApp();
  const byCode = new Map(classifications.map((c) => [c.code, c]));
  return (record) => computeRetention(record, byCode.get(record.classificationCode ?? ''), today);
}

export function RecordLink({ record, sub }: { record: ArchiveRecord; sub?: ReactNode }) {
  return (
    <div className="min-w-0">
      {/* Di layar sempit judul boleh dua baris dan penanda turun ke bawahnya. */}
      <div className="min-w-0 lg:flex lg:items-center lg:gap-2">
        <Link to={`/arsip/${record.id}`} className="line-clamp-2 font-medium text-ink hover:text-link hover:underline lg:block lg:truncate">
          {record.title}
        </Link>
        {record.sample && (
          <span className="my-0.5 block shrink-0 lg:my-0">
            <SampleTag />
          </span>
        )}
      </div>
      <p className="truncate text-xs text-muted tabular-nums">{sub ?? record.id}</p>
    </div>
  );
}

/** Dialog singkat untuk alasan atau konfirmasi sebelum tindakan dijalankan. */
export function ReasonDialog({
  title,
  description,
  label = 'Alasan',
  required = false,
  confirmLabel,
  danger = false,
  confirmText,
  onConfirm,
  onClose,
}: {
  title: string;
  description?: ReactNode;
  label?: string | null;
  required?: boolean;
  confirmLabel: string;
  danger?: boolean;
  /** Bila diisi, pengguna harus mengetik teks ini lebih dulu. */
  confirmText?: string;
  onConfirm: (reason: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const blocked = busy || (required && !reason.trim()) || (confirmText !== undefined && typed.trim() !== confirmText);
  return (
    <Dialog
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            disabled={blocked}
            onClick={async () => {
              setBusy(true);
              const done = await onConfirm(reason);
              setBusy(false);
              if (done) onClose();
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {description && <div>{description}</div>}
        {label && (
          <Field label={label} required={required}>
            <textarea rows={3} className="control" value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        )}
        {confirmText !== undefined && (
          <Field label={`Ketik ${confirmText} untuk melanjutkan`} required>
            <input className="control" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </Field>
        )}
      </div>
    </Dialog>
  );
}

export function LocationSelect({
  value,
  onChange,
  empty,
  ...props
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  empty: string;
  id?: string;
}) {
  const { locations } = useApp();
  return (
    <select {...props} className="control" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{empty}</option>
      {[...locations]
        .sort((a, b) => a.code.localeCompare(b.code))
        .map((l) => (
          <option key={l.id} value={l.id}>
            {l.code} ({l.building})
          </option>
        ))}
    </select>
  );
}
