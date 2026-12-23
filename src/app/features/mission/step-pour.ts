import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';

/** Pour cups until the container is full. */
@Component({
  selector: 'app-step-pour',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="shelf">
      <div class="jar" role="img" [style.block-size.rem]="12 * scale()" [attr.aria-label]="label()">
        <div class="water" [style.block-size.%]="(100 * poured()) / step().holds"></div>
      </div>
      <p class="count soft">{{ step().thing }}</p>
    </div>
    <p class="count" role="status">{{ poured() }} {{ step().unitName }}</p>
    <div class="go">
      <button type="button" class="tap" [disabled]="poured() >= step().holds" (click)="pour()">Pour {{ step().unit }}</button>
    </div>
  `,
  styleUrl: './activity.scss',
  styles: `
    .shelf { display: grid; justify-items: center; align-content: end; gap: 0.25rem; min-block-size: 14rem; }
    .jar { display: flex; align-items: flex-end; box-sizing: border-box; inline-size: 7rem; overflow: hidden;
      border: 4px solid var(--ss-ink); border-block-start: 0; border-radius: 0 0 1.25rem 1.25rem; background: #fff; }
    .water { inline-size: 100%; background: #6ec1e4; transition: block-size 0.4s; }
    @media (prefers-reduced-motion: reduce) { .water { transition: none; } }
  `,
})
export class StepPour {
  readonly step = input.required<components['schemas']['MissionPourStep']>();
  /** Drawn height of the container, 0–1 (thingScale). */
  readonly scale = input(1);
  readonly solved = output<void>();

  protected readonly poured = signal(0);
  protected readonly label = computed(() => {
    const n = this.poured();
    return `The ${this.step().thing} is ${n === 0 ? 'empty' : n >= this.step().holds ? 'full' : 'partly full'}`;
  });

  protected pour() {
    this.poured.update((n) => n + 1);
    if (this.poured() === this.step().holds) this.solved.emit();
  }
}
