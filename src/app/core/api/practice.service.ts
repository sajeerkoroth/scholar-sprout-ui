import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { components } from './schema';

/** Types come from the API's OpenAPI spec (npm run api:types); never written by hand. */
export type SessionStart = components['schemas']['SessionStart'];
export type PracticeSession = components['schemas']['PracticeSession'];
export type ServedItem = components['schemas']['ServedItem'];
export type AttemptResult = components['schemas']['AttemptResult'];
export type AnsweredItem = components['schemas']['AnsweredItem'];
export type Hint = components['schemas']['Hint'];
export type SessionSummary = components['schemas']['SessionSummary'];

/** STUDENT practice sessions. The server grades every answer and computes every point. */
@Injectable({ providedIn: 'root' })
export class PracticeService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/sessions`;

  start(body: SessionStart) {
    return this.http.post<PracticeSession>(this.base, body);
  }

  /** The item to answer now, or null (204) when the session has nothing left. */
  next(sessionId: string) {
    return this.http
      .get<ServedItem>(`${this.base}/${encodeURIComponent(sessionId)}/next`, { observe: 'response' })
      .pipe(map((r) => (r.status === 204 ? null : r.body)));
  }

  attempt(sessionId: string, slot: number, response: string, attemptId: string = crypto.randomUUID()) {
    return this.http.post<AttemptResult>(`${this.base}/${encodeURIComponent(sessionId)}/attempts`, {
      attemptId,
      slot,
      response,
    });
  }

  /** The questions answered in this session so far, to look back at (docs#138). */
  answers(sessionId: string) {
    return this.http.get<AnsweredItem[]>(`${this.base}/${encodeURIComponent(sessionId)}/attempts`);
  }

  hint(sessionId: string) {
    return this.http.post<Hint>(`${this.base}/${encodeURIComponent(sessionId)}/hint`, null);
  }

  finish(sessionId: string) {
    return this.http.post<SessionSummary>(`${this.base}/${encodeURIComponent(sessionId)}/finish`, null);
  }
}
