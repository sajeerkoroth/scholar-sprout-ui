import {
  ChangeDetectionStrategy, Component, computed, DestroyRef, effect, HostListener, inject, input, OnDestroy, signal, untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { switchMap } from 'rxjs';
import { Mission, MissionService } from '../../core/api/mission.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { SpeechService } from '../../core/speech/speech.service';
import { MissionPics } from './mission-pics';
import { spoken, thingScale } from './mission-text';
import { StepBalance } from './step-balance';
import { StepChoose } from './step-choose';
import { StepCut } from './step-cut';
import { StepJump } from './step-jump';
import { StepMeasure } from './step-measure';
import { StepOrder } from './step-order';
import { StepPour } from './step-pour';
import { StepShade } from './step-shade';

/**
 * Plays a chapter mission (docs#107), /mission/:code. The robot says one short thing for each step, read aloud to
 * Junior. The steps teach: they are played here, never graded or sent, and earn nothing. After the last one comes the
 * quick check, /play/mission/:mission, which the server grades. The points at the top
 * open any step played before, and the next one. A mission left part-way goes on at the next step, and one done before
 * starts at the first step with every point open (docs#138).
 */
@Component({
  selector: 'app-mission',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MissionPics, StepBalance, StepChoose, StepCut, StepJump, StepMeasure, StepOrder, StepPour, StepShade],
  templateUrl: './mission.html',
  styleUrl: '../play/play.scss',
  styles: `
    h1 { margin: 0 0 0.75rem; font-size: 1.2rem; color: var(--ss-blue); }
    .robot { display: flex; align-items: flex-start; gap: 0.5rem; margin-block-end: 0.75rem; }
    .side { display: grid; justify-items: center; }
    .face { font-size: 2.75rem; line-height: 1; }
    .bubble { flex: 1; margin: 0; padding: 0.75rem 1rem; border-radius: 0.25rem 1.25rem 1.25rem; background: var(--ss-blue-soft);
      font-size: 1.25rem; font-weight: 600; line-height: 1.35; }
    .bubble.yes { background: var(--ss-green-soft); }
    .note { margin: 0 0 0.75rem; }
    /* Small points, big targets. */
    .steps { flex: 1; display: flex; min-inline-size: 0; margin-inline-start: -0.75rem; }
    .steps button { display: grid; place-items: center; flex: 0 1 2.75rem; min-inline-size: 0; block-size: 2.75rem;
      padding: 0; border: 0; background: none; cursor: pointer; }
    .steps button:disabled { cursor: default; }
    .steps button::before { content: ''; inline-size: 1.1rem; block-size: 1.1rem; border-radius: 50%; background: var(--ss-line); }
    .steps button.done::before { background: var(--ss-green); }
    .steps button.now::before { background: var(--ss-sun); outline: 2px solid var(--ss-ink); outline-offset: 1px; }
    .robot .tap { padding: 0; font-size: 1.3rem; }
  `,
})
export class MissionPage implements OnDestroy {
  private readonly api = inject(MissionService);
  private readonly band = inject(GradeBandService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly speech = inject(SpeechService);

  /** Route param of /mission/:code. */
  readonly code = input.required<string>();

  protected readonly mission = signal<Mission | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly index = signal(0);
  /** What the robot says now: the step's words, a reply, or its "done" words. */
  protected readonly says = signal('');
  /** The step on screen is played. */
  protected readonly solved = signal(false);
  /** How many steps have been played, so the child can go back to them and forward again without replaying. */
  protected readonly played = signal(0);
  protected readonly nextOpen = computed(() => this.solved() || this.index() < this.played());

  /** The step with its index, so every step gets a fresh activity even after one of the same kind. */
  protected readonly view = computed(() => {
    const steps = this.mission()?.steps ?? [];
    const step = steps[this.index()];
    return step ? { index: this.index(), step, scale: thingScale(step, steps) } : null;
  });
  protected readonly isLast = computed(() => this.index() === (this.mission()?.steps.length ?? 0) - 1);
  protected readonly talks = computed(() => ['story', 'recap'].includes(this.view()?.step.kind ?? ''));

  constructor() {
    effect(() => {
      this.code(); // the router keeps this component when only the code changes
      untracked(() => this.load());
    });
  }

  /** iOS Safari plays speech only after a first call inside a tap. */
  @HostListener('pointerdown')
  protected unlockSpeech() {
    this.speech.prime();
  }

  ngOnDestroy() {
    this.speech.stop();
  }

  protected load() {
    this.error.set(null);
    this.mission.set(null);
    // The band is known before the first step, so a Junior child hears it too.
    this.band.load().pipe(switchMap(() => this.api.get(this.code())), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (m) => {
        this.mission.set(m);
        this.played.set(m.playedSteps);
        this.open(m.done ? 0 : Math.min(m.playedSteps, m.steps.length - 1));
      },
      error: (e) => this.error.set(
        e.status === 0 ? 'No connection. Check the internet, then try again.'
          : e.status === 404 ? 'This mission is not ready yet. Ask a grown-up.'
            : e.status === 401 || e.status === 403 ? 'Please sign in as a student first.'
              : 'Something went wrong. Please try again.'),
    });
  }

  protected say(text: string) {
    this.says.set(text);
    if (this.band.readEveryQuestion()) this.readAloud();
  }

  protected readAloud() {
    this.speech.speak(spoken(this.says()));
  }

  /** `choose` has said its reply already; the others end with their "done" words. */
  protected finishStep(done?: string) {
    this.markPlayed();
    if (done) this.say(done);
  }

  protected next() {
    if (!this.nextOpen()) return;
    if (this.isLast()) {
      // Back from the quick check goes to where the mission was opened, not into its last step.
      this.router.navigate(['/play/mission', this.code()], { replaceUrl: true });
    } else {
      this.open(this.index() + 1);
    }
  }

  /** A tap on a point: any step played before, or the first one not played yet. */
  protected goTo(index: number) {
    if (index !== this.index() && index <= this.played()) this.open(index);
  }

  protected stop() {
    const m = this.mission();
    this.router.navigate(m ? ['/chapter', m.chapterCode] : ['/']);
  }

  private markPlayed() {
    this.solved.set(true);
    const played = this.index() + 1;
    if (played <= this.played()) return;
    this.played.set(played);
    // Not cancelled when the child leaves at once. If it fails, only the place in the mission is lost.
    this.api.saveProgress(this.code(), played).subscribe({ error: () => {} });
  }

  private open(index: number) {
    this.index.set(index);
    this.solved.set(false);
    if (this.talks()) this.markPlayed();
    this.say(this.view()?.step.say ?? '');
    window.scrollTo?.({ top: 0 });
  }
}
