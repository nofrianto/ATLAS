import { CircleAlert, CircleCheck, Keyboard, Menu, Moon, Search, Sun, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { ROLE_LABEL } from '../domain/labels';
import { isBusy } from '../intake/manager';
import { useApp, useIntake } from './app-state';
import { CommandPalette } from './CommandPalette';
import { Dialog, IconButton } from './kit';
import { NAV_GROUPS, NAV_ITEMS } from './navigation';

export function Wordmark() {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
        <path d="M3 4h18v4H3zM3 10h18v4H3z" fill="#fff" />
        <path d="M3 16h11v4H3z" fill="#38bdf8" />
      </svg>
      <span className="text-lg font-bold tracking-tight text-white">ARSIKA</span>
    </span>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { can, records } = useApp();
  const items = useIntake();
  const waiting = records.filter((r) => r.verification === 'menunggu').length;
  const queued = items.filter((i) => i.stage !== 'terdaftar' && i.decision !== 'lewati').length;
  const counts: Record<string, number> = { '/unggah': queued, '/verifikasi': waiting };

  return (
    <nav aria-label="Navigasi utama" className="flex h-full flex-col overflow-y-auto bg-nav text-[#c9d8e6]">
      <div className="flex h-14 shrink-0 items-center px-5">
        <Wordmark />
      </div>
      <div className="flex-1 px-3 py-2">
        {NAV_GROUPS.map((group, index) => (
          <ul key={index} className={index > 0 ? 'mt-3 border-t border-white/15 pt-3' : ''}>
            {group
              .filter((item) => !item.permission || can(item.permission))
              .map((item) => (
                <li key={item.path}>
                  <NavLink
                    to={item.path}
                    end={item.path === '/'}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      `relative mb-0.5 flex h-9 items-center gap-3 rounded-md px-3 text-[13.5px] focus-visible:outline-cyan ${
                        isActive
                          ? 'bg-nav-active font-medium text-white before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-cyan'
                          : 'hover:bg-white/8 hover:text-white'
                      }`
                    }
                  >
                    <item.icon size={17} aria-hidden />
                    <span className="flex-1">{item.label}</span>
                    {counts[item.path] > 0 && <span className="text-xs tabular-nums">{counts[item.path]}</span>}
                  </NavLink>
                </li>
              ))}
          </ul>
        ))}
      </div>
      <p className="px-5 py-4 text-xs leading-relaxed text-[#a9bfd3]">Versi 1. Data tersimpan di browser ini, belum di server.</p>
    </nav>
  );
}

function UserSwitcher() {
  const { user, users, setUser } = useApp();
  return (
    <label className="flex min-w-0 items-center gap-2">
      <span className="hidden text-xs text-muted xl:block">Akun simulasi</span>
      <select
        aria-label="Akun simulasi"
        value={user.id}
        onChange={(e) => {
          const next = users.find((u) => u.id === e.target.value);
          if (next) setUser(next);
        }}
        className="control w-32 truncate sm:w-60"
      >
        {users.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name} ({ROLE_LABEL[u.role]})
          </option>
        ))}
      </select>
    </label>
  );
}

function Toasts() {
  const { toasts, dismiss } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const last = toasts.at(-1)?.id;
  useEffect(() => {
    // Popover dibuka ulang supaya tampil di atas dialog modal yang sedang terbuka.
    const region = ref.current;
    if (!region?.showPopover) return;
    if (region.matches(':popover-open')) region.hidePopover();
    if (last !== undefined) region.showPopover();
  }, [last]);
  return (
    <div
      ref={ref}
      popover="manual"
      role="status"
      aria-live="polite"
      className="fixed inset-auto right-4 bottom-4 m-0 w-[min(24rem,calc(100vw-2rem))] space-y-2 overflow-visible bg-transparent p-0"
    >
      {toasts.map((toast) => (
        <div key={toast.id} className="flex items-start gap-2.5 rounded-md bg-[#0c2036] py-2 pr-1 pl-3 text-sm text-white shadow-lg ring-1 ring-white/15">
          {toast.tone === 'ok' ? (
            <CircleCheck size={18} className="mt-1 shrink-0 text-[#57cdb5]" aria-hidden />
          ) : (
            <CircleAlert size={18} className="mt-1 shrink-0 text-[#f29a9a]" aria-hidden />
          )}
          <p className="flex-1 py-1">{toast.message}</p>
          <button type="button" aria-label="Tutup pesan" onClick={() => dismiss(toast.id)} className="rounded p-1.5 hover:bg-white/10">
            <X size={15} aria-hidden />
          </button>
        </div>
      ))}
    </div>
  );
}

function Kbd({ children }: { children: string }) {
  return <kbd className="rounded border border-b-2 bg-surface-2 px-1.5 py-0.5 font-sans text-xs">{children}</kbd>;
}

const isMac = /mac|iphone|ipad/i.test(navigator.userAgent);
const MOD = isMac ? '⌘' : 'Ctrl';

