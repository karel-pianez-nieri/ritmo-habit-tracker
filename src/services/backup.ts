import { db, DEFAULT_SETTINGS } from '../db/database';
import type { BackupPayload } from '../types/habit';
import { todayStr } from '../utils/dates';

const BACKUP_DIR_KEY = 'backup_dir';
const AUTO_BACKUP_FILENAME = 'ritmo-backup-latest.json';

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
  const [categories, habits, entries, settingsRecord] = await Promise.all([
    db.categories.toArray(),
    db.habits.toArray(),
    db.entries.toArray(),
    db.settings.get('settings'),
  ]);

  const { id: _id, ...settingsWithoutId } = settingsRecord ?? DEFAULT_SETTINGS;

  return {
    version: 1,
    app: 'ritmo-habit-tracker',
    exportedAt: new Date().toISOString(),
    categories,
    habits,
    entries,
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
  const parsed = JSON.parse(rawJson) as Partial<BackupPayload>;

  if (
    !parsed ||
    parsed.app !== 'ritmo-habit-tracker' ||
    !Array.isArray(parsed.habits) ||
    !Array.isArray(parsed.entries)
  ) {
    throw new Error('Arquivo de backup inválido ou incompatível com o Ritmo.');
  }

  await db.transaction('rw', [db.categories, db.habits, db.entries, db.settings], async () => {
    if (mode === 'replace') {
      await db.categories.clear();
      await db.habits.clear();
      await db.entries.clear();
    }

    if (Array.isArray(parsed.categories) && parsed.categories.length > 0) {
      await db.categories.bulkPut(parsed.categories);
    }
    if (parsed.habits && parsed.habits.length > 0) {
      await db.habits.bulkPut(parsed.habits);
    }
    if (parsed.entries && parsed.entries.length > 0) {
      await db.entries.bulkPut(parsed.entries);
    }
    if (parsed.settings && mode === 'replace') {
      await db.settings.put({
        ...DEFAULT_SETTINGS,
        ...parsed.settings,
        id: 'settings',
      });
    }
  });

  return {
    habitsCount: parsed.habits.length,
    entriesCount: parsed.entries.length,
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
