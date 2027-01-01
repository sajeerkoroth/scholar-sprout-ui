import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  DestroyRef,
  ElementRef,
  HostListener,
  inject,
  input,
  numberAttribute,
  OnDestroy,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Observable, of, switchMap, tap } from 'rxjs';
import { ExamService } from '../../core/api/exam.service';
import { Passage, PassageService } from '../../core/api/passage.service';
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
import { AnswerMcq, optionWords } from './answer-mcq';
import { AnswerNumber } from './answer-number';
import { PointsBar } from '../points-bar/points-bar';
import { Feedback } from './feedback';
import { LookBack, PastAnswer } from './look-back';
import { StoryPeek } from '../stories/story-peek';
import { StoryProof } from '../stories/story-proof';
import { Summary } from './summary';
import { MediaUrlPipe } from '../../core/api/media-url';
import { DiagramSrcPipe } from '../../core/api/diagram-src';

type Phase = 'loading' | 'question' | 'checking' | 'feedback' | 'summary' | 'over' | 'error';

/** With a stop at its end, so the voice pauses between answers. */
const sentence = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);

/**
 * S7 question player. Shows what the server serves, sends the raw answer, and shows the server's verdict
 * and points (S8), then the session summary (S9). The client never decides correctness or points.
 * Routes: /play/mix (Daily Mix), /play/exam (the day's exam quest, docs#66; starting again the same day resumes it),
 * /play/skill/:code (one skill), /play/mission/:mission (the quick check of a chapter mission, docs#107),
 * /play/chapter/:chapter (practice of one chapter of the child's book, docs#121), /play/chapter/:chapter/advanced (its advanced questions, docs#131)
 * /play/passage/:passage/:part (the questions of a reading story, docs#179: the story can be read again from a question, and
 * every answer shows the sentence that proves it), /play/proof (last week's Proof Round, docs#160: a clock, no hints; Stop
 * leaves, and starting again goes on with it)
 * and /play/placement/:subject (the placement test, docs#38: no summary, and Stop leaves without finishing so the test
 * can be resumed).
 * Refresher and Power-up items look like any other item; one that opens with its hint shows it first.
 * The points at the top open the questions already answered, to look at only (an answer counts once, docs#138).
 * The child's grade band (#18) sets sizes and read-aloud: Junior hears every question, Explorer may type.
 */
@Component({
  selector: 'app-play',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AnswerMcq, AnswerNumber, AnswerDictation, Feedback, LookBack, StoryPeek, StoryProof, Summary, PointsBar, MediaUrlPipe, DiagramSrcPipe],
  templateUrl: './play.html',
  styleUrls: ['./play.scss', './question.scss'],
})
export class Play implements OnInit, OnDestroy {
  private readonly api = inject(PracticeService);
  private readonly placementApi = inject(PlacementService);
  private readonly passageApi = inject(PassageService);
  private readonly examApi = inject(ExamService);
  private readonly router = inject(Router);
  protected readonly speech = inject(SpeechService);
  protected readonly band = inject(GradeBandService);
  /** The points bar re-reads the ledger total after each answer and at the summary; it never adds up itself. */
  private readonly points = inject(PointsService);

  /** Route param of /play/skill/:code; absent on /play/mix and /play/exam. */
  readonly code = input<string>();
  /** Route param of /play/mission/:mission. */
  readonly mission = input<string>();
  /** Route param of /play/chapter/:chapter. */
  readonly chapter = input<string>();
  /** Route params of /play/passage/:passage/:part. */
  readonly passage = input<string>();
  readonly part = input(1, { transform: numberAttribute });
  /** Route param of /play/placement/:subject. */
  readonly subject = input<PlacementSubject>();

  /** ?topic=true on /play/skill/:code: started on the topic's page (docs#190), so it ends there; `q` is the way back from it. */
  readonly topic = input(false, { transform: booleanAttribute });
  readonly q = input<string>();

