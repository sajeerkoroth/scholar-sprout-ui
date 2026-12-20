import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  HostListener,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Observable, switchMap } from 'rxjs';
import { PlacementService, PlacementSubject } from '../../core/api/placement.service';
import {
  AttemptResult,
  PracticeService,
  PracticeSession,
  ServedItem,
  SessionStart,
  SessionSummary,
} from '../../core/api/practice.service';
import { PointsService } from '../../core/api/points.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { SpeechService } from '../../core/speech/speech.service';
import { AnswerDictation } from './answer-dictation';
import { AnswerMcq } from './answer-mcq';
import { AnswerNumber } from './answer-number';
import { PointsBar } from '../points-bar/points-bar';
import { Feedback } from './feedback';
import { Summary } from './summary';
import { MediaUrlPipe } from '../../core/api/media-url';
import { DiagramSrcPipe } from '../../core/api/diagram-src';

type Phase = 'loading' | 'question' | 'checking' | 'feedback' | 'summary' | 'error';

/**
 * S7 question player. Shows what the server serves, sends the raw answer, and shows the server's verdict
 * and points (S8), then the session summary (S9). The client never decides correctness or points.
 * Routes: /play/mix (Daily Mix), /play/skill/:code (one skill) and /play/placement/:subject (the placement test,
 * docs#38: no summary, and Stop leaves without finishing so the test can be resumed).
 * Refresher and Power-up items look like any other item; one that opens with its hint shows it first.
 * The child's grade band (#18) sets sizes and read-aloud: Junior hears every question, Explorer may type.
 */
@Component({
  selector: 'app-play',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AnswerMcq, AnswerNumber, AnswerDictation, Feedback, Summary, PointsBar, MediaUrlPipe, DiagramSrcPipe],
  templateUrl: './play.html',
  styleUrl: './play.scss',
})
export class Play implements OnInit, OnDestroy {
  private readonly api = inject(PracticeService);
  private readonly placementApi = inject(PlacementService);
  private readonly router = inject(Router);
  protected readonly speech = inject(SpeechService);
  protected readonly band = inject(GradeBandService);
  /** The points bar re-reads the ledger total after each answer and at the summary; it never adds up itself. */
  private readonly points = inject(PointsService);

  /** Route param of /play/skill/:code; absent on /play/mix. */
  readonly code = input<string>();
  /** Route param of /play/placement/:subject. */
  readonly subject = input<PlacementSubject>();

  protected readonly phase = signal<Phase>('loading');
  protected readonly session = signal<PracticeSession | null>(null);
  protected readonly item = signal<ServedItem | null>(null);
  protected readonly value = signal('');
  protected readonly hint = signal<string | null>(null);
  protected readonly result = signal<AttemptResult | null>(null);
  protected readonly why = signal(false);
  protected readonly answered = signal(0);
  protected readonly summary = signal<SessionSummary | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly hintLoading = signal(false);

  protected readonly isMix = computed(() => this.session()?.kind === 'DAILY_MIX');
  protected readonly isPlacement = computed(() => !!this.subject());
  /** Mix: one dot per item it needs. Skill session (open-ended): the answered ones plus the current one. */
  protected readonly dots = computed(() => {
    const total = this.session()?.itemCount ?? this.answered() + 1;
    const done = this.answered();
    return Array.from({ length: total }, (_, i) =>
      i < done ? 'done' : i === done ? 'now' : 'todo',
    );
  });
  protected readonly canCheck = computed(
    () => this.phase() === 'question' && this.value().trim().length > 0,
  );

  private attemptId = crypto.randomUUID();
  private readonly destroyRef = inject(DestroyRef);
  /** What "Try again" repeats after an error. */
  private retryAction: () => void = () => this.start();

  /** No API resumes a session yet: a reload would start a new one, so the browser asks first. */
  @HostListener('window:beforeunload', ['$event'])
  protected warnBeforeLeaving(e: BeforeUnloadEvent) {
    if (this.session() && this.phase() !== 'summary') e.preventDefault();
  }

  /** iOS Safari plays speech only after a first call inside a tap; later auto read-aloud then works. */
  @HostListener('pointerdown')
  protected unlockSpeech() {
    this.speech.prime();
  }

  ngOnInit() {
    this.start();
  }

  ngOnDestroy() {
    this.speech.stop();
  }

