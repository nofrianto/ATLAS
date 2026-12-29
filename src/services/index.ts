import { store } from '../data';
import { ArchiveService } from './archive';

export const service = new ArchiveService(store);
