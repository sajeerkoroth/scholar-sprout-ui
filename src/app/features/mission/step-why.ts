import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';
import { MissionFrames } from './mission-frames';
import { Guess, Said } from './mission-text';

/** A close-up in parts, each with one sentence and maybe a word to learn; the end may answer the child's guess (docs#183). */
@Component({
  selector: 'app-step-why',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MissionFrames],
  template: `
    <app-mission-frames [pics]="pics()" [index]="at() < 0 ? 0 : at()" />
    <p class="word">{{ step().frames[at()]?.label }}</p>
    <div class="go">
      <button type="button" class="tap" [disabled]="at() === pics().length - 1" (click)="more()">
        {{ at() < 0 ? 'Look closely' : 'What next?' }}
      </button>
    </div>
  `,
  styleUrl: './activity.scss',
  /* Its line is kept while a part has no word, so the button stays in place. */
  styles: `.word { margin: 0; min-block-size: 1.4em; line-height: 1.4; text-align: center; font-size: 1.3rem; font-weight: 700; color: var(--ss-blue); }`,
})
export class StepWhy {
  readonly step = input.required<components['schemas']['MissionWhyStep']>();
  readonly guessed = input<Guess | null>(null);
  readonly reply = output<Said>();
  readonly solved = output<void>();

  /** The part on screen; -1 before the first tap, with the first picture but not its words. */
  protected readonly at = signal(-1);
  protected readonly pics = computed(() => this.step().frames.map((f) => f.pic));

  protected more() {
    this.at.update((i) => i + 1);
    const { frames, endings } = this.step();
    const f = frames[this.at()];
    const last = this.at() === frames.length - 1;
    const ending = last ? endings?.find((e) => e.guess === this.guessed()?.id)?.say : undefined;
    this.reply.emit({ say: ending ? `${f.say} ${ending}` : f.say, pics: [f.pic] });
    if (last) this.solved.emit();
  }
}
