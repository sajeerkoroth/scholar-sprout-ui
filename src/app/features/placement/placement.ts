import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  HostListener,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';
import { PlacementService, PlacementStatus, PlacementSubject } from '../../core/api/placement.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { SpeechService } from '../../core/speech/speech.service';

const SUBJECT_LABEL: Record<PlacementSubject, string> = { MATHS: 'Maths', ENGLISH: 'English' };

/**
 * First-run placement (docs#38): shown while `GET /me/placement` has a subject that is not DONE. One subject at a
 * time, in the order the API lists them; its items are played in the player (/play/placement/:subject). The
 * wording never names a grade or a level, and Junior hears it read aloud. When every subject is done, Home.
 */
@Component({
  selector: 'app-placement',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <main class="card">
      @if (error(); as error) {
        <div role="alert">
          <p>{{ error }}</p>
          <button type="button" (click)="load()">Try again</button>
        </div>
      } @else if (current(); as cur) {
        @if (steps() > 1) {
          <p class="step">{{ stepNumber() }} of {{ steps() }}</p>
        }
        <h1>{{ title() }}</h1>
        <p class="intro">{{ intro() }}</p>
        <div class="row">
          <a class="start" [routerLink]="['/play/placement', cur.subject]">
            {{ cur.status === 'IN_PROGRESS' ? 'Keep going' : 'Start' }}
          </a>
          <button type="button" class="secondary" [disabled]="!speech.available()" (click)="readAloud()"
                  aria-label="Read this aloud">🔊</button>
        </div>
      } @else {
        <p class="muted" role="status">Getting ready…</p>
      }
    </main>
  `,
  styles: `
    :host { display: block; min-height: 100dvh; padding: 1rem;
      padding-bottom: calc(1rem + env(safe-area-inset-bottom)); box-sizing: border-box; }
    .card { text-align: center; }
    h1 { margin: 0 0 0.75rem; color: var(--ss-blue); font-size: 1.6rem; }
    .step { margin: 0 0 0.5rem; color: var(--ss-slate); font-weight: 600; }
    .intro { margin: 0 0 1.25rem; font-size: 1.15rem; line-height: 1.5; }
    .row { display: flex; gap: 0.75rem; align-items: stretch; }
    .start { flex: 1; }
    button { min-height: var(--ss-tap); min-width: var(--ss-tap); }
    .muted { color: var(--ss-slate); }
    @media (min-width: 768px) { :host { padding: 2rem; } }
  `,
})
export class Placement implements OnInit, OnDestroy {
  private readonly api = inject(PlacementService);
  private readonly router = inject(Router);
  private readonly band = inject(GradeBandService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly speech = inject(SpeechService);

  protected readonly subjects = signal<PlacementStatus[] | null>(null);
  protected readonly error = signal<string | null>(null);

  /** The first subject that is not done, in the API's order. */
  protected readonly current = computed(() => this.subjects()?.find((s) => s.status !== 'DONE') ?? null);
  protected readonly steps = computed(() => this.subjects()?.length ?? 0);
  protected readonly stepNumber = computed(() => {
    const cur = this.current();
    return cur ? this.subjects()!.indexOf(cur) + 1 : 0;
  });
  protected readonly title = computed(() =>
    this.band.isJunior() ? "Let's warm up!" : "Let's find your starting point",
  );
  protected readonly intro = computed(() => {
    const cur = this.current();
    if (!cur) return '';
    const subject = SUBJECT_LABEL[cur.subject];
    return this.band.isJunior()
      ? `Some ${subject} questions. Just try your best!`
      : `A few ${subject} questions help us pick the right practice for you. No points here, just do your best.`;
  });

  /** iOS Safari plays speech only after a first call inside a tap. */
  @HostListener('pointerdown')
  protected unlockSpeech() {
    this.speech.prime();
  }

  ngOnInit() {
    this.load();
  }

  ngOnDestroy() {
    this.speech.stop();
  }

  protected load() {
    this.error.set(null);
    this.subjects.set(null);
    this.band
      .load()
      .pipe(
        switchMap(() => this.api.getMine()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (o) => {
          this.subjects.set(o.subjects);
          if (!this.current()) {
            this.router.navigateByUrl('/');
            return;
          }
          if (this.band.readEveryQuestion()) this.readAloud();
        },
        // 404: no child profile, or no placement at this grade; 401/403: not a student. Home handles each.
        error: (e) =>
          [401, 403, 404].includes(e.status)
            ? this.router.navigateByUrl('/')
            : this.error.set(
                e.status === 0 ? 'No connection. Check the internet, then try again.' : 'Something went wrong. Please try again.',
              ),
      });
  }

  protected readAloud() {
    if (this.current()) this.speech.speak(`${this.title()} ${this.intro()}`);
  }
}
