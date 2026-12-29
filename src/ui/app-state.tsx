import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { store } from '../data';
import { createSampleData, DEFAULT_USERS } from '../data/sample';
import { can as userCan, canView, type Permission } from '../domain/access';
import { DEFAULT_CLASSIFICATIONS } from '../domain/classification';
import { todayIso } from '../domain/format';
import type { ArchiveRecord, AuditEntry, Classification, StorageLocation, User } from '../domain/types';
import { intake } from '../intake';
import { service } from '../services';

const USER_KEY = 'arsika-pengguna';
const THEME_KEY = 'arsika-tema';

let lastToastId = 0;

export interface Toast {
  id: number;
  tone: 'ok' | 'danger';
  message: string;
}

interface AppState {
  /** Hanya arsip yang boleh dilihat pengguna aktif. */
  records: ArchiveRecord[];
  hiddenIds: Set<string>;
  locations: StorageLocation[];
  classifications: Classification[];
  users: User[];
  user: User;
  today: string;
  hasSample: boolean;
  dark: boolean;
  toasts: Toast[];
  can: (permission: Permission) => boolean;
  setUser: (user: User) => void;
  toggleDark: () => void;
  notify: (message: string, tone?: Toast['tone']) => void;
  dismiss: (id: number) => void;
  /** Jalankan tindakan, tampilkan hasil atau pesan galatnya; true bila berhasil. */
  run: (action: () => Promise<unknown>, success?: string) => Promise<boolean>;
}

const Context = createContext<AppState | null>(null);

export function useApp(): AppState {
  const state = use(Context);
  if (!state) throw new Error('useApp harus dipakai di dalam AppProvider');
  return state;
}

let initialization: Promise<void> | null = null;
function initialize() {
  initialization ??= (async () => {
    const firstRun = await store.initialize(DEFAULT_CLASSIFICATIONS, DEFAULT_USERS);
    if (firstRun) await store.loadSampleData(await createSampleData(store));
    await intake.start();
  })();
  return initialization;
}

interface Data {
  records: ArchiveRecord[];
  locations: StorageLocation[];
  classifications: Classification[];
  users: User[];
}

export function AppProvider({ children, fallback }: { children: ReactNode; fallback: (error: string | null) => ReactNode }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [userId, setUserId] = useState(() => localStorage.getItem(USER_KEY) ?? 'u-admin');
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    let active = true;
    let latest = 0;
    const load = async () => {
      const ticket = ++latest;
      const [records, locations, classifications, users] = await Promise.all([
        store.listRecords(),
        store.listLocations(),
        store.listClassifications(),
        store.listUsers(),
      ]);
      // Pemuatan yang lebih lama bisa selesai belakangan; hasilnya diabaikan.
      if (active && ticket === latest) setData({ records, locations, classifications, users });
    };
    const fail = (reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : String(reason));
    };
    initialize().then(load).catch(fail);
    const unsubscribe = store.subscribe((topic) => {
      if (topic !== 'audit') load().catch(fail);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), []);
  const notify = useCallback(
    (message: string, tone: Toast['tone'] = 'ok') => {
      const id = ++lastToastId;
      setToasts((all) => [...all.slice(-2), { id, tone, message }]);
      setTimeout(() => dismiss(id), tone === 'ok' ? 4000 : 8000);
    },
    [dismiss],
  );
  const run = useCallback(
    async (action: () => Promise<unknown>, success?: string) => {
      try {
        await action();
        if (success) notify(success);
        return true;
      } catch (reason) {
        notify(reason instanceof Error ? reason.message : String(reason), 'danger');
        return false;
      }
    },
    [notify],
  );

  // Dipisah dari state lain agar indeks pencarian tidak dibangun ulang tiap ada notifikasi.
  const access = useMemo(() => {
    if (!data) return null;
    const user = data.users.find((u) => u.id === userId) ?? data.users.find((u) => u.role === 'admin') ?? data.users[0];
    return {
      user,
      records: data.records.filter((r) => canView(user, r)),
      hiddenIds: new Set(data.records.filter((r) => !canView(user, r)).map((r) => r.id)),
    };
  }, [data, userId]);

  const state = useMemo<AppState | null>(() => {
    if (!data || !access) return null;
    const { user } = access;
    return {
      ...data,
      ...access,
      today: todayIso(),
      hasSample: data.records.some((r) => r.sample),
      dark,
      toasts,
      can: (permission) => userCan(user, permission),
      setUser: (next) => {
        localStorage.setItem(USER_KEY, next.id);
        setUserId(next.id);
        void service.log(next, {
          action: 'Mengganti akun simulasi',
          targetType: 'pengguna',
          targetId: next.id,
          summary: `Dari ${user.name} ke ${next.name}`,
        });
      },
      toggleDark: () => {
        const next = !dark;
        document.documentElement.classList.toggle('dark', next);
        localStorage.setItem(THEME_KEY, next ? 'gelap' : 'terang');
        setDark(next);
      },
      notify,
      dismiss,
      run,
    };
  }, [data, access, dark, toasts, notify, dismiss, run]);

  if (!state) return fallback(error);
  return <Context value={state}>{children}</Context>;
}

export const useIntake = () => useSyncExternalStore(intake.subscribe, intake.getSnapshot);

export function useAudit(): AuditEntry[] | null {
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  useEffect(() => {
    let active = true;
    const load = () =>
      void store.listAudit().then((all) => {
        if (active) setEntries(all.sort((a, b) => b.at.localeCompare(a.at) || (b.seq ?? 0) - (a.seq ?? 0)));
      });
    load();
    const unsubscribe = store.subscribe((topic) => {
      if (topic === 'audit') load();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  return entries;
}
