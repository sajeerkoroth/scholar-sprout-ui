import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';
import { MissionPics } from './mission-pics';

/** Each cut makes smaller pieces while the coloured share stays as long as it was. */
@Component({
  selector: 'app-step-cut',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MissionPics],
  template: `
    <app-mission-pics [pics]="pics()" />
    <div class="go">
      <button type="button" class="tap" [disabled]="pieces() >= step().times" (click)="cut()">✂️ Cut</button>
    </div>
  `,
  styleUrl: './activity.scss',
})
export class StepCut {
  readonly step = input.required<components['schemas']['MissionCutStep']>();
  readonly solved = output<void>();

  /** Pieces each first part is cut into now. */
  protected readonly pieces = signal(1);
  protected readonly pics = computed(() => {
    const s = this.step();
    const bar = (n: number) => ({
      type: 'bar' as const, parts: s.parts * n, shaded: s.shaded * n, label: `${s.shaded * n}/${s.parts * n}`,
    });
    return this.pieces() === 1 ? [bar(1)] : [bar(1), bar(this.pieces())];
  });

  protected cut() {
    this.pieces.update((n) => n + 1);
    if (this.pieces() === this.step().times) this.solved.emit();
  }
}
