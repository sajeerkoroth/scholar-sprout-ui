import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { components } from './schema';

/** Types come from the API's OpenAPI spec (npm run api:types); never written by hand. */
export type MasteryOverview = components['schemas']['MasteryOverview'];
export type MasteryState = components['schemas']['MasteryState'];
export type PowerUpOverview = components['schemas']['PowerUpOverview'];
export type PowerUp = components['schemas']['PowerUp'];

/**
 * STUDENT mastery (docs#33, #34) and Power-ups (docs#37). The server computes every rating, state and Power-up;
 * the UI only shows them.
 */
@Injectable({ providedIn: 'root' })
export class MasteryService {
  private readonly http = inject(HttpClient);

  getMyMastery() {
    return this.http.get<MasteryOverview>(`${environment.apiBaseUrl}/me/mastery`);
  }

  /** The open Power-up (at most one) and those completed in the last 3 days, newest first. */
  getMyPowerUps() {
    return this.http.get<PowerUpOverview>(`${environment.apiBaseUrl}/me/powerups`);
  }
}
