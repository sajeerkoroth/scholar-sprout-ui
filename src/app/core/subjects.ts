import { ExamSubjectName } from './api/exam.service';

/** Every subject the API knows (docs#171), in the order they are shown. A page leaves out those with nothing to show. */
export const SUBJECTS: ExamSubjectName[] = ['MATHS', 'ENGLISH', 'SCIENCE'];

export const SUBJECT_LABEL: Record<ExamSubjectName, string> = {
  MATHS: 'Maths',
  ENGLISH: 'English',
  SCIENCE: 'Science',
};

/** Line icons on a 24 by 24 grid: a sum, an open book of letters, a flask. */
export const SUBJECT_ICON: Record<ExamSubjectName, string> = {
  MATHS: 'M5 3h14v18H5zM8 7h8M8 12h2M14 12h2M8 17h2M14 17h2',
  ENGLISH: 'M3 19 8 5l5 14M5 14h6M17.5 12a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM21 12v7',
  SCIENCE: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8',
};

/** The reading stories (docs#179): a page with a star. */
export const STORIES_ICON = 'M5 3h14v18H5zM12 7l1.5 3 3.3.4-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.4z';

/** The subjects that may have topic lessons (docs#181); the API is asked for these only. */
export const LESSON_SUBJECTS: ExamSubjectName[] = ['ENGLISH', 'SCIENCE'];

/** The first letter of a skill code is its subject: S.MAT.WATER. */
export const subjectOfSkill = (code: string) => SUBJECTS.find((s) => s[0] === code[0]);

/** The subject's part of an address: /my-book/english. */
export const subjectPath = (s: ExamSubjectName) => s.toLowerCase();

export const subjectOfPath = (path: string | null | undefined) => SUBJECTS.find((s) => subjectPath(s) === path);
