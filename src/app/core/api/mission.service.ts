import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, forkJoin, map, Observable, of, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LESSON_SUBJECTS } from '../subjects';
import { ExamSubjectName } from './exam.service';
import { components } from './schema';

/** Types come from the API's OpenAPI spec (npm run api:types); never written by hand. */
export type MissionOverview = components['schemas']['MissionOverview'];
export type MissionSummary = components['schemas']['MissionSummary'];
export type LessonOverview = components['schemas']['LessonOverview'];
export type Mission = components['schemas']['Mission'];
export type MissionStep = components['schemas']['MissionStep'];
export type MissionPicture = components['schemas']['MissionPicture'];

/** A subject's topic lessons, for a page that shows several subjects. */
export interface SubjectLessons extends LessonOverview { subject: ExamSubjectName }

/** The subjects whose lessons could be read, and whether another one could not. */
export interface AllLessons { lessons: SubjectLessons[]; failed: boolean }

/** A page that shows several subjects does not wait longer than this for the lessons of one. */
const LESSONS_WAIT_MS = 4000;

/** STUDENT: chapter missions (docs#106) and topic lessons (docs#181). Their quick check is a practice session of kind MISSION. */
@Injectable({ providedIn: 'root' })
export class MissionService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/me/missions`;

  /** The missions of the chapters in the child's coming exams, and which one is next. */
  getMine() {
    return this.http.get<MissionOverview>(this.base);
  }

  /** The topic lessons of a subject; they need no book. No topics when there are none for the child. */
  lessons(subject: ExamSubjectName) {
    return this.http.get<LessonOverview>(`${environment.apiBaseUrl}/me/lessons/${subject}`);
  }

  /** The subjects that have topic lessons for the child, with their lessons. One that cannot be read, or not in time, does not hide the others. */
  allLessons(): Observable<AllLessons> {
    return forkJoin(LESSON_SUBJECTS.map((subject) => this.lessons(subject).pipe(
      timeout(LESSONS_WAIT_MS),
      map((l) => ({ ...l, subject })),
      catchError((e: { status?: number }) => {
        // An API from before docs#181 does not know the address.
        return of(e.status === 404 ? { subject, topics: [] } : null);
      }),
    ))).pipe(map((all) => ({ lessons: all.filter((l) => l !== null).filter((l) => l.topics.length), failed: all.includes(null) })));
  }

  /** One mission with its steps. */
  get(code: string) {
    return this.http.get<Mission>(`${this.base}/${encodeURIComponent(code)}`);
  }

  /** Remembers how many steps are played, so a mission left part-way goes on there (docs#138). */
  saveProgress(code: string, playedSteps: number) {
    return this.http.put<void>(`${this.base}/${encodeURIComponent(code)}/progress`, { playedSteps });
  }
}
