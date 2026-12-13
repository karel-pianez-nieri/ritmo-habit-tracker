import React, { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BarChart3,
  Calendar,
  CalendarDays,
  Grid3X3,
  HardDrive,
  HeartPulse,
  LayoutDashboard,
  ListChecks,
  Moon,
  Plus,
  Settings,
  Sun,
  WifiOff,
} from 'lucide-react';
import { db, DEFAULT_SETTINGS, initializeDatabase } from './db/database';
import { updateSettings } from './db/actions';
import { loadDemoData } from './services/demoData';
import { checkAndFireReminders } from './services/notifications';
import type { AppView, Habit, HabitStats, WellnessSignal } from './types/habit';
import { formatRelativeTimestamp, todayStr } from './utils/dates';
import { computeHabitStats } from './utils/habitEngine';
import { TodayView } from './components/TodayView';
import { HabitsView } from './components/HabitsView';
import { WellnessView } from './components/WellnessView';
import { WeeklyView } from './components/WeeklyView';
import { MonthlyView } from './components/MonthlyView';
import { AnnualView } from './components/AnnualView';
import { StatsView } from './components/StatsView';
import { SettingsView } from './components/SettingsView';
import { HabitModal } from './components/HabitModal';
import { SkipModal } from './components/SkipModal';
import { SignalModal } from './components/SignalModal';

const NAV_ITEMS: { id: AppView; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'today', label: 'Hoje', icon: LayoutDashboard },
  { id: 'weekly', label: 'Semanal', icon: CalendarDays },
  { id: 'monthly', label: 'Mensal', icon: Calendar },
  { id: 'annual', label: 'Anual', icon: Grid3X3 },
  { id: 'habits', label: 'Hábitos', icon: ListChecks },
  { id: 'wellness', label: 'Bem-estar', icon: HeartPulse },
  { id: 'stats', label: 'Estatísticas', icon: BarChart3 },
  { id: 'settings', label: 'Backup & Config', icon: Settings },
];

