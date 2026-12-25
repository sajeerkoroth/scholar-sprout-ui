import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, of, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ExamSubjectName } from './exam.service';
import { components } from './schema';

/** Types come from the API's OpenAPI spec (npm run api:types); never written by hand. */
export type ChildBook = components['schemas']['ChildBook'];
export type BookProgress = components['schemas']['BookProgress'];
export type ChildBookInput = components['schemas']['ChildBookInput'];
export type CurrentChapterInput = components['schemas']['CurrentChapterInput'];

/** Book mode starts with Maths. */
const MY_SUBJECT: ExamSubjectName = 'MATHS';

/** The school textbook a child follows in a subject (docs#118): as the parent sets it and as the child sees it. */
@Injectable({ providedIn: 'root' })
export class BookService {
  private readonly http = inject(HttpClient);
  private readonly me = `${environment.apiBaseUrl}/me/books`;

  /** STUDENT: their Maths book with the progress of every chapter (docs#120), or null when they follow none. */
  mine() {
    return this.http.get<ChildBook[]>(this.me).pipe(switchMap((books) => books.some((b) => b.subject === MY_SUBJECT)
      ? this.http.get<BookProgress>(`${this.me}/${MY_SUBJECT}`) : of(null)));
  }

  /** STUDENT: whether they follow a Maths book, without reading it. */
  hasMine() {
    return this.http.get<ChildBook[]>(this.me).pipe(map((books) => books.some((b) => b.subject === MY_SUBJECT)));
  }

  /** STUDENT: "We're on this chapter". */
  setMyChapter(chapterCode: string) {
    return this.http.put<ChildBook>(`${this.me}/${MY_SUBJECT}/current-chapter`,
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

  private child(childId: string) {
    return `${environment.apiBaseUrl}/children/${encodeURIComponent(childId)}/books`;
  }
}
