import { db, DEFAULT_SETTINGS } from '../db/database';
import type {
  AppSettings,
  BackupPayload,
  Category,
  EntryStatus,
  FrequencyType,
  Habit,
  HabitEntry,
  HabitType,
  SignalGroup,
  SignalLog,
  SignalPolarity,
  SkipReasonTag,
  ThemeMode,
  TimeOfDay,
  WellnessSignal,
} from '../types/habit';
import { todayStr } from '../utils/dates';

const BACKUP_DIR_KEY = 'backup_dir';
const AUTO_BACKUP_FILENAME = 'ritmo-backup-latest.json';
const MAX_BACKUP_BYTES = 10 * 1024 * 1024; // 10 MB

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const DATE_STR_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_STR_RE = /^\d{2}:\d{2}$/;

const VALID_HABIT_TYPES = new Set<HabitType>(['binary', 'quantitative', 'negative']);
const VALID_FREQ_TYPES = new Set<FrequencyType>([
  'daily',
  'specific_days',
  'weekly_target',
  'monthly_target',
  'interval',
]);
const VALID_TIMES = new Set<TimeOfDay>(['morning', 'afternoon', 'evening', 'anytime']);
const VALID_STATUSES = new Set<EntryStatus>(['completed', 'partial', 'skipped', 'failed']);
const VALID_SKIP_REASONS = new Set<SkipReasonTag>(['health', 'travel', 'work', 'rest', 'other']);
const VALID_THEMES = new Set<ThemeMode>(['light', 'dark', 'system']);
const VALID_SIGNAL_GROUPS = new Set<SignalGroup>(['physical', 'mental', 'energy']);
const VALID_SIGNAL_POLARITIES = new Set<SignalPolarity>(['negative', 'positive']);

function safeString(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.slice(0, maxLen);
}

function safeColor(val: unknown, fallback = '#10b981'): string {
  return typeof val === 'string' && HEX_COLOR_RE.test(val) ? val : fallback;
}

function safeFiniteNumber(val: unknown, min: number, max: number): number | undefined {
  if (typeof val !== 'number' || !Number.isFinite(val)) return undefined;
  return Math.min(max, Math.max(min, val));
}

function sanitizeCategory(raw: unknown, idx: number): Category | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = safeString(r.id, 100);
  const name = safeString(r.name, 80).trim();
  if (!id || !name) return null;
  return {
    id,
    name,
    color: safeColor(r.color),
    icon: safeString(r.icon, 12, '🏷️') || '🏷️',
    order: safeFiniteNumber(r.order, 0, 10000) ?? idx,
  };
}

function sanitizeHabit(raw: unknown, idx: number): Habit | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = safeString(r.id, 100);
  const name = safeString(r.name, 120).trim();
  if (!id || !name) return null;

  const type = VALID_HABIT_TYPES.has(r.type as HabitType)
    ? (r.type as HabitType)
    : 'binary';
  const frequencyType = VALID_FREQ_TYPES.has(r.frequencyType as FrequencyType)
    ? (r.frequencyType as FrequencyType)
    : 'daily';
  const timeOfDay = VALID_TIMES.has(r.timeOfDay as TimeOfDay)
    ? (r.timeOfDay as TimeOfDay)
    : 'anytime';

  const specificDays = Array.isArray(r.specificDays)
    ? r.specificDays
        .filter((d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6)
    : undefined;

  const createdAt =
    typeof r.createdAt === 'string' && DATE_STR_RE.test(r.createdAt)
      ? r.createdAt
      : todayStr();

  const archivedAt =
    typeof r.archivedAt === 'string' && DATE_STR_RE.test(r.archivedAt)
      ? r.archivedAt
      : null;

  const reminderTime =
    typeof r.reminderTime === 'string' && TIME_STR_RE.test(r.reminderTime)
      ? r.reminderTime
      : null;

  return {
    id,
    name,
    description: safeString(r.description, 300).trim() || undefined,
    type,
    color: safeColor(r.color),
    icon: safeString(r.icon, 12, '🎯') || '🎯',
    categoryId: safeString(r.categoryId, 100, 'cat-saude') || 'cat-saude',
    timeOfDay,
    frequencyType,
    specificDays,
    targetCount: safeFiniteNumber(r.targetCount, 1, 31),
    intervalDays: safeFiniteNumber(r.intervalDays, 1, 365),
    goalValue: safeFiniteNumber(r.goalValue, 0, 1_000_000),
    unit: safeString(r.unit, 30).trim() || undefined,
    stepValue: safeFiniteNumber(r.stepValue, 1, 100_000),
    monthlySkipLimit:
      r.monthlySkipLimit === null || r.monthlySkipLimit === undefined
        ? null
        : (safeFiniteNumber(r.monthlySkipLimit, 0, 31) ?? null),
    reminderTime,
    order: safeFiniteNumber(r.order, 0, 10000) ?? idx,
    archived: Boolean(r.archived),
    archivedAt,
    createdAt,
  };
}

