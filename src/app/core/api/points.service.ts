import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { components } from './schema';

/** Types come from the API's OpenAPI spec (npm run api:types); never written by hand. */
export type Points = components['schemas']['Points'];

/**
 * The signed-in child's points, as `GET /me/points` sums them from the server's ledger.
 * One shared signal, so every points bar shows the same total; the client never adds points up itself.
 */
@Injectable({ providedIn: 'root' })
export class PointsService {
  private readonly http = inject(HttpClient);

  /** The last total the server sent; null until the first answer arrives. */
  readonly points = signal<Points | null>(null);

  /** Asks the server again. A failed read keeps the last total (the bar is a display, never a source). */
  refresh() {
    this.http.get<Points>(`${environment.apiBaseUrl}/me/points`).subscribe({
      next: (p) => this.points.set(p),
      error: () => {},
    });
  }
}
