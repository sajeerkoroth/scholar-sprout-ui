import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, Observable, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { components } from './schema';

/** Types come from the API's OpenAPI spec (npm run api:types); never written by hand. */
export type PassageOverview = components['schemas']['PassageOverview'];
export type PassageSummary = components['schemas']['PassageSummary'];
export type Passage = components['schemas']['Passage'];
export type PassagePage = components['schemas']['PassagePage'];
export type PassageWord = components['schemas']['PassageWord'];
export type PassageCredit = components['schemas']['PassageCredit'];
export type PassageEvidence = components['schemas']['PassageEvidence'];
export type PassageOpened = components['schemas']['PassageOpened'];

/** STUDENT: reading stories (docs#179). Their questions are a practice session of kind PASSAGE. */
@Injectable({ providedIn: 'root' })
export class PassageService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/me/passages`;

  /** The child's stories and the next one; none from an API that does not know the address yet. */
  getMine(): Observable<PassageOverview> {
    return this.http.get<PassageOverview>(this.base).pipe(catchError((e: { status?: number }) => {
      if (e.status === 404) return of({ passages: [] });
      throw e;
    }));
  }

  /** One story with every page. It never has the questions. */
  get(code: string) {
    return this.http.get<Passage>(`${this.base}/${encodeURIComponent(code)}`);
  }

  /** The child starts to read a part; says how long until its questions open. */
  open(code: string, part: number) {
    return this.http.post<PassageOpened>(`${this.base}/${encodeURIComponent(code)}/parts/${part}/open`, null);
  }
}
