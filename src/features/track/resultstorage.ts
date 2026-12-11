import { readProtected, writeProtected, clearProtected } from './secureTrackStore';

export type Assessments = 'cas' | 'symptom';
export interface Answers { component: string; question: string; answer: string; points?: number }
export interface Result { id: string; version: 1; type: Assessments; score?: number; answers: Answers[]; date: string }
export interface Results { cas: Result[]; symptom: Result[] }
export interface Draft { version: 1; choices: (string | null)[]; index: number; reviewing: boolean }

// Never read the old global assessment_results key: ownership cannot be established.
// New results and drafts use the native OS-protected SecureStore.
interface Snapshot extends Results { drafts: Partial<Record<Assessments, Draft>> }
const tails = new Map<string, Promise<unknown>>();
const empty = (): Snapshot => ({ cas: [], symptom: [], drafts: {} });
function key(owner: string) {
  if (typeof owner !== 'string' || !owner.trim()) throw new Error('Sign in to access assessments.');
  return owner;
}
function serial<T>(owner: string, work: () => Promise<T>): Promise<T> {
  const scope = key(owner);
  const next = (tails.get(scope) ?? Promise.resolve()).catch(() => undefined).then(work);
  tails.set(scope, next);
  void next.finally(() => { if (tails.get(scope) === next) tails.delete(scope); }).catch(() => undefined);
  return next;
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isAnswer(value: unknown): value is Answers {
  return record(value) && typeof value.component === 'string' && typeof value.question === 'string' &&
    typeof value.answer === 'string' && (value.points === undefined || value.points === 0 || value.points === 1);
}
export function isResult(value: unknown, type: Assessments): value is Result {
  return (type === 'cas' || type === 'symptom') && record(value) && value.type === type && value.version === 1 && typeof value.id === 'string' && !!value.id &&
    typeof value.date === 'string' && Number.isFinite(Date.parse(value.date)) && Array.isArray(value.answers) &&
    value.answers.length > 0 && value.answers.every(isAnswer) &&
    (type === 'cas' ? typeof value.score === 'number' && Number.isInteger(value.score) && value.score >= 0 &&
      value.answers.every(a => a.points === 0 || a.points === 1) &&
      value.score === value.answers.reduce((sum, a) => sum + Number(a.points), 0) : value.score === undefined);
}
async function read(owner: string): Promise<Snapshot> {
  const value = await readProtected(owner);
  if (value === null) return empty();
  if (!record(value) || !Array.isArray(value.cas) || !Array.isArray(value.symptom) ||
      !value.cas.every(r => isResult(r, 'cas')) || !value.symptom.every(r => isResult(r, 'symptom')) || !record(value.drafts)) {
    throw new Error('Saved assessment results have an invalid format.');
  }
  return { cas: value.cas, symptom: value.symptom, drafts: value.drafts as Snapshot['drafts'] };
}
async function getAll(owner: string): Promise<Results> { return serial(owner, async () => { const {cas, symptom} = await read(owner); return {cas, symptom}; }); }
async function get(owner: string, type: Assessments, id: string) {
  return (await getAll(owner))[type].find(r => r.id === id) ?? null;
}
async function save(owner: string, result: Result) {
  if (!isResult(result, result.type)) throw new Error('Assessment result is invalid.');
  return serial(owner, async () => {
    const current = await read(owner);
    if (!current[result.type].some(r => r.id === result.id)) current[result.type].push(result);
    delete current.drafts[result.type];
    await writeProtected(owner, current);
  });
}
async function remove(owner: string, type: Assessments, id?: string) {
  return serial(owner, async () => {
    const current = await read(owner);
    current[type] = id === undefined ? [] : current[type].filter(r => r.id !== id);
    await writeProtected(owner, current, true);
  });
}
async function clearAll(owner: string) { return serial(owner, () => clearProtected(owner)); }
async function getDraft(owner: string, type: Assessments): Promise<unknown> { return serial(owner, async () => (await read(owner)).drafts[type] ?? null); }
async function saveDraft(owner: string, type: Assessments, draft: Draft) {
  return serial(owner, async () => { const current = await read(owner); current.drafts[type] = draft; await writeProtected(owner, current); });
}
async function clearDraft(owner: string, type: Assessments) {
  return serial(owner, async () => { const current = await read(owner); delete current.drafts[type]; await writeProtected(owner, current, true); });
}
export const ResultStorage = { getAll, get, save, remove, clearAll, getDraft, saveDraft, clearDraft };
