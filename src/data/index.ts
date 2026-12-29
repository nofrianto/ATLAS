import { DexieStore } from './dexieStore';
import type { ArchiveStore } from './store';

export const store: ArchiveStore = new DexieStore();