function sanitizeEntry(raw: unknown): HabitEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const habitId = safeString(r.habitId, 100);
  const date = typeof r.date === 'string' && DATE_STR_RE.test(r.date) ? r.date : '';
  if (!habitId || !date) return null;

  const status = VALID_STATUSES.has(r.status as EntryStatus)
    ? (r.status as EntryStatus)
    : null;
  if (!status) return null;

  const skipReason = VALID_SKIP_REASONS.has(r.skipReason as SkipReasonTag)
    ? (r.skipReason as SkipReasonTag)
    : undefined;

  return {
    id: `${habitId}_${date}`,
    habitId,
    date,
    status,
    value: safeFiniteNumber(r.value, 0, 1_000_000),
    skipReason,
    note: safeString(r.note, 500).trim() || undefined,
    updatedAt: safeFiniteNumber(r.updatedAt, 0, 9_999_999_999_999) ?? Date.now(),
  };
}

function sanitizeSignal(raw: unknown, idx: number): WellnessSignal | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = safeString(r.id, 100);
  const name = safeString(r.name, 80).trim();
  if (!id || !name) return null;

  const group = VALID_SIGNAL_GROUPS.has(r.group as SignalGroup)
    ? (r.group as SignalGroup)
    : 'physical';
  const polarity = VALID_SIGNAL_POLARITIES.has(r.polarity as SignalPolarity)
    ? (r.polarity as SignalPolarity)
    : 'negative';
  const createdAt =
    typeof r.createdAt === 'string' && DATE_STR_RE.test(r.createdAt)
      ? r.createdAt
      : todayStr();

  return {
    id,
    name,
    icon: safeString(r.icon, 12, '🩺') || '🩺',
    group,
    polarity,
    color: safeColor(r.color, polarity === 'positive' ? '#10b981' : '#e11d48'),
    order: safeFiniteNumber(r.order, 0, 10000) ?? idx,
    archived: Boolean(r.archived),
    createdAt,
  };
}

function sanitizeSignalLog(raw: unknown): SignalLog | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const signalId = safeString(r.signalId, 100);
  const date = typeof r.date === 'string' && DATE_STR_RE.test(r.date) ? r.date : '';
  if (!signalId || !date) return null;

  return {
    id: `${signalId}_${date}`,
    signalId,
    date,
    note: safeString(r.note, 500).trim() || undefined,
    updatedAt: safeFiniteNumber(r.updatedAt, 0, 9_999_999_999_999) ?? Date.now(),
  };
}

