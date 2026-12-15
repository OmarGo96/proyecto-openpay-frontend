import { Routes } from '@angular/router';

export const cardRoutes: Routes = [
  {
    path: ':uuid',
    loadComponent: () => import('./pages/add-card/add-card.component').then(m => m.AddCardComponent)
  },
  {
    path: ':uuid/success',
    loadComponent: () => import('./pages/add-card-success/add-card-success.component').then(m => m.AddCardSuccessComponent)
  },
  {
    path: ':uuid/error',
    loadComponent: () => import('./pages/add-card-error/add-card-error.component').then(m => m.AddCardErrorComponent)
  }
];

export default cardRoutes;
