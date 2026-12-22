import type {
  HistoricalTreatmentNote,
  HistoricalTreatmentRecord,
  TreatmentTypeResponse,
} from "@/features/health/constants/treatments";

function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDays(base: Date, delta: number): Date {
  const next = new Date(base);
  next.setDate(next.getDate() + delta);
  return next;
}

const now = new Date();
const threeWeeksAgo = toLocalDateKey(addDays(now, -21));
const twoMonthsAgo = toLocalDateKey(addDays(now, -60));
const threeMonthsAgo = toLocalDateKey(addDays(now, -90));
const fourMonthsAgo = toLocalDateKey(addDays(now, -120));
const sixMonthsAgo = toLocalDateKey(addDays(now, -180));
const eightMonthsAgo = toLocalDateKey(addDays(now, -240));
const tenMonthsAgo = toLocalDateKey(addDays(now, -300));
const oneYearAgo = toLocalDateKey(addDays(now, -365));

export const mockPatientTreatments: HistoricalTreatmentRecord[] = [
  {
    id: "pt-tepezza-current",
    treatmentTypeId: "teprotumumab",
    startedOn: threeWeeksAgo,
    sideEffectNotes: "Temporary muscle cramps after infusion days.",
    status: "ongoing",
  },
  {
    id: "pt-oral-steroids-current",
    treatmentTypeId: "oral-steroids",
    treatmentWeek: 3,
    startingDose: 40,
    currentDose: 20,
    doseUnit: "mg",
    sideEffectNotes: "Insomnia during tapering weeks.",
    status: "ongoing",
  },
  {
    id: "pt-iv-steroids-completed",
    treatmentTypeId: "iv-steroids",
    treatmentWeek: 12,
    startingDose: 500,
    currentDose: 0,
    doseUnit: "mg",
    sideEffectNotes: "Jittery feelings after infusions.",
    status: "completed",
    startedOn: fourMonthsAgo,
    endedOn: threeMonthsAgo,
  },
  {
    id: "pt-radioactive-iodine-discontinued",
    treatmentTypeId: "radioactive-iodine",
    startedOn: tenMonthsAgo,
    endedOn: eightMonthsAgo,
    notes: "Stopped after discussing side effects with care team.",
    status: "discontinued",
  },
  {
    id: "pt-tepezza-old-course",
    treatmentTypeId: "teprotumumab",
    treatmentsCompleted: 8,
    lastTreatmentOn: sixMonthsAgo,
    sideEffectNotes: "Eye dryness persisted after course completion.",
    status: "completed",
    startedOn: oneYearAgo,
    endedOn: sixMonthsAgo,
  },
  {
    id: "pt-orbital-radiation-completed",
    treatmentTypeId: "orbital-radiation",
    startedOn: twoMonthsAgo,
    endedOn: threeWeeksAgo,
    sideEffectNotes: "Dry eye symptoms tapered after completion.",
    status: "completed",
  },
  {
    id: "pt-eyelid-surgery-ongoing",
    treatmentTypeId: "other-eyelid-surgeries",
    startedOn: oneYearAgo,
    surgeonName: "Dr. Synthetic",
    otherSurgeryName: "Occupational vision therapy",
    notes: "Follow-up visits scheduled biweekly.",
    status: "ongoing",
  },
];

export const mockTreatmentNotes: HistoricalTreatmentNote[] = [
  {
    id: "note-tepezza-current-1",
    patientTreatmentRecordId: "pt-tepezza-current",
    notedOn: toLocalDateKey(addDays(now, -16)),
    kind: "side-effect",
    text: "Mild pressure sensation around the eyes after infusion day.",
  },
  {
    id: "note-tepezza-current-2",
    patientTreatmentRecordId: "pt-tepezza-current",
    notedOn: toLocalDateKey(addDays(now, -10)),
    kind: "side-effect",
    text: "Noticed occasional muscle cramps in the evening.",
  },
  {
    id: "note-oral-current-1",
    patientTreatmentRecordId: "pt-oral-steroids-current",
    notedOn: toLocalDateKey(addDays(now, -2)),
    kind: "side-effect",
    text: "Difficulty sleeping on the first two nights.",
  },
  {
    id: "note-iv-completed-1",
    patientTreatmentRecordId: "pt-iv-steroids-completed",
    notedOn: toLocalDateKey(addDays(now, -110)),
    kind: "side-effect",
    text: "Felt jittery after treatment sessions.",
  },
  {
    id: "note-iv-completed-2",
    patientTreatmentRecordId: "pt-iv-steroids-completed",
    notedOn: toLocalDateKey(addDays(now, -95)),
    kind: "general",
    text: "Symptoms settled a few days after the final session.",
  },
  {
    id: "note-radioactive-discontinued-1",
    patientTreatmentRecordId: "pt-radioactive-iodine-discontinued",
    notedOn: toLocalDateKey(addDays(now, -220)),
    kind: "general",
    text: "Stopped after discussing side effects with care team.",
  },
  {
    id: "note-tepezza-old-course-post-end",
    patientTreatmentRecordId: "pt-tepezza-old-course",
    notedOn: toLocalDateKey(addDays(now, -170)),
    kind: "side-effect",
    text: "Eye dryness continued for a few weeks after treatment ended.",
  },
  {
    id: "note-eyelid-surgery-general-1",
    patientTreatmentRecordId: "pt-eyelid-surgery-ongoing",
    notedOn: toLocalDateKey(addDays(now, -8)),
    kind: "general",
    text: "Vision therapy visits remain stable and well tolerated.",
  },
];

export const mockTreatmentTypeResponses: TreatmentTypeResponse[] = [
  {
    treatmentTypeId: "teprotumumab",
    answer: "yes",
    updatedOn: threeWeeksAgo,
  },
  {
    treatmentTypeId: "orbital-radiation",
    answer: "no",
    updatedOn: eightMonthsAgo,
  },
];
