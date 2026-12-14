import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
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
  Menu,
  Moon,
  Plus,
  Settings,
  Sun,
  WifiOff,
  X,
} from 'lucide-react';
import { db, DEFAULT_SETTINGS, initializeDatabase } from './db/database';
import { updateSettings } from './db/actions';
import { checkAndFireReminders } from './services/notifications';
import type { AppView, Habit, HabitEntry, HabitStats, WellnessSignal } from './types/habit';
import { formatRelativeTimestamp } from './utils/dates';
import { buildEntryMap, computeHabitStats, groupEntriesByHabit } from './utils/habitEngine';
import { useToday } from './hooks/useToday';
import { TodayView } from './components/TodayView';

const HabitsView = lazy(() =>
  import('./components/HabitsView').then((m) => ({ default: m.HabitsView }))
);
const WellnessView = lazy(() =>
  import('./components/WellnessView').then((m) => ({ default: m.WellnessView }))
);
const WeeklyView = lazy(() =>
  import('./components/WeeklyView').then((m) => ({ default: m.WeeklyView }))
);
const MonthlyView = lazy(() =>
  import('./components/MonthlyView').then((m) => ({ default: m.MonthlyView }))
);
const AnnualView = lazy(() =>
  import('./components/AnnualView').then((m) => ({ default: m.AnnualView }))
);
const StatsView = lazy(() =>
  import('./components/StatsView').then((m) => ({ default: m.StatsView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const HabitModal = lazy(() =>
  import('./components/HabitModal').then((m) => ({ default: m.HabitModal }))
);
const SkipModal = lazy(() =>
  import('./components/SkipModal').then((m) => ({ default: m.SkipModal }))
);
const SignalModal = lazy(() =>
  import('./components/SignalModal').then((m) => ({ default: m.SignalModal }))
);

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

const MOBILE_PRIMARY_VIEWS: AppView[] = ['today', 'weekly', 'monthly', 'habits'];
const MOBILE_SECONDARY_VIEWS: AppView[] = ['annual', 'wellness', 'stats', 'settings'];

function computeEntriesSignature(list: HabitEntry[]): string {
  if (list.length === 0) return '0';
  let sum = 0;
  let max = 0;
  for (const e of list) {
    sum += e.updatedAt;
    if (e.updatedAt > max) max = e.updatedAt;
  }
  return `${list.length}:${max}:${sum}`;
}

const ViewLoadingFallback = () => (
  <div className="py-12 text-center text-xs text-[var(--text-muted)]">
    Carregando visualização...
  </div>
);

export function App() {
  const today = useToday();
  const prevTodayRef = useRef(today);

  const [ready, setReady] = useState(false);
  const [view, setView] = useState<AppView>('today');
  const [selectedDate, setSelectedDate] = useState(today);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true
  );

  // Modals
  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [skipTarget, setSkipTarget] = useState<{ habit: Habit; dateStr: string } | null>(null);
  const [signalModalOpen, setSignalModalOpen] = useState(false);
  const [editingSignal, setEditingSignal] = useState<WellnessSignal | null>(null);

  // Toast
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  useEffect(() => {
    initializeDatabase().then(() => setReady(true));
  }, []);

  // Keep selectedDate synced on midnight rollover if the user was viewing today
  useEffect(() => {
    if (prevTodayRef.current !== today) {
      setSelectedDate((curr) => (curr === prevTodayRef.current ? today : curr));
      prevTodayRef.current = today;
    }
  }, [today]);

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

  useEffect(() => {
    if (!mobileMoreOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMoreOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileMoreOpen]);

  const categories = useLiveQuery(() => db.categories.orderBy('order').toArray(), []) ?? [];
  const habits = useLiveQuery(() => db.habits.orderBy('order').toArray(), []) ?? [];
  const entries = useLiveQuery(() => db.entries.toArray(), []) ?? [];
  const signals = useLiveQuery(() => db.signals.orderBy('order').toArray(), []) ?? [];
  const signalLogs = useLiveQuery(() => db.signalLogs.toArray(), []) ?? [];
  const settingsRecord = useLiveQuery(() => db.settings.get('settings'), []);
  const settings = settingsRecord ?? DEFAULT_SETTINGS;

  // Listen to OS dark mode changes
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemDark(mq.matches);
    const listener = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, []);

  const resolvedTheme: 'light' | 'dark' =
    settings.theme === 'system' ? (systemDark ? 'dark' : 'light') : settings.theme;

  // Apply theme class, meta theme-color, and localStorage cache for anti-FOUC
  useEffect(() => {
    const isDark = resolvedTheme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', isDark ? '#09090b' : '#fafafa');
    try {
      localStorage.setItem('ritmo-theme', settings.theme);
    } catch {
      // Ignore storage quota/privacy errors
    }
  }, [resolvedTheme, settings.theme]);

  // Local notification reminder check
  useEffect(() => {
    if (!settings.notificationsEnabled) return;
    checkAndFireReminders(habits, entries, true);
    const id = setInterval(() => {
      checkAndFireReminders(habits, entries, true);
    }, 30000);
    return () => clearInterval(id);
  }, [habits, entries, settings.notificationsEnabled]);

  // Shared O(E) entryMap & grouped entries
  const entryMap = useMemo(() => buildEntryMap(entries), [entries]);
  const entriesByHabit = useMemo(() => groupEntriesByHabit(entries), [entries]);

  // Incremental per-habit stats cache so updating 1 habit doesn't recompute all others
  const statsCacheRef = useRef<{
    weekStartsOn: 0 | 1;
    today: string;
    items: Map<string, { habit: Habit; sig: string; stats: HabitStats }>;
  }>({
    weekStartsOn: settings.weekStartsOn,
    today,
    items: new Map(),
  });

  const statsMap = useMemo(() => {
    const cache = statsCacheRef.current;
    if (cache.weekStartsOn !== settings.weekStartsOn || cache.today !== today) {
      cache.items.clear();
      cache.weekStartsOn = settings.weekStartsOn;
      cache.today = today;
    }

    const nextMap = new Map<string, HabitStats>();
    const activeIds = new Set<string>();

    for (const h of habits) {
      activeIds.add(h.id);
      const habitEntries = entriesByHabit.get(h.id) ?? [];
      const sig = computeEntriesSignature(habitEntries);
      const cached = cache.items.get(h.id);

      if (cached && cached.habit === h && cached.sig === sig) {
        nextMap.set(h.id, cached.stats);
      } else {
        const stats = computeHabitStats(
          h,
          entries,
          settings.weekStartsOn,
          today,
          habitEntries
        );
        cache.items.set(h.id, { habit: h, sig, stats });
        nextMap.set(h.id, stats);
      }
    }

    for (const id of cache.items.keys()) {
      if (!activeIds.has(id)) cache.items.delete(id);
    }

    return nextMap;
  }, [habits, entries, entriesByHabit, settings.weekStartsOn, today]);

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
    const next = resolvedTheme === 'dark' ? 'light' : 'dark';
    updateSettings({ theme: next });
  };

  const handleLoadDemo = async () => {
    const { loadDemoData } = await import('./services/demoData');
    await loadDemoData();
    showToast('Dados de demonstração carregados (150 dias)!');
  };

  const mobilePrimaryNav = NAV_ITEMS.filter((item) =>
    MOBILE_PRIMARY_VIEWS.includes(item.id)
  );
  const mobileSecondaryNav = NAV_ITEMS.filter((item) =>
    MOBILE_SECONDARY_VIEWS.includes(item.id)
  );
  const isSecondaryActive = MOBILE_SECONDARY_VIEWS.includes(view);

  if (!ready) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[var(--surface-canvas)]">
        <div className="text-sm text-[var(--text-muted)] animate-pulse">Carregando Ritmo...</div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-60 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--surface-card)] backdrop-blur px-3.5 py-5 sticky top-0 h-dvh">
        {/* Brand */}
        <div className="flex items-center justify-between px-2 mb-6">
          <div className="flex items-center gap-2.5">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="Ritmo" className="w-7 h-7 rounded-lg" />
            <div>
              <div className="font-semibold text-sm tracking-tight leading-none">Ritmo</div>
              <div className="text-[11px] text-[var(--text-muted)] mt-0.5">Habit Tracker</div>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleQuickTheme}
            aria-label={
              resolvedTheme === 'dark'
                ? 'Alternar para tema claro'
                : 'Alternar para tema escuro'
            }
            className="min-w-9 min-h-9 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
            title="Alternar tema"
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* New Habit CTA */}
        <button
          type="button"
          onClick={() => {
            setEditingHabit(null);
            setHabitModalOpen(true);
          }}
          className="flex items-center justify-center gap-2 w-full min-h-10 py-2 px-3 mb-5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-medium transition-colors shadow-xs cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Novo hábito
        </button>

        {/* Navigation */}
        <nav aria-label="Navegação principal" className="space-y-1 flex-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setView(item.id)}
                className={`w-full flex items-center justify-between px-3 min-h-10 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <item.icon className="w-4 h-4" aria-hidden="true" />
                  {item.label}
                </span>
                {item.id === 'settings' && backupOverdue && (
                  <span
                    className="w-2 h-2 rounded-full bg-amber-500"
                    title="Backup recomendado"
                    aria-label="Backup recomendado"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer Status: Offline + Backup */}
        <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2 text-xs">
          {!isOnline && (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--warning-soft)] text-[var(--warning-text)] font-medium">
              <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
              Modo Offline ativo
            </div>
          )}
          <button
            type="button"
            onClick={() => setView('settings')}
            className="w-full flex items-center justify-between px-2.5 min-h-10 rounded-xl bg-[var(--surface-subtle)] hover:bg-[var(--surface-muted)] transition-colors text-left cursor-pointer"
          >
            <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
              <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
              Backup
            </span>
            <span
              className={`font-medium ${
                backupOverdue
                  ? 'text-[var(--warning-text)]'
                  : 'text-[var(--accent-text)]'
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
      <div className="flex-1 flex flex-col min-w-0 pb-24 md:pb-8">
        {/* Mobile Top Bar */}
        <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-2.5 bg-[var(--surface-elevated)]/95 backdrop-blur border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="Ritmo" className="w-6 h-6 rounded-md" />
            <span className="font-semibold text-sm">Ritmo</span>
            {!isOnline && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--warning-soft)] text-[var(--warning-text)] text-[11px] font-medium">
                <WifiOff className="w-3 h-3" aria-hidden="true" />
                Offline
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleQuickTheme}
              aria-label={
                resolvedTheme === 'dark'
                  ? 'Alternar para tema claro'
                  : 'Alternar para tema escuro'
              }
              className="min-w-11 min-h-11 rounded-xl flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingHabit(null);
                setHabitModalOpen(true);
              }}
              aria-label="Novo hábito"
              className="min-w-11 min-h-11 rounded-xl flex items-center justify-center bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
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
              entryMap={entryMap}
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

          <Suspense fallback={<ViewLoadingFallback />}>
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
                entryMap={entryMap}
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
                entryMap={entryMap}
                weekStartsOn={settings.weekStartsOn}
                onOpenSkip={(h, d) => setSkipTarget({ habit: h, dateStr: d })}
                onJumpToDay={handleJumpToDay}
              />
            )}

            {view === 'annual' && (
              <AnnualView
                habits={habits}
                entries={entries}
                entryMap={entryMap}
                onJumpToDay={handleJumpToDay}
              />
            )}

            {view === 'stats' && (
              <StatsView
                habits={habits}
                entries={entries}
                entryMap={entryMap}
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
          </Suspense>
        </main>
      </div>

      {/* Mobile Bottom Navigation (4 core tabs + More drawer trigger) */}
      <nav
        aria-label="Navegação móvel"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--surface-elevated)]/95 backdrop-blur border-t border-[var(--border-subtle)] px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] grid grid-cols-5 gap-1"
      >
        {mobilePrimaryNav.map((item) => {
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                setMobileMoreOpen(false);
                setView(item.id);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-11 rounded-xl text-[11px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'text-[var(--accent-text)] bg-[var(--accent-soft)]'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              <item.icon className="w-4 h-4" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          aria-expanded={mobileMoreOpen}
          aria-label="Mais visualizações e configurações"
          onClick={() => setMobileMoreOpen((v) => !v)}
          className={`relative flex flex-col items-center justify-center gap-0.5 min-h-11 rounded-xl text-[11px] font-medium transition-colors cursor-pointer ${
            isSecondaryActive || mobileMoreOpen
              ? 'text-[var(--accent-text)] bg-[var(--accent-soft)]'
              : 'text-[var(--text-muted)]'
          }`}
        >
          <Menu className="w-4 h-4" aria-hidden="true" />
          <span>Mais</span>
          {backupOverdue && (
            <span
              className="absolute top-2 right-4 w-2 h-2 rounded-full bg-amber-500"
              aria-label="Backup recomendado"
            />
          )}
        </button>
      </nav>

      {/* Mobile Secondary Views Bottom Sheet */}
      {mobileMoreOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/50 backdrop-blur-xs flex items-end"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileMoreOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mais seções do Ritmo"
            className="w-full bg-[var(--surface-elevated)] border-t border-[var(--border-subtle)] rounded-t-2xl p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Explorar & Configurações</span>
              <button
                type="button"
                aria-label="Fechar menu"
                onClick={() => setMobileMoreOpen(false)}
                className="min-w-10 min-h-10 rounded-xl flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {mobileSecondaryNav.map((item) => {
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => {
                      setView(item.id);
                      setMobileMoreOpen(false);
                    }}
                    className={`flex items-center justify-between px-3.5 min-h-12 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-emerald-600 bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <item.icon className="w-4 h-4" aria-hidden="true" />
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
            </div>
          </div>
        </div>
      )}

      {/* Lazy Modals */}
      <Suspense fallback={null}>
        {habitModalOpen && (
          <HabitModal
            habit={editingHabit}
            categories={categories}
            nextOrder={habits.length}
            onOpenSkip={(h) => {
              setHabitModalOpen(false);
              setEditingHabit(null);
              setSkipTarget({ habit: h, dateStr: today });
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
      </Suspense>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 md:bottom-6 right-4 z-50 px-4 py-2.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium shadow-xl border border-zinc-800 dark:border-zinc-200 max-w-[calc(100vw-2rem)]"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