  protected start() {
    this.reset();
    this.answered.set(0);
    this.summary.set(null);
    this.session.set(null);
    this.phase.set('loading');
    const code = this.code();
    const subject = this.subject();
    const body: SessionStart = code ? { kind: 'SKILL', skillCode: code } : { kind: 'DAILY_MIX' };
    // Placement starts or resumes through POST /placement; its items then use the session endpoints.
    const begin = (): Observable<PracticeSession> =>
      subject ? this.placementApi.start(subject) : this.api.start(body);
    // The band is known before the first question, so a Junior child hears it read aloud too.
    this.band
      .load()
      .pipe(
        switchMap(begin),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (s) => {
          this.session.set(s);
          s.item ? this.show(s.item) : this.finish();
        },
        // 409 on placement: this subject is already done, so the placement screen shows what is next.
        error: (e) => (subject && e.status === 409 ? this.toPlacement() : this.fail(e, () => this.start())),
      });
  }

  /** Stop: a placement is left unfinished (the server resumes it); any other session ends with its summary. */
  protected stop() {
    this.finish();
  }

  protected readAloud() {
    const it = this.item();
    if (it) this.speech.speak(it.speak ?? it.stem.text);
  }

  protected askHint() {
    const s = this.session();
    if (!s || this.hint() || this.hintLoading()) return;
    this.hintLoading.set(true);
    this.api
      .hint(s.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (h) => {
          this.hint.set(h.hint);
          this.hintLoading.set(false);
          if (this.band.readEveryQuestion()) this.speech.speak(h.hint);
        },
        error: (e) => {
          this.hintLoading.set(false);
          this.fail(e, () => (e.status === 409 ? this.reload() : this.phase.set('question')));
        },
      });
  }

  protected check() {
    const s = this.session();
    const it = this.item();
    if (!s || !it || !this.canCheck()) return;
    this.phase.set('checking');
    this.speech.stop();
    this.api
      .attempt(s.id, it.slot, this.value().trim(), this.attemptId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.result.set(r);
          this.answered.update((n) => n + 1);
          if (r.pointsAwarded > 0) this.points.refresh();
          this.phase.set('feedback');
          // Junior hears the clue too; the hint never names the answer (the explanation may, so it waits for Why?).
          if (!r.correct && this.band.readEveryQuestion()) this.speech.speak(r.feedback.hint);
        },
        // A retry keeps the same attemptId, so the server can never count it twice. A 409 means the slot is
        // no longer the current one (answered elsewhere, or the item changed): load what the server has now.
        error: (e) =>
          this.fail(e, () => (e.status === 409 ? this.reload() : this.phase.set('question'))),
      });
  }

  /** Wrong answers: first the hint, then "Why?" adds the explanation, then Next. */
  protected showWhy() {
    this.why.set(true);
  }

  protected next() {
    if (this.phase() !== 'feedback') return;
    // Fetched only now, not during feedback: GET /next starts the server's answer timer, so a prefetch
    // would count feedback time as answer time and weaken the under-2-seconds guard.
    this.reload();
  }

  protected finish() {
    const s = this.session();
    if (!s) return;
    // Placement: Stop or an empty start leaves the session open, because finishing an unfinished placement would
    // leave it IN_PROGRESS on a closed session that can never be resumed. closePlacement() ends a done one.
    if (this.isPlacement()) {
      this.toPlacement();
      return;
    }
    this.phase.set('loading');
    this.speech.stop();
    this.api
      .finish(s.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (sum) => {
          this.summary.set(sum);
          this.phase.set('summary');
          this.points.refresh(); // the Daily Mix bonus lands at the finish
        },
        error: (e) => this.fail(e, () => this.finish()),
      });
  }

  protected home() {
    this.router.navigateByUrl('/');
  }

  /** GET /next answered 204 on a placement: the server has marked it done, so its session is closed too. */
  private closePlacement() {
    this.phase.set('loading');
    this.speech.stop();
    this.api
      .finish(this.session()!.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.toPlacement(), error: () => this.toPlacement() });
  }

  private toPlacement() {
    this.router.navigateByUrl('/placement');
  }

  protected retry() {
    this.error.set(null);
    this.retryAction();
  }

  private reload() {
    this.phase.set('loading');
    this.api
      .next(this.session()!.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (it) => (it ? this.show(it) : this.isPlacement() ? this.closePlacement() : this.finish()),
        error: (e) => this.fail(e, () => this.reload()),
      });
  }

  private show(it: ServedItem) {
    this.reset();
    this.item.set(it);
    this.hint.set(it.hint ?? null);
    this.phase.set('question');
    if (it.type === 'DICTATION' || this.band.readEveryQuestion()) this.readAloud();
  }

  private reset() {
    this.item.set(null);
    this.value.set('');
    this.hint.set(null);
    this.result.set(null);
    this.why.set(false);
    this.attemptId = crypto.randomUUID();
  }

  private fail(e: { status?: number }, retry: () => void) {
    this.retryAction = retry;
    this.error.set(
      e.status === 0
        ? 'No connection. Check the internet, then try again.'
        : e.status === 404
          ? 'This practice is not ready yet. Ask a grown-up.'
          : e.status === 401 || e.status === 403
            ? 'Please sign in as a student first.'
            : 'Something went wrong. Please try again.',
    );
    this.phase.set('error');
  }
}
