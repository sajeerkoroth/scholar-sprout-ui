import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { components } from '../../core/api/schema';
import { MissionPics } from './mission-pics';
import { Guess, Said } from './mission-text';

/** Pick a guess; none is wrong, and it can be changed. The mission keeps it for the steps after it (docs#183). */
@Component({
  selector: 'app-step-guess',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MissionPics],
  template: `
    <div class="tiles" role="group" aria-label="Your guess">
      @for (o of step().options; track o.id) {
        <button type="button" class="tap tile" [class.picked]="guessed()?.id === o.id" [attr.aria-pressed]="guessed()?.id === o.id" (click)="pick(o)">
          <app-mission-pics [pics]="[o.pic]" /><span>{{ o.text }}</span>
        </button>
      }
    </div>
  `,
  styleUrl: './activity.scss',
})
export class StepGuess {
  readonly step = input.required<components['schemas']['MissionGuessStep']>();
  /** The guess made so far. */
  readonly guessed = input<Guess | null>(null);
  readonly guess = output<Guess>();
  readonly reply = output<Said>();
  readonly solved = output<void>();

  protected pick(o: Guess) {
    this.guess.emit(o);
    this.reply.emit({ say: this.step().done });
    this.solved.emit();
  }
}
