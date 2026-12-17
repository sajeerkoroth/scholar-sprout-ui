import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./features/home/home').then((m) => m.Home) },
  { path: 'play/mix', loadComponent: () => import('./features/play/play').then((m) => m.Play) },
  { path: 'play/skill/:code', loadComponent: () => import('./features/play/play').then((m) => m.Play) },
  { path: 'placement', loadComponent: () => import('./features/placement/placement').then((m) => m.Placement) },
  { path: 'play/placement/:subject', loadComponent: () => import('./features/play/play').then((m) => m.Play) },
  { path: '**', redirectTo: '' },
];
