import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { ItemPreviewView } from './item-preview';

describe('ItemPreviewView', () => {
  it('shows the image with its alt text and marks the correct option', async () => {
    await TestBed.configureTestingModule({ imports: [ItemPreviewView] }).compileComponents();
    const fixture = TestBed.createComponent(ItemPreviewView);
    fixture.componentRef.setInput('item', {
      id: '6f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b',
      version: 1,
      skillCode: 'M.MUL.FACTS.6-9',
      type: 'MCQ',
      difficulty: 1,
      stem: {
        text: 'How many dots are there?',
        media: { url: '/api/v1/media/abc', alt: 'Dots in 6 rows of 7.', mime: 'image/svg+xml' },
      },
      body: {
        options: [
          { text: '42', correct: true },
          { text: '48', correct: false, errorTag: 'OFF_BY_ONE_GROUP' },
          { media: { url: '/api/v1/media/def', alt: 'A drawing.' }, correct: false, errorTag: 'UNCLASSIFIED' },
        ],
      },
      hint: 'Count one row.',
      explanation: '6 × 7 = 42.',
    });
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const img = el.querySelector('img')!;
    expect(img.getAttribute('src')).toBe(`${environment.apiBaseUrl}/media/abc`);
    expect(img.getAttribute('alt')).toBe('Dots in 6 rows of 7.');
    expect(el.querySelector('li.correct')?.textContent).toContain('42');
    expect(el.querySelector('li img')?.getAttribute('alt')).toBe('A drawing.');
    expect(el.textContent).toContain('OFF_BY_ONE_GROUP');
  });
});
