import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { components } from './schema';

/** Types come from the API's OpenAPI spec (npm run api:types); never written by hand. */
export type MissionOverview = components['schemas']['MissionOverview'];
export type MissionSummary = components['schemas']['MissionSummary'];
export type Mission = components['schemas']['Mission'];
export type MissionStep = components['schemas']['MissionStep'];
export type MissionPicture = components['schemas']['MissionPicture'];

/** STUDENT: chapter missions (docs#106). Their quick check is a practice session of kind MISSION. */
@Injectable({ providedIn: 'root' })
export class MissionService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/me/missions`;

  /** The missions of the chapters in the child's coming exams, and which one is next. */
  getMine() {
    return this.http.get<MissionOverview>(this.base);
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
