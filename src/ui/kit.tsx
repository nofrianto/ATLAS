import { X, type LucideIcon } from 'lucide-react';
import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type ReactElement,
  type ReactNode,
  cloneElement,
} from 'react';
import type { LifecycleStage, VerificationStatus } from '../domain/types';
import { LIFECYCLE_LABEL, VERIFICATION_LABEL } from '../domain/labels';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const VARIANT: Record<Variant, string> = {
  primary: 'bg-primary text-white hover:bg-primary-hover',
  secondary: 'border border-line-strong bg-surface text-ink hover:bg-surface-2',
  ghost: 'text-link hover:bg-tint',
  danger: 'bg-danger-solid text-white hover:brightness-90',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  className = '',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md'; icon?: LucideIcon }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 ${
        size === 'sm' ? 'h-8 px-2.5 text-[13px]' : 'h-9 px-3.5 text-sm'
      } ${VARIANT[variant]} ${className}`}
    >
      {Icon && <Icon size={16} aria-hidden />}
      {children}
    </button>
  );
}

export function IconButton({
  icon: Icon,
  label,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={`inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-40 ${className}`}
    >
      <Icon size={18} aria-hidden />
    </button>
  );
}

type Tone = 'ok' | 'warn' | 'danger' | 'neutral' | 'info';
const DOT: Record<Tone, string> = {
  ok: 'bg-ok',
  warn: 'bg-warn',
  danger: 'bg-danger',
  neutral: 'bg-neutral',
  info: 'bg-primary',
};

export function Status({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className={`size-2 shrink-0 rounded-full ${DOT[tone]}`} aria-hidden />
      {children}
    </span>
  );
}

const VERIFICATION_TONE: Record<VerificationStatus, Tone> = {
  menunggu: 'warn',
  perbaikan: 'danger',
  terverifikasi: 'info',
  tervalidasi: 'ok',
};
export const VerificationBadge = ({ status }: { status: VerificationStatus }) => (
  <Status tone={VERIFICATION_TONE[status]}>{VERIFICATION_LABEL[status]}</Status>
);

const LIFECYCLE_TONE: Record<LifecycleStage, Tone> = { aktif: 'info', inaktif: 'neutral', permanen: 'ok', musnah: 'danger' };
export const LifecycleBadge = ({ stage }: { stage: LifecycleStage }) => (
  <Status tone={LIFECYCLE_TONE[stage]}>{LIFECYCLE_LABEL[stage]}</Status>
);

export function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-5 items-center rounded border bg-surface-2 px-1.5 text-xs whitespace-nowrap text-muted">
      {children}
    </span>
  );
}

export const SampleTag = () => <Tag>Data contoh</Tag>;

export function Panel({
  title,
  action,
  children,
  flush = false,
  className = '',
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  flush?: boolean;
  className?: string;
}) {
  return (
    <section className={`flex min-w-0 flex-col rounded-lg border bg-surface ${className}`}>
      {title && (
        <header className="flex min-h-12 items-center justify-between gap-3 border-b px-4 py-2">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          {action}
        </header>
      )}
      <div className={`flex-1 ${flush ? 'overflow-x-auto' : 'p-4'}`}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  useEffect(() => {
    document.title = `${title} · ARSIKA`;
  }, [title]);
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Field({
  label,
  hint,
  required,
  children,
  className = '',
}: {
  label: string;
  hint?: ReactNode;
  required?: boolean;
  children: ReactElement<{ id?: string; 'aria-describedby'?: string; 'aria-required'?: boolean }>;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="mb-1 block text-[13px] font-medium">
        {label}
        {required && <span className="text-danger-ink"> *</span>}
      </label>
      {cloneElement(children, {
        id,
        'aria-describedby': hint ? `${id}-hint` : undefined,
        'aria-required': required || undefined,
      })}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-4 py-12 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-md text-muted">{children}</div>}
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: { id: T; label: string; count?: number }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="mb-4 flex gap-1 overflow-x-auto border-b">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          aria-pressed={tab.id === value}
          onClick={() => onChange(tab.id)}
          className={`-mb-px h-10 shrink-0 border-b-2 px-3 font-medium whitespace-nowrap outline-offset-[-2px] ${
            tab.id === value ? 'border-primary text-ink' : 'border-transparent text-muted hover:text-ink'
          }`}
        >
          {tab.label}
          {tab.count !== undefined && <span className="ml-1.5 text-muted tabular-nums">{tab.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Dialog({
  title,
  onClose,
  children,
  footer,
  size = 'md',
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'md' | 'lg' | 'full';
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  const width = { md: 'sm:max-w-lg', lg: 'sm:max-w-3xl', full: 'sm:max-w-[1240px] sm:h-[calc(100dvh-3rem)]' }[size];
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        if (event.target !== ref.current) return;
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === ref.current) onClose();
      }}
      className={`m-auto max-h-dvh w-full max-w-full overflow-hidden rounded-none bg-surface text-ink shadow-2xl sm:max-h-[calc(100dvh-3rem)] sm:w-[calc(100%-3rem)] sm:rounded-lg ${
        size === 'full' ? 'h-dvh' : ''
      } ${width}`}
    >
      <div className="flex h-full max-h-[inherit] flex-col">
        <header className="flex items-center justify-between gap-3 border-b py-2 pr-2 pl-5">
          <h2 id={titleId} className="min-w-0 truncate text-base font-semibold">
            {title}
          </h2>
          <IconButton icon={X} label="Tutup" onClick={onClose} />
        </header>
        <div className={`min-h-0 flex-1 overflow-y-auto ${size === 'full' ? '' : 'p-5'}`}>{children}</div>
        {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t px-5 py-3">{footer}</footer>}
      </div>
    </dialog>
  );
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(value * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-1.5 w-full overflow-hidden rounded-full bg-line"
    >
      <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${Math.round(value * 100)}%` }} />
    </div>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'danger'; children: ReactNode }) {
  const color = { info: 'border-l-primary', warn: 'border-l-warn', danger: 'border-l-danger' }[tone];
  return <div className={`rounded-md border border-l-4 bg-surface-2 px-3 py-2 text-[13px] ${color}`}>{children}</div>;
}

export function DescriptionList({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-2 text-[13px]">
      {items.map(([term, value]) => (
        <div key={term} className="contents">
          <dt className="text-muted">{term}</dt>
          <dd className="min-w-0 break-words">{value || '–'}</dd>
        </div>
      ))}
    </dl>
  );
}
