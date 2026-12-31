import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';
import { MissionFrames } from './mission-frames';
import { MissionPics } from './mission-pics';
import { Said } from './mission-text';

/** Tap each picture to see a photo of the real thing and one sentence; done when all are seen (docs#183). */
@Component({
  selector: 'app-step-meet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MissionFrames, MissionPics],
  template: `
    <app-mission-frames [pics]="photos()" [index]="picked()" />
    <div class="tiles small" role="group" aria-label="Things to meet">
      @for (t of step().things; track $index) {
        <button type="button" class="tap tile" [class.picked]="picked() === $index" [attr.aria-pressed]="picked() === $index" (click)="meet($index)">
          <app-mission-pics [pics]="[t.pic]" /><span>{{ t.text }}</span>
          @if (met().has($index)) { <span class="tick" aria-label="seen">✓</span> }
        </button>
      }
    </div>
  `,
  styleUrl: './activity.scss',
})
export class StepMeet {
  readonly step = input.required<components['schemas']['MissionMeetStep']>();
  readonly reply = output<Said>();
  readonly solved = output<void>();

  protected readonly picked = signal(-1);
  protected readonly met = signal<ReadonlySet<number>>(new Set());
  protected readonly photos = computed(() => this.step().things.map((t) => t.photo));

  protected meet(i: number) {
    const { things, done } = this.step();
    const before = this.met().size;
    this.picked.set(i);
    this.met.update((m) => new Set(m).add(i));
    const all = this.met().size === things.length && before < things.length;
    this.reply.emit({ say: all ? `${things[i].say} ${done}` : things[i].say, pics: [things[i].photo] });
    if (all) this.solved.emit();
  }
}
