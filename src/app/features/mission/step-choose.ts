import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';
import { MissionPics } from './mission-pics';
import { Said } from './mission-text';

type Option = components['schemas']['MissionOption'];

/** Guess, then see why: every pick gets the robot's reply and its pictures; a wrong one can be changed. */
@Component({
  selector: 'app-step-choose',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MissionPics],
  template: `
    @if (pics(); as p) {
      <app-mission-pics [pics]="p" />
    }
    <div class="options" role="group" aria-label="Choices">
      @for (o of step().options; track $index) {
        <button type="button" class="tap" [class.on]="picked() === o" [attr.aria-pressed]="picked() === o"
                [disabled]="!!picked()?.right && picked() !== o" (click)="pick(o)">{{ o.text }}</button>
      }
    </div>
  `,
  styleUrl: './activity.scss',
  styles: `.options { display: grid; gap: 0.75rem; } .options .tap { font-size: 1.3rem; }`,
})
export class StepChoose {
  readonly step = input.required<components['schemas']['MissionChooseStep']>();
  readonly reply = output<Said>();
  readonly solved = output<void>();

  protected readonly picked = signal<Option | null>(null);
  protected readonly pics = computed(() => this.picked()?.pics ?? this.step().pics);

  protected pick(o: Option) {
    if (this.picked()?.right) return;
    this.picked.set(o);
    this.reply.emit({ say: o.reply, pics: o.pics });
    if (o.right) this.solved.emit();
  }
}
