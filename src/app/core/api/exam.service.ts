import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { components } from './schema';

/** Types come from the API's OpenAPI spec (npm run api:types); never written by hand. */
export type Chapter = components['schemas']['Chapter'];
export type ChapterProgress = components['schemas']['ChapterProgress'];
export type ExamSubject = components['schemas']['ExamSubject'];
export type ExamSubjectName = components['schemas']['ExamSubjectName'];
export type ExamSeasonInput = components['schemas']['ExamSeasonInput'];
export type ExamSeason = components['schemas']['ExamSeason'];
export type ExamOverview = components['schemas']['ExamOverview'];
export type ExamMode = components['schemas']['ExamMode'];
export type CarryOver = components['schemas']['CarryOver'];

/** Exam seasons: as a parent manages them (docs#65) and as the child sees them (docs#66). */
@Injectable({ providedIn: 'root' })
export class ExamService {
  private readonly http = inject(HttpClient);

  /** The current textbook chapters of exactly this grade, in book and chapter order. */
  listChapters(grade: number, subject: ExamSubjectName) {
    return this.http.get<Chapter[]>(`${environment.apiBaseUrl}/chapters`, { params: { grade, subject } });
  }

  /** STUDENT: exam mode and own seasons with chapter progress; the API leaves the risk wording out. */
  getMine() {
    return this.http.get<ExamOverview>(`${environment.apiBaseUrl}/me/exam-seasons`);
  }

  /** PARENT: every season of one of their children, newest first, with chapter progress. */
  getSeasons(childId: string) {
    return this.http.get<ExamOverview>(`${this.child(childId)}/exam-seasons`);
  }

  /** PARENT: also turns exam mode on. */
  create(childId: string, season: ExamSeasonInput) {
    return this.http.post<ExamSeason>(`${this.child(childId)}/exam-seasons`, season);
  }

  update(childId: string, seasonId: string, season: ExamSeasonInput) {
    return this.http.put<ExamSeason>(
      `${this.child(childId)}/exam-seasons/${encodeURIComponent(seasonId)}`, season);
  }

  archive(childId: string, seasonId: string) {
    return this.http.post<ExamSeason>(
      `${this.child(childId)}/exam-seasons/${encodeURIComponent(seasonId)}/archive`, null);
  }

  setExamMode(childId: string, enabled: boolean) {
    return this.http.put<ExamMode>(`${this.child(childId)}/exam-mode`, { enabled } satisfies ExamMode);
  }

  /** PARENT: skills of past exams the child has still to master. */
  getCarryOver(childId: string) {
    return this.http.get<CarryOver>(`${this.child(childId)}/carry-over`);
  }

  private child(childId: string) {
    return `${environment.apiBaseUrl}/children/${encodeURIComponent(childId)}`;
  }
}
