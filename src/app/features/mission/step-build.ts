import { ChangeDetectionStrategy, Component, computed, ElementRef, input, output, signal, viewChildren } from '@angular/core';
import { components } from '../../core/api/schema';
import { rightOrders } from './mission-text';

/** Tap word cards to make a sentence, checked when every card is placed. A wrong one gets the hint and keeps its right beginning (docs#210). */
@Component({
  selector: 'app-step-build',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sentence" role="group" aria-label="Your sentence">
      @if (right()) {
        <p class="whole">{{ sentence() }}</p>
      } @else {
        @for (c of placed(); track c) {
          <button type="button" class="tap" [attr.aria-label]="'Take back ' + step().cards[c]" (click)="takeBack(c)">{{ $first ? capital(step().cards[c]) : step().cards[c] }}</button>
        } @empty {
          <p class="start">Tap a word to start.</p>
        }
      }
    </div>
    <div class="cards" role="group" aria-label="Words">
      @for (c of mix(); track c) {
        <!-- Not disabled when used, so the keyboard keeps its place. -->
        <button #card type="button" class="tap" [class.used]="placed().includes(c)" [attr.aria-disabled]="placed().includes(c)" (click)="place(c)">{{ step().cards[c] }}</button>
      }
    </div>
  `,
  styleUrl: './activity.scss',
  styles: `
    .sentence, .cards { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .sentence { box-sizing: border-box; min-block-size: calc(var(--ss-tap) + 1.5rem); padding: 0.75rem; border: 2px dashed var(--ss-line-strong);
      border-radius: var(--ss-radius-md); background: #fff; }
    .sentence:has(.whole) { border: 2px solid var(--ss-green); background: var(--ss-green-soft); }
    .cards { justify-content: center; }
    .tap { max-inline-size: 100%; font-size: 1.2rem; overflow-wrap: anywhere; }
    .sentence .tap { border-color: var(--ss-blue); background: var(--ss-blue-soft); }
    .used { opacity: 0.35; border-style: dashed; cursor: default; }
    .start, .whole { margin: 0; }
    .start { color: var(--ss-slate); }
    .whole { font-size: 1.3rem; font-weight: 700; overflow-wrap: anywhere; }
  `,
})
export class StepBuild {
  readonly step = input.required<components['schemas']['MissionBuildStep']>();
  /** The cards in the order shown, by their place in the step. */
  readonly mix = input.required<number[]>();
  readonly reply = output<string>();
  readonly solved = output<void>();

  private readonly cards = viewChildren<ElementRef<HTMLElement>>('card');
  protected readonly placed = signal<number[]>([]);
  protected readonly right = signal(false);
  protected readonly sentence = computed(() => this.capital(this.words().join(' ')) + this.step().end);
  private readonly words = computed(() => this.placed().map((c) => this.step().cards[c]));

  protected capital(text: string) {
    return text.replace(/^[^\p{L}\p{N}]*\p{L}/u, (start) => start.toUpperCase());
  }

  protected place(card: number) {
    if (this.placed().includes(card)) return;
    this.placed.update((p) => [...p, card]);
    const words = this.words();
    if (words.length < this.step().cards.length) return;
    // Words are compared, not cards: of two cards with "the", either fits either place.
    const good = Math.max(...rightOrders(this.step()).map((order) => {
      const wrong = order.findIndex((w, i) => w !== words[i]);
      return wrong < 0 ? order.length : wrong;
    }));
    if (good === words.length) {
      this.right.set(true);
      this.reply.emit(this.step().done);
      this.solved.emit();
    } else {
      this.placed.update((p) => p.slice(0, good));
      this.reply.emit(this.step().hint);
    }
  }

  protected takeBack(card: number) {
    this.placed.update((p) => p.filter((c) => c !== card));
    this.cards()[this.mix().indexOf(card)].nativeElement.focus({ preventScroll: true });
  }
}
