import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { components } from './schema';

/** Types come from the API's OpenAPI spec (npm run api:types); never written by hand. */
export type MyReward = components['schemas']['MyReward'];
export type RewardValue = components['schemas']['RewardValue'];
export type ChildRewards = components['schemas']['ChildRewards'];
export type RewardSettingInput = components['schemas']['RewardSettingInput'];
export type RewardWeek = components['schemas']['RewardWeek'];
export type RewardDecision = components['schemas']['RewardDecision'];

/** Weekly rewards (docs#158). The server works out every amount; the app only records them and never moves money. */
@Injectable({ providedIn: 'root' })
export class RewardService {
  private readonly http = inject(HttpClient);

  /** The child's Proof Round and last week's reward. */
  mine() {
    return this.http.get<MyReward>(`${environment.apiBaseUrl}/me/reward`);
  }

  ofChild(childId: string) {
    return this.http.get<ChildRewards>(this.url(childId));
  }

  /** 401 when the parent has to sign in again first. */
  set(childId: string, setting: RewardSettingInput) {
    return this.http.put<ChildRewards>(`${this.url(childId)}/setting`, setting);
  }

  /** 401 when the parent has to sign in again first. */
  decide(childId: string, weekStart: string, decision: RewardDecision) {
    return this.http.put<RewardWeek>(`${this.url(childId)}/weeks/${weekStart}`, decision);
  }

  private url(childId: string) {
    return `${environment.apiBaseUrl}/children/${encodeURIComponent(childId)}/rewards`;
  }
}
