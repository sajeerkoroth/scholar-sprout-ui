import { ChangeDetectionStrategy, Component, computed, inject, input, model, output } from '@angular/core';
import { Passage } from '../../core/api/passage.service';
import { SpeechService } from '../../core/speech/speech.service';
import { StoryPage } from './story-page';

/** The pages of the part once more, from a question (docs#179). The question waits; `page` is kept for the next look. */
@Component({
  selector: 'app-story-peek',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StoryPage],
  template: `
    <app-story-page [page]="pages()[page()]" [words]="story().words" />
    <nav aria-label="Pages">
      <button type="button" class="tap" [disabled]="page() === 0" (click)="turn(-1)">Back</button>
      <span aria-live="polite">Page {{ page() + 1 }} of {{ pages().length }}</span>
      <button type="button" class="tap" [disabled]="page() === pages().length - 1" (click)="turn(1)">Next</button>
    </nav>
    <div class="bar"><button type="button" class="tap primary" (click)="done.emit()">Back to the question</button></div>
  `,
  styleUrl: '../play/play.scss',
  styles: `
    nav { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; margin-block: 1rem; text-align: center; }
    .bar { margin-inline: -1rem; }
  `,
})
export class StoryPeek {
  readonly story = input.required<Passage>();
  readonly part = input.required<number>();
  readonly page = model(0);
  readonly done = output<void>();
  private readonly speech = inject(SpeechService);
  protected readonly pages = computed(() => this.story().parts[this.part() - 1].pages);

  protected turn(by: number) {
    this.speech.stop();
    this.page.update((p) => p + by);
    window.scrollTo?.({ top: 0 });
  }
}
