import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { ExamSubjectName } from './exam.service';
import { components } from './schema';

/** Types come from the API's OpenAPI spec (npm run api:types); never written by hand. */
export type ChildBook = components['schemas']['ChildBook'];
export type ChildBookInput = components['schemas']['ChildBookInput'];
export type CurrentChapterInput = components['schemas']['CurrentChapterInput'];

/** The school textbook a child follows in a subject (docs#118). */
@Injectable({ providedIn: 'root' })
export class BookService {
  private readonly http = inject(HttpClient);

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
