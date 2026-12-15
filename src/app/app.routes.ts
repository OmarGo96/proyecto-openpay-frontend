import { Routes } from '@angular/router';
import { NotFoundComponent } from './shared/pages/not-found/not-found.component';

export const routes: Routes = [
    // Redirigir raíz a not-found
    {
        path: '',
        redirectTo: 'not-found',
        pathMatch: 'full'
    },
    // Rutas de pago con token - /pay/:uuid
    {
        path: 'pay',
        loadChildren: () => import('./features/payment/payment.routes')
    },
    // Rutas de agregar tarjeta (OneClick) - /add-card/:uuid
    {
        path: 'add-card',
        loadChildren: () => import('./features/card/card.routes')
    },
    // Página 404 - Indica que se requiere enlace válido
    {
        path: 'not-found',
        component: NotFoundComponent
    },
    // Redirigir cualquier otra ruta a not-found
    {
        path: '**',
        redirectTo: 'not-found'
    }
];
