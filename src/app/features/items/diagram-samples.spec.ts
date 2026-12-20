import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { DiagramSamples } from './diagram-samples';

describe('DiagramSamples', () => {
  it('shows each sample as an image with its kind and alt text', async () => {
    await TestBed.configureTestingModule({
      imports: [DiagramSamples],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    const fixture = TestBed.createComponent(DiagramSamples);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/admin/diagrams').flush([
      { kind: 'BALANCE', diagram: { svg: '<svg viewBox="0 0 1 1"></svg>', alt: 'A balance. The two sides are level.' } },
    ]);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const img = el.querySelector('img')!;
    expect(img.getAttribute('src')).toMatch(/^data:image\/svg\+xml;base64,/);
    expect(img.getAttribute('alt')).toBe('A balance. The two sides are level.');
    expect(el.textContent).toContain('BALANCE');
    expect(el.textContent).toContain('Alt text:');
    http.verify();
  });
});