  /** Route data of /play/exam. */
  readonly exam = input(false, { transform: booleanAttribute });

  /** Route data of /play/proof. */
  readonly proof = input(false, { transform: booleanAttribute });

  /** Route data of /play/chapter/:chapter/advanced. */
  readonly advanced = input(false, { transform: booleanAttribute });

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
  /** Why there is no quest to play now (phase 'over'). */
  protected readonly overText = signal('');
  protected readonly hintLoading = signal(false);

  /** A question is on screen, to answer, to look at or with its feedback. */
  protected readonly asking = computed(() => ['question', 'checking', 'feedback'].includes(this.phase()));
  /** Between the start and the summary: the top row shows progress and the points as a small pill (docs#146). */
  protected readonly playing = computed(() => this.phase() !== 'summary' && this.phase() !== 'over');
  protected readonly isMix = computed(() => this.session()?.kind === 'DAILY_MIX');
  protected readonly isPlacement = computed(() => !!this.subject());
  /** The reading story the questions are about, read before the first one. */
  protected readonly story = signal<Passage | null>(null);
  /** The story is on screen instead of the question, at this page. */
  protected readonly peeking = signal(false);
  protected readonly peekPage = signal(0);
  /** Where the story proves the answer on screen; only once the question is answered. */
  protected readonly storyProof = computed(() => {
    const evidence = (this.past()?.result ?? this.result())?.feedback.evidence;
    const page = evidence && this.story()?.parts[this.part() - 1]?.pages[evidence.page - 1];
    return evidence && page ? { evidence, page } : null;
  });
  /** The address of the story's next part, offered on the summary. */
  protected readonly nextPart = computed(() =>
    this.part() < (this.story()?.parts.length ?? 0) ? ['/story', this.passage()!, String(this.part() + 1)] : null);
  /** Mix: one dot per item it needs. Skill session (open-ended): the answered ones plus the current one. */
  protected readonly dots = computed(() => {
    const total = this.session()?.itemCount ?? this.answered() + 1;
    const done = this.answered();
    return Array.from({ length: total }, (_, i) =>
      i < done ? 'done' : i === done ? 'live' : 'todo',
    );
  });

  /**
   * Answered questions by their point. For a resumed quest or placement the earlier ones come from the API; until they
   * arrive, or for one that can no longer be built, the point stays closed.
   */
  private readonly history = signal<Readonly<Record<number, PastAnswer>>>({});
  /** The point of the earlier question being looked at; null on the question to answer now. */
  private readonly pastIndex = signal<number | null>(null);
  protected readonly past = computed(() => {
    const i = this.pastIndex();
    return i === null ? null : (this.history()[i] ?? null);
  });
  protected readonly shown = computed(() => this.past()?.item ?? this.item());
  /** The point of the question on screen; during feedback that is the one just answered. */
  protected readonly shownIndex = computed(
    () => this.pastIndex() ?? this.answered() - (this.phase() === 'feedback' ? 1 : 0),
  );
  private readonly strip = viewChild<ElementRef<HTMLElement>>('strip');
  protected readonly canCheck = computed(
    () => this.phase() === 'question' && this.value().trim().length > 0,
  );

  /** Seconds left on a Proof Round's question, counted down from what the server sent; null anywhere else. */
  protected readonly secondsLeft = signal<number | null>(null);
  protected readonly clockText = computed(() => {
    const s = this.secondsLeft() ?? 0;
    return s > 0 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : 'Time is up';
  });
  private ticking?: ReturnType<typeof setInterval>;

  private attemptId = crypto.randomUUID();
  private readonly destroyRef = inject(DestroyRef);
  /** What "Try again" repeats after an error. */
  private retryAction: () => void = () => this.start();

