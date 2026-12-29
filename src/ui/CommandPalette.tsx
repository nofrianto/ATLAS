import { CornerDownLeft, FileText, Moon, Keyboard, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router';
import { tokenize } from '../domain/duplicates';
import { useSearchIndex } from '../services/search';
import { useApp } from './app-state';
import { NAV_ITEMS } from './navigation';

interface Entry {
  id: string;
  group: 'Arsip' | 'Perintah';
  icon: LucideIcon;
  label: string;
  detail: string;
  run: () => void;
}

export function CommandPalette({ onClose, onHelp }: { onClose: () => void; onHelp: () => void }) {
  const { records, can, dark, toggleDark } = useApp();
  const navigate = useNavigate();
  const index = useSearchIndex(records);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const entries = useMemo<Entry[]>(() => {
    const go = (path: string) => () => {
      onClose();
      void navigate(path);
    };
    const commands: Entry[] = [
      ...NAV_ITEMS.filter((n) => !n.permission || can(n.permission)).map((n): Entry => ({
        id: n.path,
        group: 'Perintah',
        icon: n.icon,
        label: `Buka ${n.label}`,
        detail: `g ${n.key}`,
        run: go(n.path),
      })),
      {
        id: 'tema',
        group: 'Perintah',
        icon: Moon,
        label: dark ? 'Pakai mode terang' : 'Pakai mode gelap',
        detail: '',
        run: () => {
          toggleDark();
          onClose();
        },
      },
      {
        id: 'pintasan',
        group: 'Perintah',
        icon: Keyboard,
        label: 'Lihat pintasan papan ketik',
        detail: '?',
        run: () => {
          onClose();
          onHelp();
        },
      },
    ];
    const words = tokenize(query);
    if (words.length === 0) return commands;
    const byId = new Map(records.map((r) => [r.id, r]));
    const hits = index.search(query).slice(0, 8).flatMap((hit): Entry[] => {
      const record = byId.get(hit.id);
      if (!record) return [];
      return [{
        id: record.id,
        group: 'Arsip',
        icon: FileText,
        label: record.title,
        detail: hit.snippet ? `${hit.snippet.before}${hit.snippet.match}${hit.snippet.after}` : `${record.id}  ${record.documentNumber}`,
        run: go(`/arsip/${record.id}`),
      }];
    });
    const matching = commands.filter((c) => words.every((w) => c.label.toLowerCase().includes(w)));
    if (hits.length > 0) {
      hits.push({
        id: 'semua',
        group: 'Arsip',
        icon: CornerDownLeft,
        label: `Tampilkan semua hasil untuk “${query.trim()}”`,
        detail: '',
        run: go(`/arsip?q=${encodeURIComponent(query.trim())}`),
      });
    }
    return [...hits, ...matching];
  }, [query, records, index, can, dark, toggleDark, navigate, onClose, onHelp]);

  const move = (next: number) => {
    setActive(next);
    list.current?.querySelector(`[data-index="${next}"]`)?.scrollIntoView({ block: 'nearest' });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (entries.length === 0) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      move((active + step + entries.length) % entries.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      entries[active]?.run();
    }
  };

  return (
    <dialog
      ref={ref}
      aria-label="Pencarian dan perintah"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="mx-auto mt-[10dvh] w-[calc(100%-2rem)] max-w-xl overflow-hidden rounded-lg bg-surface text-ink shadow-2xl"
    >
      <input
        role="combobox"
        aria-expanded
        aria-controls="hasil-perintah"
        aria-activedescendant={entries[active] ? `perintah-${active}` : undefined}
        aria-label="Cari arsip atau perintah"
        placeholder="Judul, nomor, isi dokumen, atau perintah"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
        className="h-13 w-full border-b bg-transparent px-4 text-base outline-none placeholder:text-muted"
      />
      <ul ref={list} id="hasil-perintah" role="listbox" aria-label="Hasil" className="max-h-[55dvh] overflow-y-auto p-2">
        {entries.map((entry, i) => (
          <li key={`${entry.group}-${entry.id}`} role="presentation">
            {entry.group !== entries[i - 1]?.group && <p className="px-2 pt-2 pb-1 text-xs font-medium text-muted">{entry.group}</p>}
            <div
              id={`perintah-${i}`}
              data-index={i}
              role="option"
              aria-selected={i === active}
              onMouseMove={() => setActive(i)}
              onClick={entry.run}
              className={`flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 ${i === active ? 'bg-tint' : ''}`}
            >
              <entry.icon size={16} className="shrink-0 text-muted" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{entry.label}</span>
                {entry.group === 'Arsip' && entry.detail && <span className="block truncate text-xs text-muted">{entry.detail}</span>}
              </span>
              {entry.group === 'Perintah' && <span className="text-xs text-muted">{entry.detail}</span>}
            </div>
          </li>
        ))}
        {entries.length === 0 && <li className="px-2 py-6 text-center text-muted">Tidak ada hasil untuk “{query}”</li>}
      </ul>
    </dialog>
  );
}