export function App() {
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<AppView>('today');
  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Modals
  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [skipTarget, setSkipTarget] = useState<{ habit: Habit; dateStr: string } | null>(null);
  const [signalModalOpen, setSignalModalOpen] = useState(false);
  const [editingSignal, setEditingSignal] = useState<WellnessSignal | null>(null);

  // Toast
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3500);
  };

  useEffect(() => {
    initializeDatabase().then(() => setReady(true));
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [view]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const categories = useLiveQuery(() => db.categories.orderBy('order').toArray(), []) ?? [];
  const habits = useLiveQuery(() => db.habits.orderBy('order').toArray(), []) ?? [];
  const entries = useLiveQuery(() => db.entries.toArray(), []) ?? [];
  const signals = useLiveQuery(() => db.signals.orderBy('order').toArray(), []) ?? [];
  const signalLogs = useLiveQuery(() => db.signalLogs.toArray(), []) ?? [];
  const settingsRecord = useLiveQuery(() => db.settings.get('settings'), []);
  const settings = settingsRecord ?? DEFAULT_SETTINGS;

  // Apply theme class
  useEffect(() => {
    const root = document.documentElement;
    const apply = (isDark: boolean) => {
      root.classList.toggle('dark', isDark);
    };
    if (settings.theme === 'dark') {
      apply(true);
    } else if (settings.theme === 'light') {
      apply(false);
    } else {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      apply(mq.matches);
      const listener = (e: MediaQueryListEvent) => apply(e.matches);
      mq.addEventListener('change', listener);
      return () => mq.removeEventListener('change', listener);
    }
  }, [settings.theme]);

  // Local notification reminder check
  useEffect(() => {
    if (!settings.notificationsEnabled) return;
    checkAndFireReminders(habits, entries, true);
    const id = setInterval(() => {
      checkAndFireReminders(habits, entries, true);
    }, 30000);
    return () => clearInterval(id);
  }, [habits, entries, settings.notificationsEnabled]);

  // Precompute stats map for all habits
  const statsMap = useMemo(() => {
    const map = new Map<string, HabitStats>();
    for (const h of habits) {
      map.set(h.id, computeHabitStats(h, entries, settings.weekStartsOn));
    }
    return map;
  }, [habits, entries, settings.weekStartsOn]);

  // Backup overdue check
  const backupOverdue = useMemo(() => {
    if (habits.length === 0) return false;
    if (!settings.lastBackupAt) return true;
    const daysSince = (Date.now() - settings.lastBackupAt) / 86400000;
    return daysSince >= settings.backupReminderDays;
  }, [habits.length, settings.lastBackupAt, settings.backupReminderDays]);

  const handleJumpToDay = (dateStr: string) => {
    setSelectedDate(dateStr);
    setView('today');
  };

  const toggleQuickTheme = () => {
    const next = settings.theme === 'dark' ? 'light' : 'dark';
    updateSettings({ theme: next });
  };

  const handleLoadDemo = async () => {
    await loadDemoData();
    showToast('Dados de demonstração carregados (150 dias)!');
  };

  if (!ready) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-zinc-50 dark:bg-zinc-950">
        <div className="text-sm text-zinc-500 animate-pulse">Carregando Ritmo...</div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-60 shrink-0 border-r border-zinc-200/80 dark:border-zinc-800/80 bg-white/80 dark:bg-zinc-950/90 backdrop-blur px-3.5 py-5 sticky top-0 h-dvh">
        {/* Brand */}
        <div className="flex items-center justify-between px-2 mb-6">
          <div className="flex items-center gap-2.5">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="Ritmo" className="w-7 h-7 rounded-lg" />
            <div>
              <div className="font-semibold text-sm tracking-tight leading-none">Ritmo</div>
              <div className="text-[10px] text-zinc-400 mt-0.5">Habit Tracker</div>
            </div>
          </div>
          <button
            onClick={toggleQuickTheme}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
            title="Alternar tema"
          >
            {settings.theme === 'dark' ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* New Habit CTA */}
        <button
          onClick={() => {
            setEditingHabit(null);
            setHabitModalOpen(true);
          }}
          className="flex items-center justify-center gap-2 w-full py-2 px-3 mb-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition shadow-xs cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Novo hábito
        </button>

        {/* Navigation */}
        <nav className="space-y-1 flex-1">
          {NAV_ITEMS.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setView(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                  active
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <item.icon className="w-4 h-4" />
                  {item.label}
                </span>
                {item.id === 'settings' && backupOverdue && (
                  <span
                    className="w-2 h-2 rounded-full bg-amber-500"
                    title="Backup recomendado"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer Status: Offline + Backup */}
        <div className="pt-4 border-t border-zinc-200/80 dark:border-zinc-800 space-y-2 text-[11px]">
          {!isOnline && (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 font-medium">
              <WifiOff className="w-3.5 h-3.5" />
              Modo Offline ativo
            </div>
          )}
          <button
            onClick={() => setView('settings')}
            className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl bg-zinc-100/80 dark:bg-zinc-900 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition text-left cursor-pointer"
          >
            <span className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
              <HardDrive className="w-3.5 h-3.5" />
              Backup
            </span>
            <span
              className={`font-medium ${
                backupOverdue
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {settings.lastBackupAt
                ? formatRelativeTimestamp(settings.lastBackupAt)
                : 'Pendente'}
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-8">
        {/* Mobile Top Bar */}
        <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-white/90 dark:bg-zinc-950/90 backdrop-blur border-b border-zinc-200/80 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="Ritmo" className="w-6 h-6 rounded-md" />
            <span className="font-semibold text-sm">Ritmo</span>
            {!isOnline && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-medium">
                <WifiOff className="w-3 h-3" />
                Offline
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={toggleQuickTheme}
              className="p-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              {settings.theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
            <button
              onClick={() => {
                setEditingHabit(null);
                setHabitModalOpen(true);
              }}
              className="p-2 rounded-xl bg-emerald-600 text-white"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {view === 'today' && (
            <TodayView
              selectedDate={selectedDate}
              onChangeDate={setSelectedDate}
              habits={habits}
              entries={entries}
              categories={categories}
              statsMap={statsMap}
              weekStartsOn={settings.weekStartsOn}
              onNewHabit={() => {
                setEditingHabit(null);
                setHabitModalOpen(true);
              }}
              onManageHabits={() => setView('habits')}
              onOpenSkip={(h, d) => setSkipTarget({ habit: h, dateStr: d })}
              onLoadDemo={handleLoadDemo}
            />
          )}

          {view === 'habits' && (
            <HabitsView
              habits={habits}
              categories={categories}
              statsMap={statsMap}
              onNewHabit={() => {
                setEditingHabit(null);
                setHabitModalOpen(true);
              }}
              onEditHabit={(h) => {
                setEditingHabit(h);
                setHabitModalOpen(true);
              }}
              onLoadDemo={handleLoadDemo}
            />
          )}

          {view === 'wellness' && (
            <WellnessView
              signals={signals}
              signalLogs={signalLogs}
              habits={habits}
              entries={entries}
              onNewSignal={() => {
                setEditingSignal(null);
                setSignalModalOpen(true);
              }}
              onEditSignal={(s) => {
                setEditingSignal(s);
                setSignalModalOpen(true);
              }}
            />
          )}

          {view === 'weekly' && (
            <WeeklyView
              habits={habits}
              entries={entries}
              statsMap={statsMap}
              weekStartsOn={settings.weekStartsOn}
              onOpenSkip={(h, d) => setSkipTarget({ habit: h, dateStr: d })}
              onEditHabit={(h) => {
                setEditingHabit(h);
                setHabitModalOpen(true);
              }}
            />
          )}

          {view === 'monthly' && (
            <MonthlyView
              habits={habits}
              entries={entries}
              weekStartsOn={settings.weekStartsOn}
              onOpenSkip={(h, d) => setSkipTarget({ habit: h, dateStr: d })}
              onJumpToDay={handleJumpToDay}
            />
          )}

          {view === 'annual' && (
            <AnnualView
              habits={habits}
              entries={entries}
              onJumpToDay={handleJumpToDay}
            />
          )}

          {view === 'stats' && (
            <StatsView
              habits={habits}
              entries={entries}
              signals={signals}
              signalLogs={signalLogs}
              statsMap={statsMap}
              onJumpToDay={handleJumpToDay}
              onOpenWellness={() => setView('wellness')}
            />
          )}

          {view === 'settings' && (
            <SettingsView
              settings={settings}
              categories={categories}
              habits={habits}
              onNotify={showToast}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-zinc-950/95 backdrop-blur border-t border-zinc-200 dark:border-zinc-800 px-1 py-1.5 flex justify-between overflow-x-auto gap-0.5">
        {NAV_ITEMS.map((item) => {
          const active = view === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setView(item.id)}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-medium transition shrink-0 ${
                active
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <item.icon className="w-4 h-4" />
              <span>{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      {habitModalOpen && (
        <HabitModal
          habit={editingHabit}
          categories={categories}
          nextOrder={habits.length}
          onOpenSkip={(h) => {
            setHabitModalOpen(false);
            setEditingHabit(null);
            setSkipTarget({ habit: h, dateStr: todayStr() });
          }}
          onClose={() => {
            setHabitModalOpen(false);
            setEditingHabit(null);
          }}
        />
      )}

      {skipTarget && (
        <SkipModal
          habit={skipTarget.habit}
          initialDate={skipTarget.dateStr}
          entries={entries}
          onClose={() => setSkipTarget(null)}
        />
      )}

      {signalModalOpen && (
        <SignalModal
          signal={editingSignal}
          nextOrder={signals.length}
          onClose={() => {
            setSignalModalOpen(false);
            setEditingSignal(null);
          }}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 z-50 px-4 py-2.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium shadow-xl border border-zinc-800 dark:border-zinc-200">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
