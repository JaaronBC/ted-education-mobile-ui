import type { LabReport } from '../constants/lab-measurements';
import type { ImagingReport } from '../constants/imaging-reports';
import type { PatientMedication, MedicationLog } from '../constants/medications';
import type { PatientTreatment, TreatmentNote } from '../constants/treatments';

export type HealthData = {
  version: 1;
  labs: LabReport[];
  imaging: ImagingReport[];
  medications: PatientMedication[];
  logs: MedicationLog[];
  treatments: PatientTreatment[];
  notes: TreatmentNote[];
};
export type Collection = Exclude<keyof HealthData, 'version'>;
export const emptyHealth = (): HealthData => ({version: 1, labs: [], imaging: [], medications: [], logs: [], treatments: [], notes: []});
const keys: Collection[] = ['labs', 'imaging', 'medications', 'logs', 'treatments', 'notes'];
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const string = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const optionalString = (v: unknown) => v === undefined || typeof v === 'string';
const validDate = (v: unknown) => {if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false; const d = new Date(v+'T00:00:00.000Z'); return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10)===v;};
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const nonnegative = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const validTimestamp = (v: unknown) => typeof v === 'string' && Number.isFinite(Date.parse(v));
function validEntry(key: Collection, item: unknown): boolean {
  if (!object(item) || !string(item.id)) return false;
  switch (key) {
    case 'labs': {
      const measurements = item.measurements;
      return validDate(item.collectedAt) && string(item.pdfFileName) && object(measurements) && Object.values(measurements).some(Boolean) &&
        ['tsh','freeT4','freeT3','trab','tsi','tpo','selenium'].every(k => {
          const m = measurements[k];
          if (m === null) return true;
          if (!object(m) || !nonnegative(m.value) || !string(m.unit)) return false;
          const r = m.referenceRange;
          return r == null || (object(r) && (r.low === undefined || nonnegative(r.low)) && (r.high === undefined || nonnegative(r.high)) && !(typeof r.low === "number" && typeof r.high === "number" && r.low > r.high));
        });
    }
    case 'imaging': return string(item.name) && validDate(item.reportDate) && string(item.location) && typeof item.fileName === 'string' && item.fileUri === '' && optionalString(item.notes);
    case 'medications': {
      const s = item.schedule;
      if (!object(s)) return false;
      const times = Array.isArray(s.times) && s.times.length > 0 && s.times.every(t => typeof t === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t)) && new Set(s.times).size === s.times.length;
      const schedule = (s.type === 'daily' && times) || (s.type === 'weekly' && times && Array.isArray(s.days) && s.days.length > 0 && s.days.every(n => Number.isInteger(n) && n >= 0 && n <= 6)) || s.type === 'as-needed' || (s.type === 'custom' && string(s.instructions));
      return !!schedule && string(item.name) && positive(item.dose) && string(item.unit) && validDate(item.startDate) && typeof item.isActive === 'boolean' && typeof item.remindersEnabled === 'boolean' && (item.endDate === undefined || validDate(item.endDate)) && optionalString(item.notes);
    }
    case 'logs': return string(item.patientMedicationId) && validTimestamp(item.takenAt) && positive(item.dose) && string(item.unit) && (item.scheduledAt === undefined || validTimestamp(item.scheduledAt)) && optionalString(item.scheduledOccurrenceId) && optionalString(item.notes);
    case 'treatments': return string(item.name) && validDate(item.startDate) && ['ongoing','completed','discontinued'].includes(String(item.status)) && (item.endDate === undefined || validDate(item.endDate)) && (item.expectedEndDate === undefined || validDate(item.expectedEndDate));
    case 'notes': return string(item.patientTreatmentId) && validDate(item.date) && string(item.notes);
  }
}
export function validateHealth(value: unknown): HealthData {
  if (!object(value) || value.version !== 1) throw new Error('Invalid health data version.');
  for (const key of keys) {
    const entries = value[key];
    if (!Array.isArray(entries) || !entries.every(v => validEntry(key, v)) || new Set(entries.map(v => v.id)).size !== entries.length) throw new Error('Invalid health record data.');
  }
  const result = value as HealthData;
  const occurrenceIds = result.logs.flatMap(l => l.scheduledOccurrenceId ? [l.scheduledOccurrenceId] : []);
  if (new Set(occurrenceIds).size !== occurrenceIds.length || result.logs.some(l => !result.medications.some(m => m.id === l.patientMedicationId)) || result.notes.some(n => !result.treatments.some(t => t.id === n.patientTreatmentId))) throw new Error('Invalid linked health record.');
  return result;
}
export type Storage = { available: () => Promise<boolean>; read: (key: string) => Promise<string | null>; write: (key: string, value: string) => Promise<void>; remove: (key: string) => Promise<void> };
const CHUNK = 1500, MAX = 256;
export function createHealthRepository(storage: Storage) {
  const queues = new Map<string, Promise<unknown>>();
  const deleted = new Set<string>();
  function base(owner: string) { if (!owner || !owner.trim()) throw new Error('Sign in required.'); return 'ted.health.v1.' + Array.from(owner).map(c => c.codePointAt(0)!.toString(16).padStart(6,'0')).join(''); }
  async function available() { if (!await storage.available()) throw new Error('Protected device storage unavailable.'); }
  function serial<T>(owner: string, task: () => Promise<T>): Promise<T> {
    const prior = queues.get(owner) ?? Promise.resolve();
    const next = prior.catch(() => undefined).then(task);
    queues.set(owner, next);
    void next.finally(() => { if (queues.get(owner) === next) queues.delete(owner); }).catch(() => undefined);
    return next;
  }
  async function pointer(root: string) {
    const p = await storage.read(root + '.active');
    if (p !== null && p !== 'a' && p !== 'b') throw new Error('Invalid health storage pointer.');
    return p;
  }
  async function count(root: string) {
    const raw = await storage.read(root + '.count');
    if (raw === null) return 0;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1 || n > MAX || String(n) !== raw) throw new Error('Invalid health storage metadata.');
    return n;
  }
  async function clearSlot(root: string) {
    const n = await count(root);
    for (let i=0;i<n;i++) await storage.remove(root+'.'+i);
    await storage.remove(root+'.count');
  }
  async function read(root: string): Promise<HealthData> {
    const slot = await pointer(root);
    if (!slot) return emptyHealth();
    const prefix = root + '.' + slot;
    const n = await count(prefix);
    if (!n) throw new Error('Incomplete health record.');
    const parts: string[] = [];
    for (let i=0;i<n;i++) { const part = await storage.read(prefix+'.'+i); if (part === null) throw new Error('Incomplete health record.'); parts.push(part); }
    return validateHealth(JSON.parse(parts.join('')));
  }
  async function persist(root: string, value: HealthData, current: () => boolean) {
    validateHealth(value);
    const json = JSON.stringify(value).replace(/[^\x20-\x7e]/g, c => '\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
    const n = Math.ceil(json.length/CHUNK);
    if (n > MAX) throw new Error('Local health storage is full.');
    const old = await pointer(root), slot = old === 'a' ? 'b' : 'a', prefix = root+'.'+slot;
    await clearSlot(prefix);
    await storage.write(prefix+'.count',String(n));
    for (let i=0;i<n;i++) await storage.write(prefix+'.'+i,json.slice(i*CHUNK,(i+1)*CHUNK));
    if (!current()) { await clearSlot(prefix); throw new Error('Session changed.'); }
    await storage.write(root+'.active',slot);
    if (old) { try { await clearSlot(root+'.'+old); } catch { return false; } }
    return true;
  }
  return {
    load(owner: string) { return serial(owner, async () => { if (deleted.has(owner)) throw new Error('Account deleted.'); await available(); return read(base(owner)); }); },
    update(owner: string, change: (old: HealthData) => HealthData, current: () => boolean) {
      return serial(owner, async () => {
        const valid = () => !deleted.has(owner) && current();
        if (!valid()) throw new Error('Session changed.');
        await available(); const root = base(owner), old = await read(root);
        if (!valid()) throw new Error('Session changed.');
        const data = change(old);
        const cleaned = await persist(root, data, valid);
        return {data, cleaned};
      });
    },
    erase(owner: string) {
      deleted.add(owner);
      return serial(owner, async () => { await available(); const root = base(owner); const results = await Promise.allSettled([storage.remove(root+'.active'), clearSlot(root+'.a'), clearSlot(root+'.b')]); if (results.some(r=>r.status==='rejected')) throw new Error('Local health cleanup incomplete.'); });
    },
  };
}
let sequence = 0;
// Record IDs are local identifiers, not authentication secrets.
export function newHealthId(prefix: string) { return `${prefix}-${Date.now()}-${++sequence}-${Math.random().toString(36).slice(2)}`; }
