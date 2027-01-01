import { DOCUMENT } from '@angular/common';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, map, Observable, of, shareReplay, tap } from 'rxjs';
import { FamilyService } from '../api/family.service';

/** Grade bands of the design doc (Screens, "Junior versus Explorer"): the same screens, adapted by grade. */
export type Band = 'junior' | 'explorer';

/** Grades 0–3 are Junior (KG with them, as the API's session lengths count it), 4 and up Explorer. */
export function bandForGrade(grade: number): Band {
  return grade <= 3 ? 'junior' : 'explorer';
}

/**
 * The signed-in child's grade band, from `GET /me/skills` (its `grade`). Sets `data-band` on <html>, which
 * styles.scss turns into the font scale, the tap-target size (`--ss-tap`) and the background.
 * Until the grade is known, or if it cannot be read, the child gets Junior: bigger targets and hearing
 * a tapped answer never hurt an older child, while typing and small targets would block a younger one.
 */
@Injectable({ providedIn: 'root' })
export class GradeBandService {
  private readonly family = inject(FamilyService);
  private readonly root = inject(DOCUMENT).documentElement;

  readonly band = signal<Band>('junior');
  readonly isJunior = computed(() => this.band() === 'junior');
  /** Junior hears an answer when tapping it. Nothing else is read aloud without 🔊, in either band. */
  readonly hearsChoices = this.isJunior;
  /** Explorer may type answers; Junior answers by tap, keypad or word bank only. */
  readonly allowTyping = computed(() => !this.isJunior());
  /** Junior hides timers; Explorer may show them (none exist yet: fact drills and the Proof Round come later). */
  readonly showTimers = computed(() => !this.isJunior());

  private loaded$?: Observable<Band>;

  /** Reads the child's grade once per app load; later calls reuse the answer. Never errors. */
  load(): Observable<Band> {
    this.loaded$ ??= this.family.getMySkills().pipe(
      map((c) => bandForGrade(c.grade)),
      catchError(() => {
        this.loaded$ = undefined; // try again next time
        return of(this.band()); // Junior, unless the grade is already known from another read
      }),
      tap((b) => this.set(b)),
      shareReplay(1),
    );
    return this.loaded$;
  }

  set(band: Band) {
    this.band.set(band);
    this.root.dataset['band'] = band;
  }
}
