import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { ServedItem } from '../../core/api/practice.service';

/** MCQ: one big button per option. The value is the option id the server grades. */
@Component({
  selector: 'app-answer-mcq',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="choices" role="radiogroup" aria-label="Choices">
      @for (o of options(); track o.id) {
        <button type="button" role="radio" class="tap choice" [class.on]="value() === o.id"
                [attr.aria-checked]="value() === o.id" [disabled]="disabled()" (click)="value.set(o.id)">
          {{ o.text }}
        </button>
      }
    </div>
  `,
  styles: `
    .choices { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: 0.75rem; }
    .choice { font-size: 1.35rem; }
  `,
})
export class AnswerMcq {
  readonly options = input.required<NonNullable<ServedItem['options']>>();
  readonly disabled = input(false);
  readonly value = model('');
}
