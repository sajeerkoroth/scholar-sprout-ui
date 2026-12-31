import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';
import { MissionFrames } from './mission-frames';
import { MissionPics } from './mission-pics';
import { Said } from './mission-text';

/** Change one thing, see the result and one sentence; done when every choice is tried (docs#183). */
@Component({
  selector: 'app-step-try',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MissionFrames, MissionPics],
  template: `
    <app-mission-frames [pics]="pics()" [index]="shown()" hint="Tap one to try it." />
    <div class="tiles" role="group" aria-label="Things to try">
      @for (c of step().choices; track $index) {
        <button type="button" class="tap tile" [class.picked]="picked() === $index" [attr.aria-pressed]="picked() === $index" (click)="pick($index)">
          @if (c.pic; as p) { <app-mission-pics [pics]="[p]" /> }
          <span>{{ c.text }}</span>
          @if (tried().has($index)) { <span class="tick" aria-label="tried">✓</span> }
        </button>
      }
    </div>
  `,
  styleUrl: './activity.scss',
})
export class StepTry {
  readonly step = input.required<components['schemas']['MissionTryStep']>();
  readonly reply = output<Said>();
  readonly solved = output<void>();

  protected readonly picked = signal(-1);
  protected readonly tried = signal<ReadonlySet<number>>(new Set());
  private readonly first = computed(() => (this.step().start ? 1 : 0));
  protected readonly pics = computed(() => {
    const { start, choices } = this.step();
    return [...(start ? [start] : []), ...choices.map((c) => c.result)];
  });
  protected readonly shown = computed(() => (this.picked() < 0 ? this.first() - 1 : this.picked() + this.first()));

  protected pick(i: number) {
    const { choices, done } = this.step();
    const before = this.tried().size;
    this.picked.set(i);
    this.tried.update((t) => new Set(t).add(i));
    const all = this.tried().size === choices.length && before < choices.length;
    this.reply.emit({ say: all ? `${choices[i].reply} ${done}` : choices[i].reply, pics: [choices[i].result] });
    if (all) this.solved.emit();
  }
}
