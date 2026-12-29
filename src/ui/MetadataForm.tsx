import type { ReactNode } from 'react';
import { DOCUMENT_TYPES, PROVENANCE_LABEL, SECURITY_LABEL, UNITS } from '../domain/labels';
import type { ClassificationSuggestion, DraftMetadata, IntakeItem, MetadataField, SecurityLevel } from '../domain/types';
import { useApp } from './app-state';
import { Field } from './kit';

export const EMPTY_METADATA: DraftMetadata = {
  title: '',
  documentNumber: '',
  documentType: '',
  documentDate: null,
  creator: '',
  unit: '',
  description: '',
  classificationCode: null,
  security: 'biasa',
  tags: [],
};

export function ClassificationSelect({
  value,
  onChange,
  empty = 'Belum ditetapkan',
  ...props
}: {
  value: string | null;
  onChange: (code: string | null) => void;
  empty?: string;
  id?: string;
  'aria-label'?: string;
}) {
  const { classifications } = useApp();
  return (
    <select {...props} className="control" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{empty}</option>
      {classifications.map((c) => (
        <option key={c.code} value={c.code}>
          {c.code} {c.name}
        </option>
      ))}
    </select>
  );
}

export function UnitSelect({
  value,
  onChange,
  empty = 'Pilih unit',
  ...props
}: {
  value: string;
  onChange: (unit: string) => void;
  empty?: string;
  id?: string;
  'aria-label'?: string;
}) {
  return (
    <select {...props} className="control" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{empty}</option>
      {UNITS.map((u) => (
        <option key={u}>{u}</option>
      ))}
    </select>
  );
}

export function MetadataForm({
  value,
  onChange,
  provenance,
  suggestions = [],
}: {
  value: DraftMetadata;
  onChange: (patch: Partial<DraftMetadata>) => void;
  provenance?: IntakeItem['provenance'];
  suggestions?: ClassificationSuggestion[];
}) {
  const { classifications } = useApp();
  const source = (field: MetadataField): ReactNode => {
    const from = provenance?.[field];
    if (from) return PROVENANCE_LABEL[from][0].toUpperCase() + PROVENANCE_LABEL[from].slice(1);
    return provenance ? 'Tidak ditemukan otomatis' : undefined;
  };
  const alternatives = suggestions.filter((s) => s.code !== value.classificationCode);

  return (
    <div className="grid gap-x-4 gap-y-3.5 sm:grid-cols-2">
      <Field label="Judul" required hint={source('title')} className="sm:col-span-2">
        <textarea rows={2} className="control" value={value.title} onChange={(e) => onChange({ title: e.target.value.replace(/\n/g, ' ') })} />
      </Field>
      <Field label="Nomor dokumen" hint={source('documentNumber')}>
        <input className="control" value={value.documentNumber} onChange={(e) => onChange({ documentNumber: e.target.value })} />
      </Field>
      <Field label="Tanggal dokumen" hint={source('documentDate')}>
        <input
          type="date"
          className="control"
          value={value.documentDate ?? ''}
          onChange={(e) => onChange({ documentDate: e.target.value || null })}
        />
      </Field>
      <Field label="Jenis dokumen" hint={source('documentType')}>
        <select className="control" value={value.documentType} onChange={(e) => onChange({ documentType: e.target.value })}>
          <option value="">Belum ditetapkan</option>
          {DOCUMENT_TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </Field>
      <Field label="Pencipta" hint={source('creator')}>
        <input className="control" value={value.creator} onChange={(e) => onChange({ creator: e.target.value })} />
      </Field>
      <Field label="Unit kerja" required hint={provenance ? source('unit') : undefined}>
        <UnitSelect value={value.unit} onChange={(unit) => onChange({ unit })} />
      </Field>
      <Field label="Klasifikasi keamanan">
        <select className="control" value={value.security} onChange={(e) => onChange({ security: e.target.value as SecurityLevel })}>
          {Object.entries(SECURITY_LABEL).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <div className="sm:col-span-2">
        <Field label="Klasifikasi" hint={source('classificationCode')}>
          <ClassificationSelect value={value.classificationCode} onChange={(classificationCode) => onChange({ classificationCode })} />
        </Field>
        {alternatives.length > 0 && (
          <div className="mt-2">
            <p className="text-xs text-muted">Saran lokal dari kecocokan kata kunci, bukan model AI</p>
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {alternatives.map((s) => (
                <li key={s.code}>
                  <button
                    type="button"
                    onClick={() => onChange({ classificationCode: s.code })}
                    className="rounded-md border border-line-strong px-2 py-1 text-left text-xs hover:bg-tint"
                  >
                    <span className="font-medium">
                      {s.code} {classifications.find((c) => c.code === s.code)?.name}
                    </span>
                    <span className="block text-muted">Kata: {s.matched.slice(0, 4).join(', ')}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <Field label="Uraian" className="sm:col-span-2">
        <textarea rows={2} className="control" value={value.description} onChange={(e) => onChange({ description: e.target.value })} />
      </Field>
      <TagsField value={value.tags} onChange={(tags) => onChange({ tags })} />
    </div>
  );
}

function TagsField({ value, onChange }: { value: string[]; onChange: (tags: string[]) => void }) {
  return (
    <Field label="Tag" hint="Pisahkan dengan koma" className="sm:col-span-2">
      <input
        key={value.join(',')}
        className="control"
        defaultValue={value.join(', ')}
        onBlur={(e) => {
          const tags = [...new Set(e.target.value.split(',').map((t) => t.trim()).filter(Boolean))];
          if (tags.join() !== value.join()) onChange(tags);
        }}
      />
    </Field>
  );
}
