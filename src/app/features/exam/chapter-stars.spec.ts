import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ChapterStars } from './chapter-stars';

describe('ChapterStars', () => {
  it.each([[0, 0], [79, 3], [100, 5]])('at %i percent fills %i of five stars and says the number', (progress, filled) => {
    const f = TestBed.createComponent(ChapterStars);
    f.componentRef.setInput('progress', progress);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelectorAll('app-star')).toHaveLength(5);
    expect(el.querySelectorAll('app-star.on')).toHaveLength(filled);
    expect(el.textContent).toContain(`${filled}/5`);
    expect(el.querySelector('.stars')!.getAttribute('aria-label')).toBe(`${filled} of 5 stars`);
  });
});
