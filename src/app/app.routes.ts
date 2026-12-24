import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./features/home/home').then((m) => m.Home) },
  { path: 'play/mix', loadComponent: () => import('./features/play/play').then((m) => m.Play) },
  { path: 'play/exam', data: { exam: true }, loadComponent: () => import('./features/play/play').then((m) => m.Play) },
  { path: 'play/skill/:code', loadComponent: () => import('./features/play/play').then((m) => m.Play) },
  { path: 'play/mission/:mission', loadComponent: () => import('./features/play/play').then((m) => m.Play) },
  { path: 'play/chapter/:chapter', loadComponent: () => import('./features/play/play').then((m) => m.Play) },
  { path: 'play/chapter/:chapter/advanced', data: { advanced: true }, loadComponent: () => import('./features/play/play').then((m) => m.Play) },
  { path: 'mission/:code', loadComponent: () => import('./features/mission/mission').then((m) => m.MissionPage) },
  { path: 'placement', loadComponent: () => import('./features/placement/placement').then((m) => m.Placement) },
  { path: 'play/placement/:subject', loadComponent: () => import('./features/play/play').then((m) => m.Play) },
  { path: 'chapter/:code', loadComponent: () => import('./features/exam/exam-chapter').then((m) => m.ExamChapter) },
  { path: 'my-book', loadComponent: () => import('./features/book/my-book').then((m) => m.MyBook) },
  { path: 'book/:childId', loadComponent: () => import('./features/book/school-book').then((m) => m.SchoolBook) },
  { path: 'exam/:childId', loadComponent: () => import('./features/exam/exam-season').then((m) => m.ExamSeasonPage) },
  { path: 'exam/:childId/setup', loadComponent: () => import('./features/exam/exam-setup').then((m) => m.ExamSetup) },
  { path: '**', redirectTo: '' },
];
