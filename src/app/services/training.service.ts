import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, shareReplay } from 'rxjs';

export interface Exercise {
  name: string;
  sets: number;
  reps: string;
  /** Descanso después de la serie (o de la pareja, en superseries). */
  rest?: string;
  /** Bloque de la sesión: Calentamiento, Principal, Superserie A… */
  block?: string;
}

export type DayType = 'fuerza' | 'carrera' | 'descanso';
export type RunSlot = 'calidad' | 'suave' | 'largo';

export interface DayTemplate {
  day: string;
  type: DayType;
  slot: 'A' | 'B' | 'C' | RunSlot | 'descanso';
}

export interface StrengthSession {
  focus: string;
  exercises: Exercise[];
}

export interface Phase {
  id: number;
  name: string;
  weeks: [number, number];
  goal: string;
  taperWeeks?: number[];
  taperNote?: string;
  strength: { A: StrengthSession; B: StrengthSession; C: StrengthSession };
  runComplements: Record<RunSlot, Exercise[]>;
}

export interface RunWeek {
  week: number;
  deload?: boolean;
  calidad: string;
  suave: string;
  largo: string;
}

export interface TrainingPlan {
  goal: { race: string; distance: string; totalWeeks: number; summary: string };
  rules: string[];
  weekTemplate: DayTemplate[];
  phases: Phase[];
  restDay: StrengthSession;
  strengthWarmup: Exercise[];
  strengthCooldown: Exercise[];
  runWarmup: Exercise[];
  runCooldown: Exercise[];
  running: RunWeek[];
}

/** Lo que se muestra para un día concreto del plan. */
export interface PlannedDay {
  day: string;
  type: DayType;
  focus: string;
  /** Duración aproximada de la sesión completa. */
  duration: string;
  exercises: Exercise[];
  phase: Phase;
  deload: boolean;
  taper: boolean;
}

const RUN_LABELS: Record<RunSlot, string> = {
  calidad: 'Carrera de calidad',
  suave: 'Carrera suave',
  largo: 'Carrera larga'
};

const STORAGE_KEY = 'ixololi_spartan';

interface StoredProgress {
  startDate?: string; // YYYY-MM-DD, siempre un lunes
  done: { [dayKey: string]: { [exerciseIndex: number]: boolean } };
}

@Injectable({ providedIn: 'root' })
export class TrainingService {
  private http = inject(HttpClient);
  private plan$?: Observable<TrainingPlan>;

  getPlan(): Observable<TrainingPlan> {
    this.plan$ ??= this.http.get<TrainingPlan>('/data/entrenamiento.json').pipe(shareReplay(1));
    return this.plan$;
  }

  /** Arma el contenido de un día (semana 1-based, dayIndex 0 = lunes). */
  getPlannedDay(plan: TrainingPlan, week: number, dayIndex: number): PlannedDay {
    const template = plan.weekTemplate[dayIndex];
    const phase = plan.phases.find(p => week >= p.weeks[0] && week <= p.weeks[1]) ?? plan.phases[0];
    const run = plan.running.find(r => r.week === week);
    const deload = !!run?.deload;
    const taper = !!phase.taperWeeks?.includes(week);

    const base = { day: template.day, phase, deload, taper };

    if (template.type === 'fuerza') {
      const session = phase.strength[template.slot as 'A' | 'B' | 'C'];
      const exercises = [...plan.strengthWarmup, ...session.exercises, ...plan.strengthCooldown];
      return { ...base, type: 'fuerza', focus: session.focus, duration: '≈ 60 min', exercises };
    }

    if (template.type === 'carrera') {
      const slot = template.slot as RunSlot;
      const mainRun: Exercise = { block: 'Carrera', name: run?.[slot] ?? '—', sets: 1, reps: '' };
      const complement = phase.runComplements[slot] ?? [];
      const exercises = [...plan.runWarmup, mainRun, ...complement, ...plan.runCooldown];
      // Desde la fase 2 la carrera larga crece por kilómetros y pasa de una hora.
      const duration = slot === 'largo' && phase.id > 1 ? 'Más de 60 min (según los km)' : '≈ 60 min';
      return { ...base, type: 'carrera', focus: RUN_LABELS[slot], duration, exercises };
    }

    return { ...base, type: 'descanso', focus: plan.restDay.focus, duration: '≈ 45 min', exercises: plan.restDay.exercises };
  }

  // ---- Fecha de inicio y semana actual ----

  getStartDate(): Date | null {
    const iso = this.read().startDate;
    if (!iso) return null;
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  /** Fija el inicio en el lunes de la semana que contiene `date`. */
  setStartDate(date: Date) {
    const monday = TrainingService.mondayOf(date);
    const data = this.read();
    data.startDate = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
    this.write(data);
  }

  /** Semana del plan que toca hoy (puede salir de 1..totalWeeks; quien llama decide cómo acotarla). */
  getCurrentWeek(today = new Date()): number | null {
    const start = this.getStartDate();
    if (!start) return null;
    const diffDays = Math.round((TrainingService.mondayOf(today).getTime() - start.getTime()) / 86_400_000);
    return Math.floor(diffDays / 7) + 1;
  }

  static todayIndex(today = new Date()): number {
    return (today.getDay() + 6) % 7;
  }

  static mondayOf(date: Date): Date {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    d.setDate(d.getDate() - TrainingService.todayIndex(d));
    return d;
  }

  // ---- Progreso (checklist) ----

  isDone(week: number, dayIndex: number, exerciseIndex: number): boolean {
    return !!this.read().done[this.dayKey(week, dayIndex)]?.[exerciseIndex];
  }

  toggle(week: number, dayIndex: number, exerciseIndex: number) {
    const data = this.read();
    const key = this.dayKey(week, dayIndex);
    data.done[key] ??= {};
    data.done[key][exerciseIndex] = !data.done[key][exerciseIndex];
    this.write(data);
  }

  countDone(week: number, dayIndex: number): number {
    return Object.values(this.read().done[this.dayKey(week, dayIndex)] ?? {}).filter(Boolean).length;
  }

  private dayKey(week: number, dayIndex: number): string {
    return `w${week}-d${dayIndex}`;
  }

  private read(): StoredProgress {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return { done: {}, ...parsed };
    } catch {
      return { done: {} };
    }
  }

  private write(data: StoredProgress) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }
}
