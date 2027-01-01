import {
  booleanAttribute, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, HostListener, inject, input, OnDestroy, signal, untracked, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { switchMap } from 'rxjs';
import { Mission, MissionService } from '../../core/api/mission.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { SpeechService } from '../../core/speech/speech.service';
import { subjectOfSkill, subjectPath } from '../../core/subjects';
import { MissionPics } from './mission-pics';
import { alsoOnScreen, captionsOf, cardMix, Guess, Said, spoken, thingScale } from './mission-text';
import { StepBalance } from './step-balance';
import { StepBuild } from './step-build';
import { StepChange } from './step-change';
import { StepChoose } from './step-choose';
import { StepCut } from './step-cut';
import { StepEggBox } from './step-egg-box';
import { StepGuess } from './step-guess';
import { StepHalves } from './step-halves';
import { StepHop } from './step-hop';
import { StepJump } from './step-jump';
import { StepLand } from './step-land';
import { StepMeasure } from './step-measure';
import { StepMeet } from './step-meet';
import { StepOrder } from './step-order';
import { StepPour } from './step-pour';
import { StepRace } from './step-race';
import { StepRows } from './step-rows';
import { StepShade } from './step-shade';
import { StepSides } from './step-sides';
import { StepSort } from './step-sort';
import { StepSpot } from './step-spot';
import { StepTry } from './step-try';
import { StepWatch } from './step-watch';
import { StepWhy } from './step-why';

/**
 * Plays a chapter mission (docs#107) or a topic lesson (docs#181), /mission/:code. The robot says one short thing for each step, read aloud
 * while the child has the voice on (docs#204). The steps teach: they are played here, never graded or sent, and earn nothing. After the last one comes the
 * quick check, /play/mission/:mission, which the server grades. The points at the top
 * open any step played before, and the next one. A mission left part-way goes on at the next step, and one done before
 * starts at the first step with every point open (docs#138).
 */
@Component({
  selector: 'app-mission',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MissionPics, StepBalance, StepBuild, StepChange, StepChoose, StepCut, StepEggBox, StepGuess, StepHalves, StepHop, StepJump, StepLand, StepMeasure, StepMeet, StepOrder, StepPour, StepRace,
    StepRows, StepShade, StepSides, StepSort, StepSpot, StepTry, StepWatch, StepWhy],
  templateUrl: './mission.html',
  styleUrls: ['../play/play.scss', './mission.scss'],
})
export class MissionPage implements OnDestroy {
  private readonly api = inject(MissionService);
  private readonly band = inject(GradeBandService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly speech = inject(SpeechService);

  /** Route param of /mission/:code. */
  readonly code = input.required<string>();
  /** Query param ?again=true, from a check not passed (docs#156): starts at the first step, though the mission is not done. */
  readonly again = input(false, { transform: booleanAttribute });

  protected readonly mission = signal<Mission | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly index = signal(0);
  /** What the robot says now: the step's words, a reply, or its "done" words. */
  protected readonly says = signal('');
  /** Heard after it, because it is written elsewhere on the screen. */
  private readonly also = signal('');
  /** The word cards of the step, heard again when the voice is switched on after a reply (docs#210). */
  private cards = '';
  /** Off when a mission opens. On, it reads the words on screen and every step and reply after them, so that a child
   *  who cannot read yet can follow an activity with both hands on it (docs#204). */
  protected readonly voice = signal(false);
  /** The guess the child made in this lesson, shown again beside the results (docs#183). */
  protected readonly guessed = signal<Guess | null>(null);
  protected readonly showsGuess = computed(() => ['watch', 'try', 'why'].includes(this.view()?.step.kind ?? ''));
  /** The step on screen is played. */
  protected readonly solved = signal(false);
  /** How many steps have been played, so the child can go back to them and forward again without replaying. */
  protected readonly played = signal(0);
  protected readonly nextOpen = computed(() => this.solved() || this.index() < this.played());

  /** The step with its index, so every step gets a fresh activity even after one of the same kind. */
  protected readonly view = computed(() => {
    const steps = this.mission()?.steps ?? [];
    const step = steps[this.index()];
    return step ? { index: this.index(), step, scale: thingScale(step, steps), mix: cardMix(step) } : null;
  });
  protected readonly isLast = computed(() => this.index() === (this.mission()?.steps.length ?? 0) - 1);
  protected readonly talks = computed(() => ['story', 'recap'].includes(this.view()?.step.kind ?? ''));

  /** What the lesson pays now, as the server says (docs#156). */
  protected readonly worth = computed(() => {
    const m = this.mission();
    if (!m) return '';
    if (m.done) return 'Done. Play again for practice.';
    return m.points ? `Pass the quick check to earn ${m.points} points.` : 'For practice: you know this already.';
  });

  private readonly words = viewChild<ElementRef<HTMLElement>>('words');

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
    this.voice.set(false);
    this.speech.stop();
    this.guessed.set(null);
    // The band is known before the first step, so it opens at the right size.
    this.band.load().pipe(switchMap(() => this.api.get(this.code())), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (m) => {
        this.mission.set(m);
        this.played.set(m.playedSteps);
        this.open(m.done || this.again() ? 0 : Math.min(m.playedSteps, m.steps.length - 1));
      },
      error: (e) => this.error.set(
        e.status === 0 ? 'No connection. Check the internet, then try again.'
          : e.status === 404 ? 'This mission is not ready yet. Ask a grown-up.'
            : e.status === 401 || e.status === 403 ? 'Please sign in as a student first.'
              : 'Something went wrong. Please try again.'),
    });
  }

  /** What an activity answers. On a phone the words may be above the screen by then, so they come back into view. */
  protected reply(said: string | Said) {
    if (typeof said === 'string') this.say(said);
    else this.say(said.say, captionsOf(said.pics));
    const words = this.words()?.nativeElement;
    if (words && words.getBoundingClientRect().top < 0) words.scrollIntoView?.({ block: 'start' });
  }

  protected say(text: string, also = '') {
    this.says.set(text);
    this.also.set(also);
    if (this.voice()) this.readAloud();
  }

  protected toggleVoice() {
    this.voice.update((on) => !on);
    if (this.voice()) this.readAloud(this.solved() ? '' : this.cards);
    else this.speech.stop();
  }

  private readAloud(cards = '') {
    this.speech.speak(spoken(`${this.says()} ${this.also() || cards}`.trim()));
  }

  /** The picture steps, `order` and `choose` have said their reply already; the others end with their "done" words. */
  protected finishStep(done?: string) {
    this.markPlayed();
    if (done) this.reply(done);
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
    const subject = m?.skillCode ? subjectOfSkill(m.skillCode) : undefined;
    this.router.navigate(m?.chapterCode ? ['/chapter', m.chapterCode] : subject ? ['/lessons', subjectPath(subject)] : ['/']);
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
    const view = this.view();
    const also = alsoOnScreen(view?.step, view?.mix);
    this.cards = ['order', 'build', 'spot', 'change'].includes(view?.step.kind ?? '') ? also : '';
    this.say(view?.step.say ?? '', also);
    window.scrollTo?.({ top: 0 });
  }
}