  constructor() {
    // Keeps the point of the question on screen in the middle of the row.
    afterRenderEffect(() => {
      const row = this.strip()?.nativeElement;
      const point = row?.children[this.shownIndex()] as HTMLElement | undefined;
      if (row && point) row.scrollLeft = point.offsetLeft - (row.clientWidth - point.offsetWidth) / 2;
    });
  }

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
    clearInterval(this.ticking);
    this.speech.stop();
  }

  protected start() {
    this.speech.stop(); // the summary may still be read aloud
    this.reset();
    this.answered.set(0);
    this.history.set({});
    this.summary.set(null);
    this.session.set(null);
    this.phase.set('loading');
    const code = this.code();
    const subject = this.subject();
    // Placement starts or resumes through POST /placement; its items then use the session endpoints.
    const begin = (): Observable<PracticeSession> =>
      subject ? this.placementApi.start(subject)
        : this.readStory().pipe(switchMap(() => this.api.start(this.startBody())));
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
          this.answered.set(s.answered ?? 0); // a resumed quest goes on where it stopped
          if (s.answered) this.loadAnswers(s.id);
          s.item ? this.show(s.item) : this.finish();
        },
        // 409 on placement: this subject is already done, so the placement screen shows what is next.
        // 409 on a story: there was no time to read it yet, so it opens once more.
        // 409 on a quest: today's is done, or exam mode is off. 409 on the Mix: exam mode is on, so Home has the quest.
        error: (e) => {
          if (e.status === 409 && this.passage()) this.router.navigate(['/story', this.passage(), this.part()], { replaceUrl: true });
          else if (this.proof() && (e.status === 409 || e.status === 404)) this.proofOver(e.status);
          else if (e.status !== 409 || code || this.mission() || this.chapter()) this.fail(e, () => this.start());
          else if (subject) this.toPlacement();
          else if (this.exam()) this.questOver();
          else this.home();
        },
      });
  }

  private readStory(): Observable<unknown> {
    const code = this.passage();
    if (!code || this.story()) return of(null);
    return this.passageApi.get(code).pipe(tap((s) => this.story.set(s)));
  }

  /** Never holds up the quest: without them the earlier points just stay closed. */
  private loadAnswers(sessionId: string) {
    this.api
      .answers(sessionId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (past) => {
          if (this.session()?.id !== sessionId) return;
          this.history.update((h) => ({ ...Object.fromEntries(past.map((p) => [p.number - 1, p])), ...h }));
        },
        error: () => {},
      });
  }

  private startBody(): SessionStart {
    const code = this.code();
    const missionCode = this.mission();
    const chapterCode = this.chapter();
    const passageCode = this.passage();
    if (passageCode) return { kind: 'PASSAGE', passageCode, part: this.part() };
    if (chapterCode) return { kind: 'BOOK', chapterCode, ...(this.advanced() && { advanced: true }) };
    if (missionCode) return { kind: 'MISSION', missionCode };
    if (this.proof()) return { kind: 'PROOF' };
    return code ? { kind: 'SKILL', skillCode: code } : { kind: this.exam() ? 'EXAM' : 'DAILY_MIX' };
  }

  /** Stop: a placement or Proof Round is left unfinished (the server resumes it); any other session ends with its summary. */
  protected stop() {
    if (this.proof()) this.home(); // the server keeps it, and its clock runs on
    else this.finish();
  }

  protected wasPlayedHere(index: number): boolean {
    return index in this.history();
  }

  /** An answered question opens to look at; the question to answer now (or its feedback) is always open. */
  protected canOpen(index: number): boolean {
    if ((this.phase() !== 'question' && this.phase() !== 'feedback') || this.hintLoading()) return false;
    return index === this.answered() ? this.phase() === 'question' : this.wasPlayedHere(index);
  }

  /** The story instead of the question, or back; the answer chosen so far stays. */
  protected peek(open: boolean) {
    this.speech.stop();
    this.peeking.set(open);
    window.scrollTo?.({ top: 0 });
  }

  protected goTo(index: number) {
    this.peeking.set(false);
    if (!this.canOpen(index) || index === this.shownIndex()) return;
    // The question just answered shows its feedback again, not a look back.
    const current = this.answered() - (this.phase() === 'feedback' ? 1 : 0);
    if (index === current) return this.closePast();
    this.speech.stop();
    this.pastIndex.set(index);
    window.scrollTo?.({ top: 0 });
  }

  /** Back to the question to answer now, just as it was left. */
  protected closePast() {
    this.speech.stop();
    this.pastIndex.set(null);
  }

  protected readAloud() {
    const it = this.shown();
    if (!it) return;
    // The server says whether the answers may be heard too (docs#184): not where reading them is the task.
    const answers = it.readOptions ? (it.options ?? []).map((o) => sentence(optionWords(o))) : [];
    this.speech.speak(it.speak ?? [it.stem.text, ...answers].join(' '));
  }

  /** Junior hears the answer they tap, so a child who cannot read yet knows which is which. */
  protected hearChoice(words: string) {
    if (this.item()?.readOptions && this.band.readEveryQuestion()) this.speech.speak(words);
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
    const response = this.value().trim();
    this.phase.set('checking'); // the clock goes on: the server's does too when this answer never arrives
    this.speech.stop();
    this.api
      .attempt(s.id, it.slot, response, this.attemptId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          clearInterval(this.ticking);
          this.result.set(r);
          this.history.update((h) => ({ ...h, [this.answered()]: { item: it, response, result: r } }));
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
    const it = this.item();
    const r = this.result();
    if (it?.readOptions && r && this.band.readEveryQuestion()) this.speech.speak(r.feedback.explanation);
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
          this.points.refresh(); // a Daily Mix, quest or mission bonus lands at the finish
        },
        error: (e) => this.fail(e, () => this.finish()),
      });
  }

  /** Done on the summary: back to the topic's page, the stories, or Home. */
  protected leave() {
    if (this.passage()) this.router.navigateByUrl('/stories');
    else if (this.topic() && this.code()) {
      this.router.navigate(['/topic', this.code()], { queryParams: { q: this.q() || null } });
    } else this.home();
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

  /** The API refused a quest with 409; exam mode tells the child which of the two reasons it is. */
  private questOver() {
    this.examApi
      .getMine()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (o) => {
          this.overText.set(
            o.examMode ? "Today's quest is done. Come back tomorrow!" : 'No exam quest now. Your Daily Mix is back!',
          );
          this.phase.set('over');
        },
        error: (e) => this.fail(e, () => this.start()),
      });
  }

  private proofOver(status: number) {
    this.overText.set(status === 409 ? 'Your Proof Round is done. Well done!' : 'There is no Proof Round now.');
    this.phase.set('over');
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
        // 409 on a quest: its day is over or exam mode went off, so it ends with its summary.
        // The same on a Proof Round after its last day.
        error: (e) => ((this.exam() || this.proof()) && e.status === 409 ? this.finish() : this.fail(e, () => this.reload())),
      });
  }

  private show(it: ServedItem) {
    this.reset();
    this.item.set(it);
    this.hint.set(it.hint ?? null);
    this.startClock(it.secondsLeft);
    this.phase.set('question');
    if (it.type === 'DICTATION' || this.band.readEveryQuestion()) this.readAloud();
  }

  /** Counts from the time of day, so a phone that slept shows the right time. The server decides what was too late. */
  private startClock(seconds: number | undefined) {
    if (seconds === undefined) return;
    const end = Date.now() + seconds * 1000;
    this.secondsLeft.set(seconds);
    this.ticking = setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      this.secondsLeft.set(left);
      if (!left) clearInterval(this.ticking);
    }, 1000);
  }

  private reset() {
    clearInterval(this.ticking);
    this.secondsLeft.set(null);
    this.item.set(null);
    this.pastIndex.set(null);
    this.peeking.set(false);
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
