import { ExamSubjectName } from '../../core/api/exam.service';

export const SUBJECT_LABEL: Record<ExamSubjectName, string> = {
  MATHS: 'Maths',
  ENGLISH: 'English',
  SCIENCE: 'Science',
};

export function childLabel(grade: number) {
  return grade === 0 ? 'KG child' : `Grade ${grade} child`;
}

/** Today as yyyy-mm-dd in Qatar, the day the API counts exams by. */
export function examToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Qatar', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(now);
}

/** e.g. "Sat 26 Dec 2026"; the date has no time zone, so it is read and written in UTC. */
export function dateLabel(date: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  }).format(new Date(`${date}T00:00:00Z`)).replace(',', '');
}

export function whenLabel(date: string, today = examToday()) {
  const days = Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);
  if (days < 0) return 'exam done';
  return days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
}

/** Wording for a failed call; 401/403/404 send the parent Home instead. */
export function failText(status: number) {
  return status === 0 ? 'No connection. Check the internet, then try again.' : 'Something went wrong. Please try again.';
}
