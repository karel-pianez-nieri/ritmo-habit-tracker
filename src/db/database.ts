import Dexie, { type EntityTable } from 'dexie';
import type {
  AppSettings,
  Category,
  Habit,
  HabitEntry,
  SignalLog,
  WellnessSignal,
} from '../types/habit';

export interface MetaRecord {
  id: string;
  handle?: FileSystemDirectoryHandle;
  folderName?: string;
  savedAt?: number;
}

export class RitmoDatabase extends Dexie {
  categories!: EntityTable<Category, 'id'>;
  habits!: EntityTable<Habit, 'id'>;
  entries!: EntityTable<HabitEntry, 'id'>;
  signals!: EntityTable<WellnessSignal, 'id'>;
  signalLogs!: EntityTable<SignalLog, 'id'>;
  settings!: EntityTable<AppSettings, 'id'>;
  meta!: EntityTable<MetaRecord, 'id'>;

  constructor() {
    super('RitmoHabitTrackerDB');
    this.version(1).stores({
      categories: 'id, order',
      habits: 'id, categoryId, order, archived, createdAt',
      entries: 'id, habitId, date, status, [habitId+date]',
      settings: 'id',
      meta: 'id',
    });
    this.version(2).stores({
      categories: 'id, order',
      habits: 'id, categoryId, order, archived, createdAt',
      entries: 'id, habitId, date, status, [habitId+date]',
      signals: 'id, group, order, archived, createdAt',
      signalLogs: 'id, signalId, date, [signalId+date]',
      settings: 'id',
      meta: 'id',
    });
  }
}

export const db = new RitmoDatabase();

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-saude', name: 'Saúde & Corpo', color: '#10b981', icon: '💪', order: 0 },
  { id: 'cat-mente', name: 'Mente & Foco', color: '#0d9488', icon: '🧠', order: 1 },
  { id: 'cat-estudo', name: 'Estudo & Trabalho', color: '#d97706', icon: '📚', order: 2 },
  { id: 'cat-estilo', name: 'Estilo de Vida', color: '#ea580c', icon: '✨', order: 3 },
];

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'settings',
  theme: 'dark',
  weekStartsOn: 1,
  backupReminderDays: 7,
  lastBackupAt: null,
  lastBackupMethod: null,
  autoBackupEnabled: true,
  notificationsEnabled: false,
};

let initialized = false;

export async function initializeDatabase(): Promise<void> {
  if (initialized) return;
  initialized = true;

  const existingCategories = await db.categories.count();
  if (existingCategories === 0) {
    await db.categories.bulkAdd(DEFAULT_CATEGORIES);
  }

  const existingSettings = await db.settings.get('settings');
  if (!existingSettings) {
    await db.settings.put(DEFAULT_SETTINGS);
  }
}
