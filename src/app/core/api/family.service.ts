import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { components } from './schema';

/** Types come from the API's OpenAPI spec (npm run api:types); never written by hand. */
export type SkillCatalog = components['schemas']['SkillCatalog'];
export type SkillSummary = components['schemas']['SkillSummary'];
export type ChildSummary = components['schemas']['ChildSummary'];

@Injectable({ providedIn: 'root' })
export class FamilyService {
  private readonly http = inject(HttpClient);

  /** STUDENT: the signed-in child's skills (their grade and below). */
  getMySkills() {
    return this.http.get<SkillCatalog>(`${environment.apiBaseUrl}/me/skills`);
  }

  /** PARENT: the signed-in parent's children. */
  listMyChildren() {
    return this.http.get<ChildSummary[]>(`${environment.apiBaseUrl}/children`);
  }

  /** PARENT: one of their children's skills. */
  getChildSkills(childId: string) {
    return this.http.get<SkillCatalog>(`${environment.apiBaseUrl}/children/${encodeURIComponent(childId)}/skills`);
  }
}
