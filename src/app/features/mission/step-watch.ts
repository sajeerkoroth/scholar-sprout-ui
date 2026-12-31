import { ChangeDetectionStrategy, Component, computed, inject, DestroyRef, input, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';
import { MissionFrames } from './mission-frames';
import { Said } from './mission-text';

/** How long each stage stays before the next one. */
const STAGE_MS = 1500;

/** Tap the button and the picture changes, stage by stage; it can be watched again (docs#183). */
@Component({
  selector: 'app-step-watch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MissionFrames],
  template: `
    <app-mission-frames [pics]="step().frames" [index]="index()" />
    <div class="go">
      <button type="button" class="tap" [disabled]="playing()" (click)="play()">{{ seen() ? 'Watch again' : step().button }}</button>
    </div>
  `,
  styleUrl: './activity.scss',
})
export class StepWatch {
  readonly step = input.required<components['schemas']['MissionWatchStep']>();
  readonly reply = output<Said>();
  readonly solved = output<void>();

  protected readonly index = signal(0);
  protected readonly playing = signal(false);
  protected readonly seen = signal(false);
  private readonly last = computed(() => this.step().frames.length - 1);
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected play() {
    this.playing.set(true);
    if (this.seen()) {
      this.index.set(0);
      this.timer = setTimeout(() => this.advance(), STAGE_MS);
    } else this.advance();
  }

  private advance() {
    this.index.update((i) => i + 1);
    this.timer = setTimeout(() => (this.index() < this.last() ? this.advance() : this.end()), STAGE_MS);
  }

  private end() {
    this.playing.set(false);
    if (this.seen()) return;
    this.seen.set(true);
    this.reply.emit({ say: this.step().done, pics: [this.step().frames[this.last()]] });
    this.solved.emit();
  }
}
