import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { TrainingService, TrainingPlan, PlannedDay } from '../../services/training.service';

const SHORT_DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

@Component({
  selector: 'app-training',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="min-h-screen bg-gray-950 text-gray-100 font-sans pb-16">
      <!-- Header -->
      <div class="sticky top-0 z-30 bg-gray-950/95 backdrop-blur-md border-b border-gray-800 shadow-lg">
        <div class="max-w-3xl mx-auto px-4 md:px-8 pt-4 md:pt-6">
          <div class="flex justify-between items-center mb-4">
            <div>
              <h1 class="text-2xl md:text-3xl font-bold">
                <span class="bg-gradient-to-r from-orange-400 to-red-500 bg-clip-text text-transparent">Entrenamiento</span>
              </h1>
              <p *ngIf="plan" class="text-gray-500 text-xs md:text-sm">{{ plan.goal.race }} · {{ plan.goal.distance }}</p>
            </div>
            <a routerLink="/" class="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg text-xs font-medium transition-colors border border-gray-700">
              🥗 Nutrición
            </a>
          </div>

          <!-- Week selector -->
          <div *ngIf="plan" class="flex items-center justify-between gap-2 mb-3">
            <button (click)="changeWeek(-1)" [disabled]="week <= 1"
                    class="w-9 h-9 rounded-lg bg-gray-900 border border-gray-800 disabled:opacity-30 hover:border-gray-600">←</button>
            <div class="text-center">
              <div class="font-semibold">Semana {{ week }} <span class="text-gray-500 font-normal">/ {{ plan.goal.totalWeeks }}</span></div>
              <div class="text-xs text-gray-400">
                Fase {{ day?.phase?.id }}: {{ day?.phase?.name }}
                <span *ngIf="day?.deload" class="ml-1 px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300">descarga</span>
                <span *ngIf="day?.taper" class="ml-1 px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300">taper</span>
              </div>
            </div>
            <button (click)="changeWeek(1)" [disabled]="week >= plan.goal.totalWeeks"
                    class="w-9 h-9 rounded-lg bg-gray-900 border border-gray-800 disabled:opacity-30 hover:border-gray-600">→</button>
          </div>

          <!-- Day tabs -->
          <div *ngIf="plan" class="grid grid-cols-7 gap-1.5 pb-3">
            <button *ngFor="let label of shortDays; let i = index" (click)="selectDay(i)"
                    class="relative py-2 rounded-lg border text-xs font-medium transition-colors"
                    [ngClass]="{
                      'bg-orange-500/15 border-orange-500/60 text-orange-200': dayIndex === i,
                      'bg-gray-900 border-gray-800 text-gray-400 hover:border-gray-600': dayIndex !== i
                    }">
              {{ label }}
              <span class="block text-[10px] mt-0.5">{{ dayIcon(i) }}</span>
              <span *ngIf="isDayComplete(i)" class="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-[10px] leading-4 text-gray-950">✓</span>
              <span *ngIf="isToday(i)" class="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-orange-400"></span>
            </button>
          </div>
        </div>
      </div>

      <div class="max-w-3xl mx-auto px-4 md:px-8 pt-5 space-y-5">
        <div *ngIf="loading" class="text-gray-500 text-sm">Cargando plan…</div>

        <!-- Start-date prompt -->
        <div *ngIf="plan && !hasStart" class="p-4 rounded-xl border border-orange-500/40 bg-orange-500/10">
          <p class="text-sm text-orange-100 mb-3">¿Empiezas el plan esta semana? Así la app te abre cada día en la semana y el día que te tocan.</p>
          <button (click)="startThisWeek()" class="px-4 py-2 rounded-lg bg-orange-500 text-gray-950 text-sm font-semibold hover:bg-orange-400">
            Empezar esta semana
          </button>
        </div>

        <div *ngIf="plan && hasStart && currentWeek !== week" class="text-right">
          <button (click)="goToToday()" class="text-xs text-orange-300 hover:text-orange-200">Ir a hoy (semana {{ clampedCurrentWeek }}) →</button>
        </div>

        <!-- Day session -->
        <div *ngIf="day">
          <div class="flex items-baseline justify-between gap-3">
            <h2 class="text-lg font-semibold">{{ day.day }} · {{ day.focus }}</h2>
            <span class="text-xs text-gray-500 shrink-0">{{ doneCount }} / {{ day.exercises.length }}</span>
          </div>
          <p class="text-xs text-gray-400 mb-3">⏱ {{ day.duration }}</p>
          <div class="h-1.5 rounded-full bg-gray-800 mb-4 overflow-hidden">
            <div class="h-full bg-gradient-to-r from-orange-500 to-red-500 transition-all" [style.width.%]="progressPercent"></div>
          </div>

          <p *ngIf="day.taper && day.type === 'fuerza'" class="mb-3 text-xs text-violet-300">{{ day.phase.taperNote }}</p>
          <p *ngIf="day.deload && day.type === 'fuerza'" class="mb-3 text-xs text-sky-300">Semana de descarga: quita una serie a cada ejercicio y deja 2-3 repeticiones en reserva.</p>

          <div class="space-y-2.5">
            <ng-container *ngFor="let ex of day.exercises; let i = index">
            <h3 *ngIf="ex.block && ex.block !== day.exercises[i - 1]?.block"
                class="pt-3 text-xs font-semibold uppercase tracking-wide text-orange-300/80">{{ ex.block }}</h3>
            <button (click)="toggle(i)"
                    class="w-full flex items-start gap-3 p-4 rounded-xl border text-left transition-colors"
                    [ngClass]="{
                      'bg-emerald-900/20 border-emerald-500/30': isDone(i),
                      'bg-gray-900 border-gray-800 hover:border-gray-600': !isDone(i)
                    }">
              <span class="mt-0.5 w-6 h-6 shrink-0 rounded-md border-2 flex items-center justify-center text-sm"
                    [ngClass]="isDone(i) ? 'bg-emerald-500 border-emerald-500 text-gray-950' : 'border-gray-600'">
                {{ isDone(i) ? '✓' : '' }}
              </span>
              <span class="flex-1">
                <span class="block text-sm" [class.line-through]="isDone(i)" [class.text-gray-500]="isDone(i)">{{ ex.name }}</span>
                <span *ngIf="ex.reps || ex.rest" class="block text-xs text-gray-400 mt-0.5">
                  <ng-container *ngIf="ex.sets > 1">{{ ex.sets }} × </ng-container>{{ ex.reps }}
                  <span *ngIf="ex.rest" class="text-gray-500"> · descanso {{ ex.rest }}</span>
                </span>
              </span>
            </button>
            </ng-container>
          </div>
        </div>

        <!-- Phase goal + rules -->
        <details *ngIf="day && plan" class="rounded-xl border border-gray-800 bg-gray-900/60 p-4 text-sm">
          <summary class="cursor-pointer font-medium text-gray-300">Objetivo de la fase y reglas</summary>
          <p class="mt-3 text-gray-400"><span class="text-gray-200">Fase {{ day.phase.id }} ({{ day.phase.weeks[0] }}-{{ day.phase.weeks[1] }}):</span> {{ day.phase.goal }}</p>
          <ul class="mt-3 space-y-1.5 text-gray-400 list-disc pl-5">
            <li *ngFor="let rule of plan.rules">{{ rule }}</li>
          </ul>
          <p class="mt-3 text-gray-500 text-xs">{{ plan.goal.summary }}</p>
        </details>
      </div>
    </div>
  `
})
export class TrainingComponent implements OnInit {
  private training = inject(TrainingService);

  plan?: TrainingPlan;
  day?: PlannedDay;
  loading = true;
  week = 1;
  dayIndex = TrainingService.todayIndex();
  shortDays = SHORT_DAYS;
  hasStart = false;
  currentWeek: number | null = null;

  ngOnInit() {
    this.training.getPlan().subscribe(plan => {
      this.plan = plan;
      this.loading = false;
      this.goToToday();
    });
  }

  get clampedCurrentWeek(): number {
    const total = this.plan?.goal.totalWeeks ?? 1;
    return Math.min(Math.max(this.currentWeek ?? 1, 1), total);
  }

  get doneCount(): number {
    return this.training.countDone(this.week, this.dayIndex);
  }

  get progressPercent(): number {
    const total = this.day?.exercises.length ?? 0;
    return total ? (this.doneCount / total) * 100 : 0;
  }

  goToToday() {
    this.hasStart = !!this.training.getStartDate();
    this.currentWeek = this.training.getCurrentWeek();
    this.week = this.clampedCurrentWeek;
    this.dayIndex = TrainingService.todayIndex();
    this.refresh();
  }

  startThisWeek() {
    this.training.setStartDate(new Date());
    this.goToToday();
  }

  changeWeek(delta: number) {
    if (!this.plan) return;
    this.week = Math.min(Math.max(this.week + delta, 1), this.plan.goal.totalWeeks);
    this.refresh();
  }

  selectDay(i: number) {
    this.dayIndex = i;
    this.refresh();
  }

  toggle(i: number) {
    this.training.toggle(this.week, this.dayIndex, i);
  }

  isDone(i: number): boolean {
    return this.training.isDone(this.week, this.dayIndex, i);
  }

  isDayComplete(i: number): boolean {
    if (!this.plan) return false;
    const total = this.training.getPlannedDay(this.plan, this.week, i).exercises.length;
    return this.training.countDone(this.week, i) >= total;
  }

  isToday(i: number): boolean {
    return this.hasStart && this.week === this.currentWeek && i === TrainingService.todayIndex();
  }

  dayIcon(i: number): string {
    const type = this.plan?.weekTemplate[i].type;
    return type === 'fuerza' ? '🏋️' : type === 'carrera' ? '🏃' : '🧘';
  }

  private refresh() {
    if (this.plan) this.day = this.training.getPlannedDay(this.plan, this.week, this.dayIndex);
  }
}
