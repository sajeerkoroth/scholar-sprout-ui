import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, forkJoin, map, Observable, of, switchMap, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SUBJECTS } from '../subjects';
import { ExamSubjectName } from './exam.service';
import { components } from './schema';

/** Types come from the API's OpenAPI spec (npm run api:types); never written by hand. */
export type ChildBook = components['schemas']['ChildBook'];
export type BookProgress = components['schemas']['BookProgress'];
export type ChildBookInput = components['schemas']['ChildBookInput'];
export type CurrentChapterInput = components['schemas']['CurrentChapterInput'];

/** A page that shows more than the books does not wait longer than this for the list of them, nor then for one book. */
const BOOK_WAIT_MS = 4000;

/** The child's books that could be read, and the status of one that could not. */
export interface MyBooks { books: BookProgress[]; failed?: number }

/** The school textbook a child follows in a subject (docs#118): as the parent sets it and as the child sees it. */
@Injectable({ providedIn: 'root' })
export class BookService {
  private readonly http = inject(HttpClient);
  private readonly me = `${environment.apiBaseUrl}/me/books`;

  /** STUDENT: their book in a subject with the progress of every chapter (docs#120), or null when they follow none. */
  mine(subject: ExamSubjectName) {
    return this.mySubjects().pipe(switchMap((subjects) => (subjects.includes(subject) ? this.progress(subject) : of(null))));
  }

  /** STUDENT: their books in every subject (docs#171). One that cannot be read, or not in time, does not hide the others. */
  allMine(): Observable<MyBooks> {
    return this.mySubjects().pipe(timeout(BOOK_WAIT_MS), switchMap((subjects) => (subjects.length
      ? forkJoin(subjects.map((s) => this.progress(s).pipe(timeout(BOOK_WAIT_MS), catchError((e: { status?: number }) => of(e.status ?? 0)))))
      : of([]))), map((read) => ({
      books: read.filter((b) => typeof b !== 'number'),
      failed: read.find((b) => typeof b === 'number'),
    })));
  }

  /** STUDENT: the subjects they follow a book in, without reading the books. */
  mySubjects() {
    return this.http.get<ChildBook[]>(this.me).pipe(map((books) => SUBJECTS.filter((s) => books.some((b) => b.subject === s))));
  }

  /** STUDENT: "We're on this chapter". */
  setMyChapter(subject: ExamSubjectName, chapterCode: string) {
    return this.http.put<ChildBook>(`${this.me}/${subject}/current-chapter`,
      { chapterCode } satisfies CurrentChapterInput);
  }

  /** PARENT: the books of one of their children, one per subject at most. */
  ofChild(childId: string) {
    return this.http.get<ChildBook[]>(this.child(childId));
  }

  /** PARENT: another book than before clears the current chapter. */
  set(childId: string, subject: ExamSubjectName, book: ChildBookInput) {
    return this.http.put<ChildBook>(`${this.child(childId)}/${subject}`, book);
  }

  /** PARENT: the child follows no book in this subject. */
  clear(childId: string, subject: ExamSubjectName) {
    return this.http.delete<void>(`${this.child(childId)}/${subject}`);
  }

  /** PARENT: the chapter the class is on; none clears it. */
  setChapter(childId: string, subject: ExamSubjectName, chapterCode?: string) {
    return this.http.put<ChildBook>(`${this.child(childId)}/${subject}/current-chapter`,
      { chapterCode } satisfies CurrentChapterInput);
  }

  private progress(subject: ExamSubjectName) {
    return this.http.get<BookProgress>(`${this.me}/${subject}`);
  }

  private child(childId: string) {
    return `${environment.apiBaseUrl}/children/${encodeURIComponent(childId)}/books`;
  }
}