function ShortcutHelp({ onClose }: { onClose: () => void }) {
  const rows: [string[], string][] = [
    [[MOD, 'K'], 'Buka pencarian dan perintah'],
    [['/'], 'Cari arsip'],
    [['?'], 'Tampilkan pintasan ini'],
    ...NAV_ITEMS.map((n): [string[], string] => [['g', n.key], `Buka ${n.label}`]),
    [['j', 'k'], 'Daftar arsip: baris berikutnya, sebelumnya'],
    [['x'], 'Daftar arsip: pilih baris'],
    [['Enter'], 'Daftar arsip: buka baris'],
    [['Alt', '→'], 'Tinjau unggahan: file berikutnya'],
    [['Alt', '←'], 'Tinjau unggahan: file sebelumnya'],
  ];
  return (
    <Dialog title="Pintasan papan ketik" onClose={onClose}>
      <dl className="divide-y">
        {rows.map(([keys, label]) => (
          <div key={label} className="flex items-center justify-between gap-4 py-2">
            <dt>{label}</dt>
            <dd className="flex gap-1">
              {keys.map((k) => (
                <Kbd key={k}>{k}</Kbd>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

export function Shell() {
  const { dark, toggleDark } = useApp();
  const items = useIntake();
  const navigate = useNavigate();
  const location = useLocation();
  const [palette, setPalette] = useState(false);
  const [help, setHelp] = useState(false);
  const [menu, setMenu] = useState(false);
  const main = useRef<HTMLElement>(null);
  const busy = items.filter(isBusy).length;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    let awaitingKey = false;
    let timer: ReturnType<typeof setTimeout>;
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPalette((open) => open || !document.querySelector('dialog[open]'));
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
      if (document.querySelector('dialog[open]')) return;
      if (awaitingKey) {
        awaitingKey = false;
        const target = NAV_ITEMS.find((n) => n.key === event.key);
        if (target) {
          event.preventDefault();
          void navigate(target.path);
        }
        return;
      }
      if (event.key === 'g') {
        awaitingKey = true;
        clearTimeout(timer);
        timer = setTimeout(() => (awaitingKey = false), 1200);
      } else if (event.key === '/') {
        event.preventDefault();
        const input = document.getElementById('cari-arsip');
        if (input) input.focus();
        else setPalette(true);
      } else if (event.key === '?') {
        setHelp(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [navigate]);

  return (
    <div className="min-h-dvh lg:pl-60">
      <a
        href="#utama"
        onClick={(e) => {
          e.preventDefault();
          main.current?.focus();
        }}
        className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Langsung ke isi
      </a>
      <div data-shell className="fixed inset-y-0 left-0 z-30 hidden w-60 lg:block">
        <Sidebar />
      </div>

      {menu && <MobileMenu onClose={() => setMenu(false)} />}

      <header data-shell className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-surface px-3 sm:px-6">
        <IconButton icon={Menu} label="Buka menu" className="lg:hidden" onClick={() => setMenu(true)} />
        <button
          type="button"
          onClick={() => setPalette(true)}
          className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border border-line-strong bg-surface px-2.5 text-left text-muted hover:bg-surface-2 sm:max-w-md"
        >
          <Search size={16} className="shrink-0" aria-hidden />
          <span className="flex-1 truncate">Cari arsip atau perintah</span>
          <span className="hidden text-xs sm:block">{MOD} K</span>
        </button>
        <div className="ml-auto flex items-center gap-1">
          {busy > 0 && location.pathname !== '/unggah' && (
            <NavLink to="/unggah" className="mr-2 hidden text-[13px] font-medium text-link hover:underline md:block">
              {busy} file sedang diproses
            </NavLink>
          )}
          <UserSwitcher />
          <IconButton icon={Keyboard} label="Pintasan papan ketik" className="max-md:hidden" onClick={() => setHelp(true)} />
          <IconButton icon={dark ? Sun : Moon} label={dark ? 'Mode terang' : 'Mode gelap'} onClick={toggleDark} />
        </div>
      </header>

      <main id="utama" ref={main} tabIndex={-1} className="mx-auto max-w-[1440px] px-4 py-6 outline-none sm:px-6">
        <Outlet />
      </main>

      {palette && <CommandPalette onClose={() => setPalette(false)} onHelp={() => setHelp(true)} />}
      {help && <ShortcutHelp onClose={() => setHelp(false)} />}
      <Toasts />
    </div>
  );
}

function MobileMenu({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label="Menu"
      onClose={onClose}
      onMouseDown={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="m-0 h-dvh max-h-dvh w-72 max-w-[85vw] bg-nav"
    >
      <Sidebar onNavigate={onClose} />
      <IconButton icon={X} label="Tutup menu" onClick={onClose} className="absolute top-2.5 right-2 text-white hover:bg-white/10 hover:text-white" />
    </dialog>
  );
}
