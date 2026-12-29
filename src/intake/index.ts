import { store } from '../data';
import { service } from '../services';
import { IntakeManager } from './manager';

export const intake = new IntakeManager(store, service);
