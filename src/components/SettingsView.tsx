import React, { useEffect, useRef, useState } from 'react';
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
import { clearAllData, loadDemoData } from '../services/demoData';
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
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
          Seus dados ficam 100% locais no IndexedDB (funciona offline) com backup automático para pasta local e JSON.
        </p>
      </div>

      {/* BACKUP SECTION */}
      <section className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-5 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
              <HardDrive className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">Backup Offline & Sincronização Local</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Último backup:{' '}
                <strong className="text-zinc-800 dark:text-zinc-200">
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
        <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-800 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <FolderCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Backup automático em pasta local (OneDrive / Google Drive / PC)
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Escolha uma pasta sincronizada no seu computador. O Ritmo grava{' '}
                <code className="text-[11px] bg-zinc-200/70 dark:bg-zinc-800 px-1 rounded">
                  ritmo-backup-latest.json
                </code>{' '}
                automaticamente após cada alteração.
              </p>
            </div>

            {fsSupported ? (
              folderStatus.connected ? (
                <div className="flex items-center gap-2 shrink-0">
                  {folderStatus.permissionState !== 'granted' && (
                    <button
                      onClick={handleReconnectPermission}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-medium hover:bg-amber-600 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Reautorizar
                    </button>
                  )}
                  <button
                    onClick={handleDisconnectFolder}
                    className="px-3 py-1.5 rounded-xl bg-zinc-200 dark:bg-zinc-700 text-xs font-medium hover:opacity-90 cursor-pointer"
                  >
                    Desconectar
                  </button>
                </div>
              ) : (
                <button
                  onClick={handleConnectFolder}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium shrink-0 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  Escolher pasta
                </button>
              )
            ) : (
              <span className="text-[11px] text-amber-600 dark:text-amber-400 shrink-0">
                Use Chrome/Edge no desktop para pasta automática
              </span>
            )}
          </div>

          {folderStatus.connected && (
            <div className="flex items-center justify-between pt-2 border-t border-zinc-200/70 dark:border-zinc-700/60 text-xs">
              <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Pasta conectada: <strong>{folderStatus.folderName}</strong>
                {folderStatus.permissionState !== 'granted' && (
                  <span className="text-amber-500 ml-1">(clique em Reautorizar após reiniciar o navegador)</span>
                )}
              </span>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <span className="text-zinc-500">Auto-salvar</span>
                <input
                  type="checkbox"
                  checked={settings.autoBackupEnabled}
                  onChange={(e) => updateSettings({ autoBackupEnabled: e.target.checked })}
                  className="accent-emerald-600"
                />
              </label>
            </div>
          )}
        </div>

        {/* Manual Export / Import */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            onClick={handleExport}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs sm:text-sm font-medium hover:opacity-90 transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Exportar backup JSON agora
          </button>

          <div className="flex items-center gap-2">
            <select
              value={importMode}
              onChange={(e) => setImportMode(e.target.value as 'replace' | 'merge')}
              className="px-2.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium"
              title="Modo de importação"
            >
              <option value="replace">Substituir tudo</option>
              <option value="merge">Mesclar dados</option>
            </select>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs sm:text-sm font-medium transition cursor-pointer"
            >
              <Upload className="w-4 h-4" />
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
        <div className="flex items-center justify-between text-xs pt-1">
          <span className="text-zinc-500 dark:text-zinc-400">
            Avisar se ficar sem backup por mais de:
          </span>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={90}
              value={settings.backupReminderDays}
              onChange={(e) =>
                updateSettings({ backupReminderDays: Math.max(1, Number(e.target.value)) })
              }
              className="w-16 px-2 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-center font-semibold"
            />
            <span className="text-zinc-500">dias</span>
          </div>
        </div>
      </section>

      {/* APPEARANCE & PREFERENCES */}
      <section className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-5 space-y-4">
        <h2 className="text-sm font-semibold">Aparência & Preferências</h2>

        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-medium">Tema da interface</div>
            <div className="text-[11px] text-zinc-500">Claro, Escuro ou automático do sistema</div>
          </div>
          <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-xl">
            {(
              [
                { id: 'light', label: 'Claro', icon: Sun },
                { id: 'dark', label: 'Escuro', icon: Moon },
                { id: 'system', label: 'Sistema', icon: RefreshCw },
              ] as { id: ThemeMode; label: string; icon: React.FC<{ className?: string }> }[]
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => updateSettings({ theme: opt.id })}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                  settings.theme === opt.id
                    ? 'bg-white dark:bg-zinc-700 shadow-xs text-zinc-900 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                <opt.icon className="w-3.5 h-3.5" />
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-zinc-800">
          <div>
            <div className="text-xs font-medium">Início da semana</div>
            <div className="text-[11px] text-zinc-500">Afeta visão semanal, mensal e metas semanais</div>
          </div>
          <select
            value={settings.weekStartsOn}
            onChange={(e) =>
              updateSettings({ weekStartsOn: Number(e.target.value) as 0 | 1 })
            }
            className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium"
          >
            <option value={1}>Segunda-feira</option>
            <option value={0}>Domingo</option>
          </select>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-zinc-800">
          <div>
            <div className="text-xs font-medium flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Lembretes locais (Web Notifications)
            </div>
            <div className="text-[11px] text-zinc-500">
              Notifica no horário configurado em cada hábito enquanto o app estiver aberto
            </div>
          </div>
          {isNotificationsSupported() ? (
            <button
              onClick={handleToggleNotifications}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                settings.notificationsEnabled
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
              }`}
            >
              {settings.notificationsEnabled ? 'Ativado' : 'Ativar'}
            </button>
          ) : (
            <span className="text-[11px] text-zinc-400">Não suportado</span>
          )}
        </div>
      </section>

      {/* CATEGORIES */}
      <section className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-5 space-y-4">
        <h2 className="text-sm font-semibold">Categorias</h2>
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium"
            >
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: cat.color }}
              />
              <span>
                {cat.icon} {cat.name}
              </span>
              {categories.length > 1 && (
                <button
                  onClick={() => deleteCategory(cat.id)}
                  className="text-zinc-400 hover:text-rose-500 ml-0.5 cursor-pointer"
                  title="Remover categoria"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>

        <form onSubmit={handleAddCategory} className="flex flex-wrap items-center gap-2 pt-1">
          <input
            type="text"
            value={newCatIcon}
            onChange={(e) => setNewCatIcon(e.target.value)}
            className="w-12 px-2 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-center text-sm"
            title="Emoji"
          />
          <input
            type="text"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="Nova categoria..."
            className="flex-1 min-w-[160px] px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs"
          />
          <input
            type="color"
            value={newCatColor}
            onChange={(e) => setNewCatColor(e.target.value)}
            className="w-9 h-9 rounded-xl bg-transparent cursor-pointer"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Adicionar
          </button>
        </form>
      </section>

      {/* ARCHIVED HABITS */}
      {archivedHabits.length > 0 && (
        <section className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold">Hábitos Arquivados ({archivedHabits.length})</h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Hábitos arquivados mantêm todo o histórico intacto nos mapas de calor e estatísticas.
          </p>
          <div className="space-y-2">
            {archivedHabits.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 text-xs"
              >
                <span className="font-medium">
                  {h.icon} {h.name}
                </span>
                <button
                  onClick={async () => {
                    await archiveHabit(h.id, false);
                    onNotify(`Hábito "${h.name}" restaurado!`);
                  }}
                  className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline font-medium cursor-pointer"
                >
                  <ArchiveRestore className="w-3.5 h-3.5" />
                  Restaurar
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* DEMO DATA & RESET */}
      <section className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <h2 className="text-sm font-semibold">Dados de Demonstração & Limpeza</h2>
        </div>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Carregue 150 dias de histórico realista (incluindo pulos com motivo, quantitativos, negativos e correlações) para testar todos os gráficos, ou limpe seus dados.
        </p>
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            onClick={async () => {
              await loadDemoData();
              onNotify('Dados de demonstração carregados (150 dias de histórico)!');
            }}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium cursor-pointer"
          >
            Carregar dados de demonstração
          </button>

          {!confirmReset ? (
            <button
              onClick={() => setConfirmReset(true)}
              className="px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-medium cursor-pointer"
            >
              Limpar todos os hábitos
            </button>
          ) : (
            <button
              onClick={async () => {
                await clearAllData();
                setConfirmReset(false);
                onNotify('Todos os hábitos e registros foram apagados.');
              }}
              className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 cursor-pointer"
            >
              Confirmar limpeza total
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
