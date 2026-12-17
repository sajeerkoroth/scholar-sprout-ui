import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { PracticeSession } from './practice.service';
import { components } from './schema';

/** Types come from the API's OpenAPI spec (npm run api:types); never written by hand. */
export type PlacementSubject = components['schemas']['PlacementSubject'];
export type PlacementStatus = components['schemas']['PlacementStatus'];
export type PlacementOverview = components['schemas']['PlacementOverview'];

/**
 * STUDENT placement test (docs#36). The server picks every item, decides pass or fail and where the child lands;
 * the items are played with the normal session endpoints (kind PLACEMENT) and earn no points.
 */
@Injectable({ providedIn: 'root' })
export class PlacementService {
  private readonly http = inject(HttpClient);

  /** One entry per subject with placement at the child's grade; placement is shown while any is not DONE. */
  getMine() {
    return this.http.get<PlacementOverview>(`${environment.apiBaseUrl}/me/placement`);
  }

  /** Starts the subject's placement, or resumes the unfinished one; 409 once it is done. */
  start(subject: PlacementSubject) {
    return this.http.post<PracticeSession>(`${environment.apiBaseUrl}/placement`, { subject });
  }
}
