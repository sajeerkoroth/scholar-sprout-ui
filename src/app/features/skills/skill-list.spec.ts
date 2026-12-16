import { TestBed } from '@angular/core/testing';
import { SkillList } from './skill-list';

describe('SkillList', () => {
  it('groups skills by subject and shows grade ranges', async () => {
    await TestBed.configureTestingModule({ imports: [SkillList] }).compileComponents();
    const fixture = TestBed.createComponent(SkillList);
    fixture.componentRef.setInput('catalog', {
      grade: 5,
      skills: [
        { code: 'M.MUL.FACTS.6-9', title: 'Times tables 6-9', subject: 'MATHS', grade: 3, gradeTo: 4 },
        { code: 'E.SPELL.AI_AY', title: 'ai and ay', subject: 'ENGLISH', grade: 2, gradeTo: null },
        { code: 'M.FRAC.EQUIV', title: 'Equivalent fractions', subject: 'MATHS', grade: 5 },
      ],
    });
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const headings = [...el.querySelectorAll('h2')].map((h) => h.textContent?.trim());
    expect(headings).toEqual(['Maths 2', 'English 1']);
    expect(el.textContent).toContain('G3–4');
    expect(el.textContent).toContain('Grade 5 · 3 skills');
  });
});
