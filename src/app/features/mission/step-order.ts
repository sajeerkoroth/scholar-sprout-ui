import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';
import { MissionPics } from './mission-pics';
import { mixed } from './mission-text';

type Item = components['schemas']['MissionOrderItem'];

/** Tap mixed-up things in the right order; each right one gets its number. */
@Component({
  selector: 'app-step-order',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MissionPics],
  template: `
    <div [class]="pictures() ? 'tiles' : 'items'" role="group" aria-label="Things to put in order">
      @for (it of shown(); track it) {
        <button type="button" class="tap" [class.tile]="pictures()" [class.on]="placeOf(it)" [disabled]="placeOf(it)" (click)="tap(it)">
          @if (it.pic; as p) {
            <app-mission-pics [pics]="[p]" />
          } @else {
            <span class="icon" aria-hidden="true">{{ it.icon }}</span>
          }
          <span class="text">{{ it.text }}</span>
          @if (placeOf(it); as n) { <span class="place">{{ n }}</span> }
        </button>
      }
    </div>
  `,
  styleUrl: './activity.scss',
  styles: `
    .items { display: grid; gap: 0.75rem; }
    .items .tap { display: flex; align-items: center; gap: 0.75rem; font-size: 1.2rem; text-align: start; }
    .tap.on { opacity: 1; background: var(--ss-green-soft); color: var(--ss-ink); border-color: var(--ss-green); }
    .icon { font-size: 1.8rem; line-height: 1; }
    .items .text { flex: 1; }
    .place { font-size: 1.4rem; font-weight: 700; color: var(--ss-green); }
  `,
})
export class StepOrder {
  readonly step = input.required<components['schemas']['MissionOrderStep']>();
  readonly reply = output<string>();
  readonly solved = output<void>();

  protected readonly shown = linkedSignal(() => mixed(this.step().items));
  /** Pictures stand side by side, up to eight of them (docs#183); emoji keep one row each. */
  protected readonly pictures = computed(() => this.step().items.some((it) => it.pic));
  private readonly placed = signal(0);

  /** 1-based place once tapped, else 0. */
  protected placeOf(it: Item) {
    const i = this.step().items.indexOf(it);
    return i < this.placed() ? i + 1 : 0;
  }

  protected tap(it: Item) {
    if (this.step().items.indexOf(it) !== this.placed()) {
      this.reply.emit('Not that one yet. Try another one.');
      return;
    }
    this.placed.update((n) => n + 1);
    const all = this.placed() === this.step().items.length;
    const words = [it.reply, all && this.step().done].filter(Boolean).join(' ');
    if (words) this.reply.emit(words);
    if (all) this.solved.emit();
  }
}
