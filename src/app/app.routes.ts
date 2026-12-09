import { Routes } from '@angular/router';
import { NutritionComponent } from './components/nutrition/nutrition.component';

export const routes: Routes = [
  { path: '', component: NutritionComponent },
  { path: '**', redirectTo: '' }
];
