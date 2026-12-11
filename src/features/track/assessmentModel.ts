import type { Answers, Assessments, Draft, Result } from './resultstorage';
export type Question = { component: string; question: string; options: string[]; value?: string };
export function validDraft(value: unknown, questions: Question[]): value is Draft {
  if (typeof value !== 'object' || value === null) return false;
  const d = value as Partial<Draft>;
  return d.version === 1 && Array.isArray(d.choices) && d.choices.length === questions.length &&
    d.choices.every((v, i) => v === null || questions[i].options.includes(v)) &&
    typeof d.index === 'number' && Number.isInteger(d.index) && d.index >= 0 && d.index < questions.length &&
    typeof d.reviewing === 'boolean' && (!d.reviewing || d.choices.every(v => v !== null));
}
export function makeResult(type: Assessments, questions: Question[], choices: (string | null)[], id: string, date: string): Result {
  if (choices.length !== questions.length || choices.some((v, i) => v === null || !questions[i].options.includes(v))) throw new Error('Answer every question before submitting.');
  const answers: Answers[] = questions.map((q, i) => ({ component: q.component, question: q.question, answer: choices[i]!, ...(type === 'cas' ? { points: choices[i] === q.value ? 1 : 0 } : {}) }));
  return { id, version: 1, type, date, answers, ...(type === 'cas' ? { score: answers.reduce((sum, a) => sum + Number(a.points), 0) } : {}) };
}
