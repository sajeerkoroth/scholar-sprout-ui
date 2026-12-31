import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MissionPicture } from '../../core/api/mission.service';
import { MediaUrlPipe } from '../../core/api/media-url';
import { range } from './mission-text';

/** The pictures of a mission step, drawn by the app (fraction bars, rows of icons, block towers) or from the media repo (docs#182). */
@Component({
  selector: 'app-mission-pics',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MediaUrlPipe],
  template: `
    <div class="pics" [style.--most]="mostIcons()">
      @for (p of pics(); track $index) {
        <figure [class]="p.type">
          @switch (p.type) {
            @case ('bar') {
              <div class="whole" role="img" [style.inline-size.%]="p.size ?? 100"
                   [attr.aria-label]="'A bar with ' + p.parts + (p.parts === 1 ? ' part, ' : ' equal parts, ') + p.shaded + ' coloured'">
                @for (i of range(p.parts); track i) {
                  <span [class.on]="i < p.shaded"></span>
                }
              </div>
            }
            @case ('icons') {
              <div class="row" role="img" [attr.aria-label]="p.count + ' × ' + p.icon">
                @for (i of range(p.count); track i) {
                  <span>{{ p.icon }}</span>
                }
              </div>
            }
            @case ('stack') {
              <div class="tower" role="img" [attr.aria-label]="'A tower of ' + p.count + ' blocks'">
                @for (i of range(p.count); track i) {
                  <span></span>
                }
              </div>
            }
            @case ('image') {
              <img [src]="p.url | mediaUrl" [alt]="p.alt" />
            }
          }
          @if (p.type === 'image' ? p.caption : p.label; as words) {
            <figcaption>{{ words }}</figcaption>
          }
        </figure>
      }
    </div>
  `,
  styles: `
    :host { display: block; container-type: inline-size; }
    .pics { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: center; gap: 0.75rem 1.5rem; }
    figure { margin: 0; }
    .bar, .icons { flex: 1 1 100%; }
    figcaption { font-weight: 600; margin-block-start: 0.2rem; }
    /* The place is kept while a picture loads, so the buttons below do not move. */
    .image { flex: 1 1 6rem; max-inline-size: 26rem; }
    img { display: block; inline-size: 100%; block-size: var(--pic-size, clamp(8rem, 24vh, 18rem)); object-fit: contain; }
    .image figcaption { font-weight: 400; text-align: center; }
    .stack figcaption { text-align: center; }
    .whole { display: flex; box-sizing: border-box; block-size: 2.75rem; border: 2px solid var(--ss-ink);
      border-radius: 0.4rem; overflow: hidden; background: #fff; }
    .whole span { flex: 1; }
    .whole span + span { border-inline-start: 2px solid var(--ss-ink); }
    .whole .on { background: var(--ss-sun); }
    /* One icon size for all rows, small enough for the longest, so rows can be compared by length. */
    .row { display: flex; }
    .row span { inline-size: min(2.5rem, calc(100cqi / var(--most))); text-align: center; line-height: 1.3;
      font-size: min(1.8rem, calc(72cqi / var(--most))); }
    .tower { display: grid; justify-content: center; }
    .tower span { inline-size: 2.5rem; block-size: 1.1rem; box-sizing: border-box; border: 2px solid var(--ss-ink);
      background: var(--ss-sun); }
    .tower span + span { border-block-start: 0; }
  `,
})
export class MissionPics {
  readonly pics = input.required<MissionPicture[]>();
  protected readonly mostIcons = computed(() =>
    Math.max(1, ...this.pics().map((p) => (p.type === 'icons' ? p.count : 0))),
  );
  protected readonly range = range;
}
