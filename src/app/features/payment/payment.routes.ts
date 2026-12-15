import { Routes } from '@angular/router';

export const paymentRoutes: Routes = [
  {
    path: ':uuid',
    loadComponent: () => import('./pages/payment/payment.component').then(m => m.PaymentComponent)
  },
  {
    path: ':uuid/complete',
    loadComponent: () => import('./pages/payment-complete/payment-complete.component').then(m => m.PaymentCompleteComponent)
  },
  {
    path: ':uuid/success',
    loadComponent: () => import('./pages/payment-success/payment-success.component').then(m => m.PaymentSuccessComponent)
  },
  {
    path: ':uuid/error',
    loadComponent: () => import('./pages/payment-error/payment-error.component').then(m => m.PaymentErrorComponent)
  }
];

export default paymentRoutes;
