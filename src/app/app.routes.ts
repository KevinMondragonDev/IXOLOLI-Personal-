import { Routes } from '@angular/router';
import { NutritionComponent } from './components/nutrition/nutrition.component';
import { TrainingComponent } from './components/training/training.component';

export const routes: Routes = [
  { path: '', component: NutritionComponent },
  { path: 'entrenamiento', component: TrainingComponent },
  { path: '**', redirectTo: '' }
];
