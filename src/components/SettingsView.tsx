import React, { useEffect, useId, useRef, useState } from 'react';
import {
  ArchiveRestore,
  Bell,
  CheckCircle2,
  Database,
  Download,
  FolderCheck,
  FolderOpen,
  HardDrive,
  Moon,
  Plus,
  RefreshCw,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  HABIT_COLORS,
  type AppSettings,
  type Category,
  type Habit,
  type ThemeMode,
} from '../types/habit';
import { formatRelativeTimestamp } from '../utils/dates';
import {
  connectBackupFolder,
  disconnectBackupFolder,
  exportBackupToDownload,
  getConnectedBackupFolder,
  importBackupFromJson,
  isFileSystemAccessSupported,
  reconnectBackupFolderPermission,
} from '../services/backup';
import {
  isNotificationsSupported,
  requestNotificationPermission,
} from '../services/notifications';
import {
  archiveHabit,
  deleteCategory,
  saveCategory,
  updateSettings,
} from '../db/actions';

interface SettingsViewProps {
  settings: AppSettings;
  categories: Category[];
  habits: Habit[];
  onNotify: (message: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  categories,
  habits,
  onNotify,
}) => {
  const uid = useId();
  const importModeId = `${uid}-import-mode`;
  const reminderDaysId = `${uid}-reminder-days`;
  const weekStartId = `${uid}-week-start`;
  const catIconId = `${uid}-cat-icon`;
  const catNameId = `${uid}-cat-name`;
  const catColorId = `${uid}-cat-color`;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importMode, setImportMode] = useState<'replace' | 'merge'>('replace');
  const [folderStatus, setFolderStatus] = useState<{
    connected: boolean;
    folderName: string | null;
    permissionState: PermissionState | 'unsupported';
  }>({ connected: false, folderName: null, permissionState: 'prompt' });

  const [newCatName, setNewCatName] = useState('');
  const [newCatIcon, setNewCatIcon] = useState('🏷️');
  const [newCatColor, setNewCatColor] = useState(HABIT_COLORS[0]);
  const [confirmReset, setConfirmReset] = useState(false);

  const archivedHabits = habits.filter((h) => h.archived);
  const fsSupported = isFileSystemAccessSupported();

  const refreshFolderStatus = async () => {
    const status = await getConnectedBackupFolder();
    setFolderStatus(status);
  };

  useEffect(() => {
    refreshFolderStatus();
  }, []);

  const handleConnectFolder = async () => {
    try {
      const { folderName } = await connectBackupFolder();
      await refreshFolderStatus();
      onNotify(`Pasta "${folderName}" conectada! Backup automático salvo.`);
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        onNotify((err as Error)?.message ?? 'Não foi possível conectar a pasta.');
      }
    }
  };

  const handleReconnectPermission = async () => {
    const ok = await reconnectBackupFolderPermission();
    await refreshFolderStatus();
    onNotify(ok ? 'Permissão restaurada e backup atualizado!' : 'Permissão não concedida.');
  };

  const handleDisconnectFolder = async () => {
    await disconnectBackupFolder();
    await refreshFolderStatus();
    onNotify('Pasta de backup automático desconectada.');
  };

  const handleExport = async () => {
    await exportBackupToDownload();
    onNotify('Arquivo de backup JSON baixado com sucesso!');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await importBackupFromJson(text, importMode);
      onNotify(
        `Backup importado (${res.habitsCount} hábitos, ${res.entriesCount} registros)!`
      );
    } catch (err) {
      onNotify((err as Error)?.message ?? 'Erro ao importar backup.');
    } finally {
      e.target.value = '';
    }
  };

  const handleToggleNotifications = async () => {
    if (!settings.notificationsEnabled) {
      const perm = await requestNotificationPermission();
      if (perm === 'granted') {
        await updateSettings({ notificationsEnabled: true });
        onNotify('Notificações locais ativadas!');
      } else {
        onNotify('Permissão de notificação negada pelo navegador.');
      }
    } else {
      await updateSettings({ notificationsEnabled: false });
      onNotify('Notificações desativadas.');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await saveCategory({
      id: `cat-${crypto.randomUUID()}`,
      name: newCatName.trim(),
      icon: newCatIcon.trim() || '🏷️',
      color: newCatColor,
      order: categories.length,
    });
    setNewCatName('');
    onNotify('Categoria criada!');
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Configurações & Backup</h1>
        <p className="text-xs text-[var(--text-muted)] mt-0.5">
          Seus dados ficam 100% locais no IndexedDB (funciona offline) com backup automático para pasta local e JSON.
        </p>
      </div>

      {/* BACKUP SECTION */}
      <section className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center shrink-0">
              <HardDrive className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">Backup Offline & Sincronização Local</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Último backup:{' '}
                <strong className="text-[var(--text-primary)]">
                  {formatRelativeTimestamp(settings.lastBackupAt)}
                </strong>
                {settings.lastBackupMethod && (
                  <span>
                    {' '}
                    ({settings.lastBackupMethod === 'folder' ? 'Pasta automática' : 'JSON manual'})
                  </span>
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Auto-backup Local Folder (File System Access API) */}
        <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <FolderCheck className="w-4 h-4 text-[var(--accent-text)]" aria-hidden="true" />
                Backup automático em pasta local (OneDrive / Google Drive / PC)
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Escolha uma pasta sincronizada no seu computador. O Ritmo grava{' '}
                <code className="text-[11px] bg-[var(--surface-muted)] px-1 rounded">
                  ritmo-backup-latest.json
                </code>{' '}
                automaticamente após cada alteração.
              </p>
            </div>

            {fsSupported ? (
              folderStatus.connected ? (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {folderStatus.permissionState !== 'granted' && (
                    <button
                      type="button"
                      onClick={handleReconnectPermission}
                      className="inline-flex items-center gap-1.5 px-3 min-h-10 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-semibold cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      Reautorizar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleDisconnectFolder}
                    className="px-3 min-h-10 rounded-xl bg-[var(--surface-muted)] text-xs font-medium hover:opacity-90 cursor-pointer"
                  >
                    Desconectar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleConnectFolder}
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-10 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-medium shrink-0 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  Escolher pasta
                </button>
              )
            ) : (
              <span className="text-xs text-[var(--warning-text)] shrink-0">
                Use Chrome/Edge no desktop para pasta automática
              </span>
            )}
          </div>

          {folderStatus.connected && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
              <span className="inline-flex flex-wrap items-center gap-1.5 text-[var(--accent-text)] font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Pasta conectada: <strong>{folderStatus.folderName}</strong>
                {folderStatus.permissionState !== 'granted' && (
                  <span className="text-[var(--warning-text)] ml-1">
                    (toque em Reautorizar após reiniciar o navegador)
                  </span>
                )}
              </span>
              <label className="inline-flex items-center gap-2 cursor-pointer min-h-8">
                <span className="text-[var(--text-muted)]">Auto-salvar</span>
                <input
                  type="checkbox"
                  checked={settings.autoBackupEnabled}
                  onChange={(e) => updateSettings({ autoBackupEnabled: e.target.checked })}
                  className="w-4 h-4"
                />
              </label>
            </div>
          )}
        </div>

        {/* Manual Export / Import */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleExport}
            className="flex items-center justify-center gap-2 px-4 min-h-11 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs sm:text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Exportar backup JSON agora
          </button>

          <div className="flex items-center gap-2">
            <select
              id={importModeId}
              aria-label="Modo de importação"
              value={importMode}
              onChange={(e) => setImportMode(e.target.value as 'replace' | 'merge')}
              className="px-2.5 min-h-11 rounded-xl bg-[var(--surface-subtle)] text-xs font-medium"
              title="Modo de importação"
            >
              <option value="replace">Substituir tudo</option>
              <option value="merge">Mesclar dados</option>
            </select>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 flex items-center justify-center gap-2 px-4 min-h-11 rounded-xl border border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] text-xs sm:text-sm font-medium transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              Importar JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>
        </div>

        {/* Reminder threshold */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs pt-1">
          <label htmlFor={reminderDaysId} className="text-[var(--text-muted)]">
            Avisar se ficar sem backup por mais de:
          </label>
          <div className="flex items-center gap-2">
            <input
              id={reminderDaysId}
              type="number"
              min={1}
              max={90}
              value={settings.backupReminderDays}
              onChange={(e) =>
                updateSettings({ backupReminderDays: Math.max(1, Number(e.target.value)) })
              }
              className="w-16 px-2 min-h-9 rounded-lg bg-[var(--surface-subtle)] text-center font-semibold tabular-nums"
            />
            <span className="text-[var(--text-muted)]">dias</span>
          </div>
        </div>
      </section>

      {/* APPEARANCE & PREFERENCES */}
      <section className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5 space-y-4">
        <h2 className="text-sm font-semibold">Aparência & Preferências</h2>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <div className="text-xs font-medium">Tema da interface</div>
            <div className="text-xs text-[var(--text-muted)]">Claro, Escuro ou automático do sistema</div>
          </div>
          <div
            role="group"
            aria-label="Selecionar tema da interface"
            className="flex items-center gap-1 bg-[var(--surface-subtle)] p-1 rounded-xl self-start sm:self-auto"
          >
            {(
              [
                { id: 'light', label: 'Claro', icon: Sun },
                { id: 'dark', label: 'Escuro', icon: Moon },
                { id: 'system', label: 'Sistema', icon: RefreshCw },
              ] as { id: ThemeMode; label: string; icon: React.FC<{ className?: string }> }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={settings.theme === opt.id}
                onClick={() => updateSettings({ theme: opt.id })}
                className={`inline-flex items-center gap-1.5 px-3 min-h-9 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  settings.theme === opt.id
                    ? 'bg-[var(--surface-card)] shadow-xs text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <opt.icon className="w-3.5 h-3.5" aria-hidden="true" />
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
          <div>
            <label htmlFor={weekStartId} className="block text-xs font-medium">
              Início da semana
            </label>
            <div className="text-xs text-[var(--text-muted)]">Afeta visão semanal, mensal e metas semanais</div>
          </div>
          <select
            id={weekStartId}
            value={settings.weekStartsOn}
            onChange={(e) =>
              updateSettings({ weekStartsOn: Number(e.target.value) as 0 | 1 })
            }
            className="px-3 min-h-10 rounded-xl bg-[var(--surface-subtle)] text-xs font-medium self-start sm:self-auto"
          >
            <option value={1}>Segunda-feira</option>
            <option value={0}>Domingo</option>
          </select>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
          <div>
            <div className="text-xs font-medium flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-[var(--accent-text)]" aria-hidden="true" />
              Lembretes locais (Web Notifications)
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              Notifica no horário configurado em cada hábito enquanto o app estiver aberto
            </div>
          </div>
          {isNotificationsSupported() ? (
            <button
              type="button"
              aria-pressed={settings.notificationsEnabled}
              onClick={handleToggleNotifications}
              className={`px-3.5 min-h-10 rounded-xl text-xs font-medium transition-colors cursor-pointer self-start sm:self-auto ${
                settings.notificationsEnabled
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] border border-emerald-600/30'
                  : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {settings.notificationsEnabled ? 'Ativado' : 'Ativar'}
            </button>
          ) : (
            <span className="text-xs text-[var(--text-muted)]">Não suportado</span>
          )}
        </div>
      </section>

      {/* CATEGORIES */}
      <section className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5 space-y-4">
        <h2 className="text-sm font-semibold">Categorias</h2>
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="inline-flex items-center gap-2 pl-3 pr-1.5 min-h-9 rounded-xl bg-[var(--surface-subtle)] text-xs font-medium"
            >
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: cat.color }}
              />
              <span>
                {cat.icon} {cat.name}
              </span>
              {categories.length > 1 && (
                <button
                  type="button"
                  onClick={() => deleteCategory(cat.id)}
                  aria-label={`Remover categoria ${cat.name}`}
                  className="min-w-8 min-h-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--danger-text)] cursor-pointer"
                  title="Remover categoria"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          ))}
        </div>

        <form onSubmit={handleAddCategory} className="flex flex-wrap items-center gap-2 pt-1">
          <input
            id={catIconId}
            type="text"
            aria-label="Emoji da categoria"
            value={newCatIcon}
            onChange={(e) => setNewCatIcon(e.target.value)}
            className="w-12 min-h-10 px-2 rounded-xl bg-[var(--surface-subtle)] text-center text-sm"
            title="Emoji"
          />
          <input
            id={catNameId}
            type="text"
            aria-label="Nome da nova categoria"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="Nova categoria..."
            className="flex-1 min-w-[160px] min-h-10 px-3 rounded-xl bg-[var(--surface-subtle)] text-xs sm:text-sm"
          />
          <input
            id={catColorId}
            type="color"
            aria-label="Cor da nova categoria"
            value={newCatColor}
            onChange={(e) => setNewCatColor(e.target.value)}
            className="w-10 h-10 rounded-xl bg-transparent cursor-pointer"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-4 min-h-10 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Adicionar
          </button>
        </form>
      </section>

      {/* ARCHIVED HABITS */}
      {archivedHabits.length > 0 && (
        <section className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5 space-y-3">
          <h2 className="text-sm font-semibold">Hábitos Arquivados ({archivedHabits.length})</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Hábitos arquivados mantêm todo o histórico intacto nos mapas de calor e estatísticas.
          </p>
          <div className="space-y-2">
            {archivedHabits.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[var(--surface-subtle)] text-xs"
              >
                <span className="font-medium truncate">
                  {h.icon} {h.name}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await archiveHabit(h.id, false);
                    onNotify(`Hábito "${h.name}" restaurado!`);
                  }}
                  className="inline-flex items-center gap-1 min-h-9 px-2 text-[var(--accent-text)] hover:underline font-medium cursor-pointer shrink-0"
                >
                  <ArchiveRestore className="w-3.5 h-3.5" aria-hidden="true" />
                  Restaurar
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* DEMO DATA & RESET */}
      <section className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-[var(--accent-text)]" aria-hidden="true" />
          <h2 className="text-sm font-semibold">Dados de Demonstração & Limpeza</h2>
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          Carregue 150 dias de histórico realista (incluindo pulos com motivo, quantitativos, negativos e correlações) para testar todos os gráficos, ou limpe seus dados.
        </p>
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={async () => {
              const { loadDemoData } = await import('../services/demoData');
              await loadDemoData();
              onNotify('Dados de demonstração carregados (150 dias de histórico)!');
            }}
            className="px-4 min-h-10 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-medium cursor-pointer"
          >
            Carregar dados de demonstração
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="px-4 min-h-10 rounded-xl border border-rose-500/50 text-[var(--danger-text)] hover:bg-[var(--danger-soft)] text-xs font-medium cursor-pointer"
            >
              Limpar todos os hábitos
            </button>
          ) : (
            <button
              type="button"
              onClick={async () => {
                const { clearAllData } = await import('../services/demoData');
                await clearAllData();
                setConfirmReset(false);
                onNotify('Todos os hábitos e registros foram apagados.');
              }}
              className="px-4 min-h-10 rounded-xl bg-rose-700 text-white text-xs font-semibold hover:bg-rose-600 cursor-pointer"
            >
              Confirmar limpeza total
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