function sanitizeSettings(raw: unknown): AppSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  const r = raw as Record<string, unknown>;
  return {
    id: 'settings',
    theme: VALID_THEMES.has(r.theme as ThemeMode) ? (r.theme as ThemeMode) : DEFAULT_SETTINGS.theme,
    weekStartsOn: r.weekStartsOn === 0 ? 0 : 1,
    backupReminderDays: safeFiniteNumber(r.backupReminderDays, 1, 365) ?? DEFAULT_SETTINGS.backupReminderDays,
    lastBackupAt: safeFiniteNumber(r.lastBackupAt, 0, 9_999_999_999_999) ?? null,
    lastBackupMethod:
      r.lastBackupMethod === 'folder' || r.lastBackupMethod === 'manual'
        ? r.lastBackupMethod
        : null,
    autoBackupEnabled:
      typeof r.autoBackupEnabled === 'boolean'
        ? r.autoBackupEnabled
        : DEFAULT_SETTINGS.autoBackupEnabled,
    notificationsEnabled:
      typeof r.notificationsEnabled === 'boolean'
        ? r.notificationsEnabled
        : DEFAULT_SETTINGS.notificationsEnabled,
  };
}

interface DirectoryHandleWithPermissions extends FileSystemDirectoryHandle {
  queryPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
}

declare global {
  interface Window {
    showDirectoryPicker?: (options?: {
      id?: string;
      mode?: 'read' | 'readwrite';
      startIn?: string;
    }) => Promise<FileSystemDirectoryHandle>;
  }
}

export function isFileSystemAccessSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
}

export async function buildBackupPayload(): Promise<BackupPayload> {
  const [categories, habits, entries, signals, signalLogs, settingsRecord] = await Promise.all([
    db.categories.toArray(),
    db.habits.toArray(),
    db.entries.toArray(),
    db.signals.toArray(),
    db.signalLogs.toArray(),
    db.settings.get('settings'),
  ]);

  const { id: _id, ...settingsWithoutId } = settingsRecord ?? DEFAULT_SETTINGS;

  return {
    version: 2,
    app: 'ritmo-habit-tracker',
    exportedAt: new Date().toISOString(),
    categories,
    habits,
    entries,
    signals,
    signalLogs,
    settings: settingsWithoutId,
  };
}

