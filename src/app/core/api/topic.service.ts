import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { ExamSubjectName } from './exam.service';
import { components } from './schema';

/** Types come from the API's OpenAPI spec (npm run api:types); never written by hand. */
export type TopicList = components['schemas']['TopicList'];
export type TopicSummary = components['schemas']['TopicSummary'];
export type Topic = components['schemas']['Topic'];

/** STUDENT: finding a topic and mastering it (docs#190). The API matches the words and says what to do next. */
@Injectable({ providedIn: 'root' })
export class TopicService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/me`;

  /** The topics that fit what the child typed, best first; with nothing typed, topics to start with. */
  find(subject: ExamSubjectName, typed: string) {
    return this.http.get<TopicList>(`${this.base}/subjects/${subject}/topics`, { params: typed ? { q: typed } : {} });
  }

  get(code: string) {
    return this.http.get<Topic>(`${this.base}/topics/${encodeURIComponent(code)}`);
  }
}
