import { TestBed } from '@angular/core/testing';
import { AnswerDictation } from './answer-dictation';
import { AnswerMcq } from './answer-mcq';
import { AnswerNumber } from './answer-number';

const buttons = (el: HTMLElement) => [...el.querySelectorAll('button')] as HTMLButtonElement[];
const byText = (el: HTMLElement, text: string) => buttons(el).find((b) => b.textContent?.trim() === text)!;

describe('answer types', () => {
  it('MCQ: tapping a choice sets its option id and marks it chosen', async () => {
    await TestBed.configureTestingModule({ imports: [AnswerMcq] }).compileComponents();
    const f = TestBed.createComponent(AnswerMcq);
    f.componentRef.setInput('options', [
      { id: 'o1', text: 'trian' },
      { id: 'o2', text: 'train' },
    ]);
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    byText(el, 'train').click();
    f.detectChanges();
    expect(f.componentInstance.value()).toBe('o2');
    expect(byText(el, 'train').getAttribute('aria-checked')).toBe('true');
    expect(byText(el, 'trian').getAttribute('aria-checked')).toBe('false');
  });

  it('NUMBER: the keypad builds the number, delete removes a digit, the unit shows', async () => {
    await TestBed.configureTestingModule({ imports: [AnswerNumber] }).compileComponents();
    const f = TestBed.createComponent(AnswerNumber);
    f.componentRef.setInput('unit', 'cm');
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    for (const k of ['5', '6', '7']) byText(el, k).click();
    f.detectChanges();
    el.querySelector<HTMLButtonElement>('[aria-label="Delete"]')!.click();
    f.detectChanges();
    expect(f.componentInstance.value()).toBe('56');
    expect(el.querySelector('output')?.textContent).toContain('56');
    expect(el.querySelector('output')?.textContent).toContain('cm');
    expect(buttons(el).filter((b) => /^\d$/.test(b.textContent!.trim()))).toHaveLength(10);
  });

  it('DICTATION: letter pad and typing spell the answer; the listen button asks the player to speak', async () => {
    await TestBed.configureTestingModule({ imports: [AnswerDictation] }).compileComponents();
    const f = TestBed.createComponent(AnswerDictation);
    let listened = 0;
    f.componentInstance.listen.subscribe(() => listened++);
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    byText(el, '🔊 Hear the word').click();
    for (const k of ['r', 'a', 'i']) byText(el, k).click();
    f.detectChanges();
    expect(listened).toBe(1);
    expect(f.componentInstance.value()).toBe('rai');
    const input = el.querySelector('input')!;
    expect(input.getAttribute('spellcheck')).toBe('false');
    expect(input.getAttribute('autocomplete')).toBe('off');
    input.value = 'rain';
    input.dispatchEvent(new Event('input'));
    expect(f.componentInstance.value()).toBe('rain');
  });

  it('FILL_BLANK: the same pad without a word to hear', async () => {
    await TestBed.configureTestingModule({ imports: [AnswerDictation] }).compileComponents();
    const f = TestBed.createComponent(AnswerDictation);
    f.componentRef.setInput('heard', false);
    f.componentRef.setInput('typing', false);
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    expect(el.textContent).not.toContain('Hear the word');
    for (const k of ['f', 'e', 'e', 't']) byText(el, k).click();
    f.detectChanges();
    expect(el.querySelector('output')?.getAttribute('aria-label')).toBe('Your word');
    expect(f.componentInstance.value()).toBe('feet');
  });

  it('DICTATION: the listen button is off when speech is unavailable', async () => {
    await TestBed.configureTestingModule({ imports: [AnswerDictation] }).compileComponents();
    const f = TestBed.createComponent(AnswerDictation);
    f.componentRef.setInput('canSpeak', false);
    f.detectChanges();
    expect(byText(f.nativeElement, '🔊 Hear the word').disabled).toBe(true);
  });

  it('DICTATION without typing (Junior): no text field, the pad builds the spelling shown read-only', async () => {
    await TestBed.configureTestingModule({ imports: [AnswerDictation] }).compileComponents();
    const f = TestBed.createComponent(AnswerDictation);
    f.componentRef.setInput('typing', false);
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    expect(el.querySelector('input')).toBeNull();
    for (const k of ['a', 'i']) byText(el, k).click();
    f.detectChanges();
    expect(f.componentInstance.value()).toBe('ai');
    expect(el.querySelector('output')?.textContent?.trim()).toBe('ai');
  });
});
