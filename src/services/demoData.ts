import { db, DEFAULT_CATEGORIES } from '../db/database';
import type { Habit, HabitEntry, SkipReasonTag } from '../types/habit';
import { addDays, getWeekday, todayStr } from '../utils/dates';

/**
 * Generates ~160 days of realistic habit data including:
 * - Binary, quantitative, and negative habits
 * - Multiple frequency types (daily, specific days, weekly target, monthly target, interval)
 * - Realistic skips with reasons (e.g., medical exam, travel)
 * - Intentional correlations (e.g., Gym + Water + Early Sleep)
 */
export async function loadDemoData(): Promise<void> {
  const today = todayStr();
  const startDate = addDays(today, -150);

  const demoHabits: Habit[] = [
    {
      id: 'demo-academia',
      name: 'Academia / Treino',
      description: 'Treino de força ou cardio por pelo menos 45 min',
      type: 'binary',
      color: '#10b981',
      icon: '🏋️',
      categoryId: 'cat-saude',
      timeOfDay: 'morning',
      frequencyType: 'specific_days',
      specificDays: [1, 2, 3, 4, 5], // Seg a Sex
      monthlySkipLimit: 3,
      reminderTime: '07:00',
      order: 0,
      archived: false,
      createdAt: startDate,
    },
    {
      id: 'demo-agua',
      name: 'Beber Água',
      description: 'Meta diária de hidratação',
      type: 'quantitative',
      color: '#0d9488',
      icon: '💧',
      categoryId: 'cat-saude',
      timeOfDay: 'anytime',
      frequencyType: 'daily',
      goalValue: 2000,
      unit: 'ml',
      stepValue: 250,
      monthlySkipLimit: null,
      reminderTime: null,
      order: 1,
      archived: false,
      createdAt: startDate,
    },
    {
      id: 'demo-leitura',
      name: 'Leitura Diária',
      description: 'Ler livros técnicos ou literatura antes de dormir',
      type: 'quantitative',
      color: '#d97706',
      icon: '📚',
      categoryId: 'cat-estudo',
      timeOfDay: 'evening',
      frequencyType: 'daily',
      goalValue: 25,
      unit: 'páginas',
      stepValue: 5,
      monthlySkipLimit: 4,
      reminderTime: '21:30',
      order: 2,
      archived: false,
      createdAt: startDate,
    },
    {
      id: 'demo-meditacao',
      name: 'Meditação / Respiração',
      description: '10 minutos de mindfulness',
      type: 'binary',
      color: '#65a30d',
      icon: '🧘',
      categoryId: 'cat-mente',
      timeOfDay: 'morning',
      frequencyType: 'weekly_target',
      targetCount: 4,
      monthlySkipLimit: 2,
      reminderTime: '08:00',
      order: 3,
      archived: false,
      createdAt: startDate,
    },
    {
      id: 'demo-acucar',
      name: 'Zero Açúcar Refinado',
      description: 'Evitar doces industrializados e refrigerantes',
      type: 'negative',
      color: '#ea580c',
      icon: '🚫',
      categoryId: 'cat-saude',
      timeOfDay: 'anytime',
      frequencyType: 'daily',
      goalValue: 0,
      monthlySkipLimit: 2,
      reminderTime: null,
      order: 4,
      archived: false,
      createdAt: startDate,
    },
    {
      id: 'demo-redes',
      name: 'Limitar Redes Sociais',
      description: 'Máximo de 45 minutos por dia',
      type: 'negative',
      color: '#e11d48',
      icon: '📱',
      categoryId: 'cat-mente',
      timeOfDay: 'evening',
      frequencyType: 'daily',
      goalValue: 45,
      unit: 'min',
      stepValue: 15,
      monthlySkipLimit: null,
      reminderTime: null,
      order: 5,
      archived: false,
      createdAt: startDate,
    },
    {
      id: 'demo-revisao',
      name: 'Revisão Financeira',
      description: 'Organizar gastos e investimentos',
      type: 'binary',
      color: '#16a34a',
      icon: '💰',
      categoryId: 'cat-estilo',
      timeOfDay: 'afternoon',
      frequencyType: 'monthly_target',
      targetCount: 4,
      monthlySkipLimit: null,
      reminderTime: null,
      order: 6,
      archived: false,
      createdAt: startDate,
    },
  ];

  // Deterministic pseudo-random helper for consistent realistic history
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const entries: HabitEntry[] = [];
  const skipNotes: Record<SkipReasonTag, string[]> = {
    health: ['Exame de sangue em jejum', 'Consulta médica pela manhã', 'Dor de cabeça forte'],
    travel: ['Viagem a trabalho', 'Voo cedo para outra cidade'],
    work: ['Entrega urgente no trabalho', 'Reunião fora do horário'],
    rest: ['Dia de recuperação muscular', 'Descanso programado'],
    other: ['Imprevisto familiar'],
  };

  for (let offset = 150; offset >= 1; offset--) {
    const date = addDays(today, -offset);
    const wd = getWeekday(date);
    const isWeekend = wd === 0 || wd === 6;

    // 1. Academia (Mon-Fri)
    let didGym = false;
    if (!isWeekend) {
      const r = rand();
      if (r < 0.78) {
        didGym = true;
        entries.push({
          id: `demo-academia_${date}`,
          habitId: 'demo-academia',
          date,
          status: 'completed',
          updatedAt: Date.now(),
        });
      } else if (r < 0.86) {
        const reasons: SkipReasonTag[] = ['health', 'travel', 'work', 'rest'];
        const reason = reasons[Math.floor(rand() * reasons.length)];
        const notes = skipNotes[reason];
        entries.push({
          id: `demo-academia_${date}`,
          habitId: 'demo-academia',
          date,
          status: 'skipped',
          skipReason: reason,
          note: notes[Math.floor(rand() * notes.length)],
          updatedAt: Date.now(),
        });
      }
    }

    // 2. Água (correlated positively with Gym!)
    const waterProb = didGym ? 0.91 : 0.62;
    const rw = rand();
    if (rw < waterProb) {
      entries.push({
        id: `demo-agua_${date}`,
        habitId: 'demo-agua',
        date,
        status: 'completed',
        value: 2000 + Math.floor(rand() * 3) * 250,
        updatedAt: Date.now(),
      });
    } else if (rw < waterProb + 0.22) {
      entries.push({
        id: `demo-agua_${date}`,
        habitId: 'demo-agua',
        date,
        status: 'partial',
        value: 1000 + Math.floor(rand() * 3) * 250,
        updatedAt: Date.now(),
      });
    }

    // 3. Leitura (higher on weekdays)
    const readProb = isWeekend ? 0.58 : 0.76;
    const rl = rand();
    if (rl < readProb) {
      entries.push({
        id: `demo-leitura_${date}`,
        habitId: 'demo-leitura',
        date,
        status: 'completed',
        value: 25 + Math.floor(rand() * 20),
        updatedAt: Date.now(),
      });
    } else if (rl < readProb + 0.14) {
      entries.push({
        id: `demo-leitura_${date}`,
        habitId: 'demo-leitura',
        date,
        status: 'partial',
        value: 10 + Math.floor(rand() * 10),
        updatedAt: Date.now(),
      });
    } else if (rl < readProb + 0.18) {
      entries.push({
        id: `demo-leitura_${date}`,
        habitId: 'demo-leitura',
        date,
        status: 'skipped',
        skipReason: 'travel',
        note: 'Cheguei tarde de viagem',
        updatedAt: Date.now(),
      });
    }

    // 4. Meditação (4x/week target, correlated with Gym)
    const medProb = didGym ? 0.72 : 0.42;
    if (rand() < medProb) {
      entries.push({
        id: `demo-meditacao_${date}`,
        habitId: 'demo-meditacao',
        date,
        status: 'completed',
        updatedAt: Date.now(),
      });
    }

    // 5. Zero Açúcar (negative binary)
    const sugarProb = isWeekend ? 0.55 : 0.82;
    const rs = rand();
    if (rs < sugarProb) {
      entries.push({
        id: `demo-acucar_${date}`,
        habitId: 'demo-acucar',
        date,
        status: 'completed',
        updatedAt: Date.now(),
      });
    } else if (rs < sugarProb + 0.05) {
      entries.push({
        id: `demo-acucar_${date}`,
        habitId: 'demo-acucar',
        date,
        status: 'skipped',
        skipReason: 'other',
        note: 'Aniversário em família',
        updatedAt: Date.now(),
      });
    } else {
      entries.push({
        id: `demo-acucar_${date}`,
        habitId: 'demo-acucar',
        date,
        status: 'failed',
        updatedAt: Date.now(),
      });
    }

    // 6. Limitar Redes Sociais (negative with max 45 min)
    const socialVal = isWeekend
      ? Math.floor(rand() * 90)
      : Math.floor(rand() * 65);
    entries.push({
      id: `demo-redes_${date}`,
      habitId: 'demo-redes',
      date,
      status: socialVal <= 45 ? 'completed' : 'failed',
      value: socialVal,
      updatedAt: Date.now(),
    });

    // 7. Revisão Financeira (Sundays mostly)
    if (wd === 0 && rand() < 0.8) {
      entries.push({
        id: `demo-revisao_${date}`,
        habitId: 'demo-revisao',
        date,
        status: 'completed',
        updatedAt: Date.now(),
      });
    }
  }

  // Add a couple entries for today so the dashboard feels alive immediately
  entries.push({
    id: `demo-agua_${today}`,
    habitId: 'demo-agua',
    date: today,
    status: 'partial',
    value: 1250,
    updatedAt: Date.now(),
  });

  await db.transaction('rw', [db.categories, db.habits, db.entries], async () => {
    await db.categories.clear();
    await db.habits.clear();
    await db.entries.clear();
    await db.categories.bulkAdd(DEFAULT_CATEGORIES);
    await db.habits.bulkAdd(demoHabits);
    await db.entries.bulkAdd(entries);
  });
}

export async function clearAllData(): Promise<void> {
  await db.transaction('rw', [db.habits, db.entries], async () => {
    await db.habits.clear();
    await db.entries.clear();
  });
}
