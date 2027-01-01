import { Routes } from '@angular/router';

/** `menu` names the menu item a page belongs to; a page without it has no menu (docs#142). `subject`: the item of the subject on screen, from the address or `data.subject`. */
export const routes: Routes = [
  { path: '', data: { menu: 'home' }, loadComponent: () => import('./features/home/home').then((m) => m.Home) },
  { path: 'play/mix', loadComponent: () => import('./features/play/play').then((m) => m.Play) },
  { path: 'play/exam', data: { exam: true }, loadComponent: () => import('./features/play/play').then((m) => m.Play) },
  { path: 'play/proof', data: { proof: true }, loadComponent: () => import('./features/play/play').then((m) => m.Play) },
  { path: 'play/skill/:code', loadComponent: () => import('./features/play/play').then((m) => m.Play) },
  { path: 'play/mission/:mission', loadComponent: () => import('./features/play/play').then((m) => m.Play) },
  { path: 'play/chapter/:chapter', loadComponent: () => import('./features/play/play').then((m) => m.Play) },
  { path: 'play/chapter/:chapter/advanced', data: { advanced: true }, loadComponent: () => import('./features/play/play').then((m) => m.Play) },
  { path: 'mission/:code', loadComponent: () => import('./features/mission/mission').then((m) => m.MissionPage) },
  { path: 'placement', loadComponent: () => import('./features/placement/placement').then((m) => m.Placement) },
  { path: 'play/placement/:subject', loadComponent: () => import('./features/play/play').then((m) => m.Play) },
  { path: 'chapter/:code', data: { menu: 'subject' }, loadComponent: () => import('./features/exam/exam-chapter').then((m) => m.ExamChapter) },
  { path: 'find/:subject', data: { menu: 'subject' }, loadComponent: () => import('./features/topic/find').then((m) => m.Find) },
  { path: 'topic/:code', data: { menu: 'subject' }, loadComponent: () => import('./features/topic/topic-page').then((m) => m.TopicPage) },
  { path: 'topics', data: { menu: 'topics' }, loadComponent: () => import('./features/topics/topics').then((m) => m.Topics) },
  { path: 'my-book', redirectTo: 'my-book/maths' }, // the address before docs#171
  { path: 'my-book/:subject', data: { menu: 'subject' }, loadComponent: () => import('./features/book/my-book').then((m) => m.MyBook) },
  { path: 'lessons/:subject', data: { menu: 'subject' }, loadComponent: () => import('./features/lessons/lessons').then((m) => m.Lessons) },
  { path: 'english', data: { menu: 'subject', subject: 'ENGLISH' }, loadComponent: () => import('./features/english/english').then((m) => m.English) },
  { path: 'stories', data: { menu: 'subject', subject: 'ENGLISH' }, loadComponent: () => import('./features/stories/stories').then((m) => m.Stories) },
  { path: 'story/:code/:part', loadComponent: () => import('./features/stories/story').then((m) => m.StoryReader) },
  { path: 'play/passage/:passage/:part', loadComponent: () => import('./features/play/play').then((m) => m.Play) },
  { path: 'credits', data: { menu: 'home' }, loadComponent: () => import('./features/credits/credits').then((m) => m.Credits) },
  { path: 'book/:childId', data: { menu: 'book' }, loadComponent: () => import('./features/book/school-book').then((m) => m.SchoolBook) },
  { path: 'rewards/:childId', data: { menu: 'rewards' }, loadComponent: () => import('./features/reward/child-rewards').then((m) => m.ChildRewardsPage) },
  { path: 'exam/:childId', data: { menu: 'exam' }, loadComponent: () => import('./features/exam/exam-season').then((m) => m.ExamSeasonPage) },
  { path: 'exam/:childId/setup', data: { menu: 'exam' }, loadComponent: () => import('./features/exam/exam-setup').then((m) => m.ExamSetup) },
  { path: '**', redirectTo: '' },
];
