import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { components } from './schema';

/** Types come from the API's OpenAPI spec (npm run api:types); never written by hand. */
export type ItemSummary = components['schemas']['ItemSummary'];
export type ItemPreview = components['schemas']['ItemPreview'];

@Injectable({ providedIn: 'root' })
export class ContentService {
  private readonly http = inject(HttpClient);

  /** ADMIN: static items of the active content pack. */
  listItems() {
    return this.http.get<ItemSummary[]>(`${environment.apiBaseUrl}/admin/items`);
  }

  /** ADMIN: one item, with its image URL and alt text, and its answers. */
  getItemPreview(itemId: string) {
    return this.http.get<ItemPreview>(`${environment.apiBaseUrl}/admin/items/${encodeURIComponent(itemId)}`);
  }
}
