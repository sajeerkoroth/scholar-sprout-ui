import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Credits } from './credits';

describe('Picture credits (#182)', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Credits], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  const open = () => {
    const f = TestBed.createComponent(Credits);
    f.detectChanges();
    const answer = (body: object[] | null, status = 200) => {
      http.expectOne('/api/v1/media/credits').flush(body, { status, statusText: String(status) });
      f.detectChanges();
      return f.nativeElement as HTMLElement;
    };
    return { f, answer };
  };
  const url = `/api/v1/media/${'a'.repeat(64)}`;

  it('shows each picture with its credit, licence, changes and source, and links to no other site', () => {
    const el = open().answer([
      { url, alt: 'A river.', credit: 'Photo: A. Test, CC BY 4.0', licence: 'CC BY 4.0', changes: 'cropped', sourceUrl: 'https://example.org/p' },
      { url: `${url}b`, alt: 'Venus.', credit: 'NASA/JPL', licence: 'NASA' },
    ]);
    const [river, venus] = [...el.querySelectorAll('li')];
    expect(river.querySelector('img')?.getAttribute('alt')).toBe('A river.');
    expect([...river.querySelectorAll('p')].map((p) => p.textContent)).toEqual(['Photo: A. Test, CC BY 4.0',
      'Licence: CC BY 4.0, creativecommons.org/licenses/by/4.0', 'Changed: cropped', 'From: https://example.org/p']);
    expect(venus.querySelectorAll('p')).toHaveLength(1);
    expect([...el.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['/']);
  });

  it('names a story once, however many pictures it has (#179)', () => {
    const story = { alt: 'A page.', credit: 'From a story', licence: 'CC BY 4.0', changes: 'Made smaller', sourceUrl: 'https://example.org/s' };
    const el = open().answer([{ ...story, url }, { ...story, url: `${url}b`, alt: 'Page 2.' },
      { ...story, url: `${url}c`, sourceUrl: 'https://example.org/other' }]);
    expect([...el.querySelectorAll('li img')].map((i) => i.getAttribute('src'))).toEqual([url, `${url}c`]);
  });

  it('says so when all pictures are our own, and tries again after a failure', () => {
    const { answer } = open();
    answer(null, 500).querySelector<HTMLElement>('button')!.click();
    expect(answer([]).textContent).toContain('We made most pictures ourselves.');
  });
});
