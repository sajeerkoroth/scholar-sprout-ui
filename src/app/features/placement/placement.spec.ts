import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { SpeechService } from '../../core/speech/speech.service';
import { Placement } from './placement';

class FakeSpeech {
  readonly available = signal(true);
  readonly speaking = signal(false);
  spoken: string[] = [];
  speak(t: string) { this.spoken.push(t); }
  prime() {}
  stop() {}
}

describe('Placement screen (#38)', () => {
  let f: ComponentFixture<Placement>;
  let http: HttpTestingController;
  let speech: FakeSpeech;
  let go: string[];
  const el = () => f.nativeElement as HTMLElement;

  beforeEach(() => {
    speech = new FakeSpeech();
    TestBed.configureTestingModule({
      imports: [Placement],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: SpeechService, useValue: speech }],
    });
    http = TestBed.inject(HttpTestingController);
    go = [];
    TestBed.inject(Router).navigateByUrl = (url) => {
      go.push(String(url));
      return Promise.resolve(true);
    };
    f = TestBed.createComponent(Placement);
    f.detectChanges();
  });

  afterEach(() => {
    http.verify();
    delete document.documentElement.dataset['band'];
  });

  const load = (grade: number, subjects: object[]) => {
    http.expectOne('/api/v1/me/skills').flush({ grade, skills: [] });
    http.expectOne('/api/v1/me/placement').flush({ subjects });
    f.detectChanges();
  };

  it('Junior: the first subject not done, read aloud on a tap, no grade or level named', () => {
    load(2, [{ subject: 'MATHS', status: 'DONE' }, { subject: 'ENGLISH', status: 'NOT_STARTED' }]);
    expect(el().textContent).toContain('2 of 2');
    expect(el().textContent).toContain('English');
    expect(el().textContent).not.toMatch(/grade|level/i);
    expect(el().querySelector('a.start')?.getAttribute('href')).toBe('/play/placement/ENGLISH');
    expect(el().querySelector('a.start')?.textContent?.trim()).toBe('Start');
    expect(speech.spoken).toEqual([]);
    [...el().querySelectorAll('button')].find((b) => b.textContent?.includes('🔊'))!.click();
    expect(speech.spoken).toHaveLength(1);
    expect(speech.spoken[0]).toContain('English');
  });

  it('Explorer: not read aloud; an unfinished subject says Keep going', () => {
    load(5, [{ subject: 'MATHS', status: 'IN_PROGRESS', sessionId: 'x' }, { subject: 'ENGLISH', status: 'NOT_STARTED' }]);
    expect(el().textContent).toContain('1 of 2');
    expect(el().querySelector('a.start')?.textContent?.trim()).toBe('Keep going');
    expect(el().querySelector('a.start')?.getAttribute('href')).toBe('/play/placement/MATHS');
    expect(speech.spoken).toEqual([]);
  });

  it('goes Home when every subject is done', () => {
    load(5, [{ subject: 'MATHS', status: 'DONE' }, { subject: 'ENGLISH', status: 'DONE' }]);
    expect(go).toEqual(['/']);
  });
});
