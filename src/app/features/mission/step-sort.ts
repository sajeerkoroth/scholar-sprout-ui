import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';
import { MissionPics } from './mission-pics';
import { Said } from './mission-text';

/** One thing at a time: tap the group it belongs in. A wrong group gets its hint and another try (docs#183). */
@Component({
  selector: 'app-step-sort',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MissionPics],
  template: `
    @if (thing(); as t) {
      <div class="thing">
        <app-mission-pics [pics]="[t.pic]" />
        <p class="count">{{ t.text }}</p>
      </div>
    }
    <div class="tiles groups" role="group" aria-label="Groups">
      @for (g of step().groups; track g.id) {
        <button type="button" class="tap tile" [class.full]="!thing()" [disabled]="!thing()" (click)="put(g)">
          @if (g.pic; as p) { <app-mission-pics [pics]="[p]" /> }
          <span>{{ g.text }}</span>
          <span class="in">
            @for (t of inGroup(g.id); track $index) { <app-mission-pics [pics]="[t.pic]" /> }
          </span>
        </button>
      }
    </div>
  `,
  styleUrl: './activity.scss',
  styles: `
    .thing { display: grid; gap: 0.25rem; --pic-size: clamp(6rem, 18vh, 12rem); }
    .groups { grid-template-columns: repeat(auto-fit, minmax(min(8rem, 45%), 1fr)); }
    .tile.full { opacity: 1; border-color: var(--ss-green); background: var(--ss-green-soft); }
    .in { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.25rem; min-block-size: 2.5rem; inline-size: 100%; --pic-size: 2.5rem; }
    .in app-mission-pics { inline-size: 3rem; }
  `,
})
export class StepSort {
  readonly step = input.required<components['schemas']['MissionSortStep']>();
  readonly reply = output<Said>();
  readonly solved = output<void>();

  private readonly placed = signal(0);
  protected readonly thing = computed(() => this.step().things[this.placed()]);

  protected inGroup(id: string) {
    return this.step().things.slice(0, this.placed()).filter((t) => t.group === id);
  }

  protected put(group: { id: string; text: string }) {
    const t = this.thing();
    if (!t) return;
    if (t.group !== group.id) {
      this.reply.emit({ say: t.hint });
      return;
    }
    this.placed.update((n) => n + 1);
    const next = this.thing();
    this.reply.emit({ say: next ? `Yes! ${t.text}: ${group.text}. Next: ${next.text}.` : this.step().done });
    if (!next) this.solved.emit();
  }
}