export async function exportBackupToDownload(): Promise<void> {
  const payload = await buildBackupPayload();
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = `ritmo-backup-${todayStr()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  await db.settings.update('settings', {
    lastBackupAt: Date.now(),
    lastBackupMethod: 'manual',
  });
}

export async function importBackupFromJson(
  rawJson: string,
  mode: 'replace' | 'merge' = 'replace'
): Promise<{ habitsCount: number; entriesCount: number }> {
  if (rawJson.length > MAX_BACKUP_BYTES) {
    throw new Error('Arquivo de backup excede o limite máximo de 10 MB.');
  }

  const parsed = JSON.parse(rawJson) as Partial<BackupPayload>;

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    parsed.app !== 'ritmo-habit-tracker' ||
    !Array.isArray(parsed.habits) ||
    !Array.isArray(parsed.entries)
  ) {
    throw new Error('Arquivo de backup inválido ou incompatível com o Ritmo.');
  }

  const categories = Array.isArray(parsed.categories)
    ? parsed.categories
        .map((c, idx) => sanitizeCategory(c, idx))
        .filter((c): c is Category => c !== null)
    : [];

  const habits = parsed.habits
    .map((h, idx) => sanitizeHabit(h, idx))
    .filter((h): h is Habit => h !== null);

  const entries = parsed.entries
    .map((e) => sanitizeEntry(e))
    .filter((e): e is HabitEntry => e !== null);

  const signals = Array.isArray(parsed.signals)
    ? parsed.signals
        .map((s, idx) => sanitizeSignal(s, idx))
        .filter((s): s is WellnessSignal => s !== null)
    : [];

  const signalLogs = Array.isArray(parsed.signalLogs)
    ? parsed.signalLogs
        .map((l) => sanitizeSignalLog(l))
        .filter((l): l is SignalLog => l !== null)
    : [];

  await db.transaction(
    'rw',
    [db.categories, db.habits, db.entries, db.signals, db.signalLogs, db.settings],
    async () => {
      if (mode === 'replace') {
        await db.categories.clear();
        await db.habits.clear();
        await db.entries.clear();
        await db.signals.clear();
        await db.signalLogs.clear();
      }

      if (categories.length > 0) {
        await db.categories.bulkPut(categories);
      }
      if (habits.length > 0) {
        await db.habits.bulkPut(habits);
      }
      if (entries.length > 0) {
        await db.entries.bulkPut(entries);
      }
      if (signals.length > 0) {
        await db.signals.bulkPut(signals);
      }
      if (signalLogs.length > 0) {
        await db.signalLogs.bulkPut(signalLogs);
      }
      if (parsed.settings && mode === 'replace') {
        await db.settings.put(sanitizeSettings(parsed.settings));
      }
    }
  );

  return {
    habitsCount: habits.length,
    entriesCount: entries.length,
  };
}

export async function getConnectedBackupFolder(): Promise<{
  connected: boolean;
  folderName: string | null;
  permissionState: PermissionState | 'unsupported';
}> {
  if (!isFileSystemAccessSupported()) {
    return { connected: false, folderName: null, permissionState: 'unsupported' };
  }

  const record = await db.meta.get(BACKUP_DIR_KEY);
  if (!record?.handle) {
    return { connected: false, folderName: null, permissionState: 'prompt' };
  }

  const handle = record.handle as DirectoryHandleWithPermissions;
  let permissionState: PermissionState = 'prompt';
  try {
    if (handle.queryPermission) {
      permissionState = await handle.queryPermission({ mode: 'readwrite' });
    }
  } catch {
    permissionState = 'prompt';
  }

  return {
    connected: true,
    folderName: record.folderName ?? handle.name,
    permissionState,
  };
}

async function writeSnapshotToHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  const payload = await buildBackupPayload();
  const fileHandle = await handle.getFileHandle(AUTO_BACKUP_FILENAME, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(JSON.stringify(payload, null, 2));
  await writable.close();

  await db.settings.update('settings', {
    lastBackupAt: Date.now(),
    lastBackupMethod: 'folder',
  });
}

export async function connectBackupFolder(): Promise<{ folderName: string }> {
  if (!window.showDirectoryPicker) {
    throw new Error('Seu navegador não suporta acesso direto a pastas locais. Use o backup JSON manual.');
  }

  const handle = await window.showDirectoryPicker({
    id: 'ritmo-backup-folder',
    mode: 'readwrite',
  });

  await db.meta.put({
    id: BACKUP_DIR_KEY,
    handle,
    folderName: handle.name,
    savedAt: Date.now(),
  });

  await writeSnapshotToHandle(handle);
  return { folderName: handle.name };
}

export async function reconnectBackupFolderPermission(): Promise<boolean> {
  const record = await db.meta.get(BACKUP_DIR_KEY);
  if (!record?.handle) return false;
  const handle = record.handle as DirectoryHandleWithPermissions;
  if (!handle.requestPermission) return false;
  const result = await handle.requestPermission({ mode: 'readwrite' });
  if (result === 'granted') {
    await writeSnapshotToHandle(handle);
    return true;
  }
  return false;
}

export async function disconnectBackupFolder(): Promise<void> {
  await db.meta.delete(BACKUP_DIR_KEY);
}

let backupTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Triggers a debounced silent backup to the connected local folder (if permission is granted).
 */
export function scheduleAutoBackup(): void {
  if (backupTimer) clearTimeout(backupTimer);
  backupTimer = setTimeout(async () => {
    try {
      const settings = await db.settings.get('settings');
      if (!settings?.autoBackupEnabled) return;

      const record = await db.meta.get(BACKUP_DIR_KEY);
      if (!record?.handle) return;

      const handle = record.handle as DirectoryHandleWithPermissions;
      if (handle.queryPermission) {
        const perm = await handle.queryPermission({ mode: 'readwrite' });
        if (perm !== 'granted') return;
      }

      await writeSnapshotToHandle(handle);
    } catch {
      // Silently ignore background auto-backup errors; user sees status in Settings
    }
  }, 1500);
}
