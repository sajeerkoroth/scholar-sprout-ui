import { Pipe, PipeTransform } from '@angular/core';

/**
 * A diagram drawn by the API (docs#61) arrives as SVG text. The contract says to show it only as an image:
 * an `<img>` never runs scripts or loads other files, whatever the SVG holds. Never insert it as markup.
 * Returns a `data:image/svg+xml;base64,` URL (UTF-8 safe).
 */
export function diagramSrc(svg: string): string {
  const bytes = new TextEncoder().encode(svg);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

/** Template form of {@link diagramSrc}: `<img [src]="d.svg | diagramSrc" [alt]="d.alt" />`. */
@Pipe({ name: 'diagramSrc' })
export class DiagramSrcPipe implements PipeTransform {
  transform(svg: string): string {
    return diagramSrc(svg);
  }
}
