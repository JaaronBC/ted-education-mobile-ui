import {
  deriveEffectiveTreatmentTypeResponse,
  type CalendarDate,
  type HistoricalTreatmentNote,
  type HistoricalTreatmentRecord,
  type TreatmentResponseAnswer,
  type TreatmentStatus,
  type TreatmentTypeId,
  type TreatmentTypeResponse,
} from "@/features/health/constants/treatments";
import type { HealthData } from "@/features/health/storage/healthRepository";
import { validateHistoricalTreatmentRecordDraft } from "@/features/health/validation/treatmentFormValidation";

type MutableHistoricalRecordPatch = {
  status?: TreatmentStatus;
  startedOn?: CalendarDate | null;
  endedOn?: CalendarDate | null;
  lastTreatmentOn?: CalendarDate | null;
  treatmentsCompleted?: number | null;
  treatmentWeek?: number | null;
  startingDose?: number | null;
  currentDose?: number | null;
  doseUnit?: string | null;
  surgeonName?: string | null;
  otherSurgeryName?: string | null;
  notes?: string | null;
  sideEffectNotes?: string | null;
};

type MutableTreatmentNotePatch = {
  notedOn?: CalendarDate;
  kind?: "general" | "side-effect";
  text?: string;
};

function assertCalendarDate(value: string, field: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`${field} must be a valid calendar date (YYYY-MM-DD).`);
  }
}

function nextHistoricalCount(
  state: HealthData,
  treatmentTypeId: TreatmentTypeId,
): number {
  return state.treatments.filter(
    (record) => record.treatmentTypeId === treatmentTypeId,
  ).length;
}

function findResponseIndex(
  state: HealthData,
  treatmentTypeId: TreatmentTypeId,
): number {
  return state.treatmentTypeResponses.findIndex(
    (response) => response.treatmentTypeId === treatmentTypeId,
  );
}

function assertUniqueRecordId(state: HealthData, id: string): void {
  if (state.treatments.some((record) => record.id === id)) {
    throw new Error("Duplicate treatment record ID.");
  }
}

function assertUniqueNoteId(state: HealthData, id: string): void {
  if (state.notes.some((note) => note.id === id)) {
    throw new Error("Duplicate treatment note ID.");
  }
}

function assertRecordExists(
  state: HealthData,
  recordId: string,
): HistoricalTreatmentRecord {
  const found = state.treatments.find((record) => record.id === recordId);

  if (!found) {
    throw new Error("Treatment record not found.");
  }

  return found;
}

function validateHistoricalRecord(record: HistoricalTreatmentRecord): void {
  const issues = validateHistoricalTreatmentRecordDraft({
    treatmentTypeId: record.treatmentTypeId,
    status: record.status,
    startedOn: record.startedOn,
    endedOn: record.endedOn,
    lastTreatmentOn: record.lastTreatmentOn,
    treatmentsCompleted: record.treatmentsCompleted,
    treatmentWeek: record.treatmentWeek,
    startingDose: record.startingDose,
    currentDose: record.currentDose,
    doseUnit: record.doseUnit,
    surgeonName: record.surgeonName,
    otherSurgeryName: record.otherSurgeryName,
    notes: record.notes,
    sideEffectNotes: record.sideEffectNotes,
  });

  if (issues.length > 0) {
    throw new Error(issues[0].message);
  }
}

function applyRecordPatch(
  record: HistoricalTreatmentRecord,
  patch: MutableHistoricalRecordPatch,
): HistoricalTreatmentRecord {
  return {
    ...record,
    status: patch.status ?? record.status,
    startedOn:
      patch.startedOn === null
        ? undefined
        : (patch.startedOn ?? record.startedOn),
    endedOn:
      patch.endedOn === null ? undefined : (patch.endedOn ?? record.endedOn),
    lastTreatmentOn:
      patch.lastTreatmentOn === null
        ? undefined
        : (patch.lastTreatmentOn ?? record.lastTreatmentOn),
    treatmentsCompleted:
      patch.treatmentsCompleted === null
        ? undefined
        : (patch.treatmentsCompleted ?? record.treatmentsCompleted),
    treatmentWeek:
      patch.treatmentWeek === null
        ? undefined
        : (patch.treatmentWeek ?? record.treatmentWeek),
    startingDose:
      patch.startingDose === null
        ? undefined
        : (patch.startingDose ?? record.startingDose),
    currentDose:
      patch.currentDose === null
        ? undefined
        : (patch.currentDose ?? record.currentDose),
    doseUnit:
      patch.doseUnit === null ? undefined : (patch.doseUnit ?? record.doseUnit),
    surgeonName:
      patch.surgeonName === null
        ? undefined
        : (patch.surgeonName ?? record.surgeonName),
    otherSurgeryName:
      patch.otherSurgeryName === null
        ? undefined
        : (patch.otherSurgeryName ?? record.otherSurgeryName),
    notes: patch.notes === null ? undefined : (patch.notes ?? record.notes),
    sideEffectNotes:
      patch.sideEffectNotes === null
        ? undefined
        : (patch.sideEffectNotes ?? record.sideEffectNotes),
  };
}

export function setExplicitTreatmentResponse(
  state: HealthData,
  input: {
    treatmentTypeId: TreatmentTypeId;
    answer: TreatmentResponseAnswer;
    updatedOn: CalendarDate;
  },
): HealthData {
  assertCalendarDate(input.updatedOn, "updatedOn");

  const recordCount = nextHistoricalCount(state, input.treatmentTypeId);
  const effective = deriveEffectiveTreatmentTypeResponse(
    input.treatmentTypeId,
    {
      treatmentTypeId: input.treatmentTypeId,
      answer: input.answer,
      updatedOn: input.updatedOn,
    },
    recordCount,
  );

  if (input.answer === "no" && effective.effectiveAnswer === "yes") {
    throw new Error(
      "Cannot set treatment response to no while historical records exist.",
    );
  }

  const response: TreatmentTypeResponse = {
    treatmentTypeId: input.treatmentTypeId,
    answer: input.answer,
    updatedOn: input.updatedOn,
  };

  const index = findResponseIndex(state, input.treatmentTypeId);
  if (index < 0) {
    return {
      ...state,
      treatmentTypeResponses: [response, ...state.treatmentTypeResponses],
    };
  }

  const next = [...state.treatmentTypeResponses];
  next[index] = response;
  return {
    ...state,
    treatmentTypeResponses: next,
  };
}

export function clearExplicitTreatmentResponse(
  state: HealthData,
  treatmentTypeId: TreatmentTypeId,
): HealthData {
  return {
    ...state,
    treatmentTypeResponses: state.treatmentTypeResponses.filter(
      (response) => response.treatmentTypeId !== treatmentTypeId,
    ),
  };
}

export function createHistoricalTreatmentRecord(
  state: HealthData,
  input: {
    record: HistoricalTreatmentRecord;
    confirmedNoToYesTransition: boolean;
    responseUpdatedOn: CalendarDate;
  },
): HealthData {
  validateHistoricalRecord(input.record);
  assertCalendarDate(input.responseUpdatedOn, "responseUpdatedOn");
  assertUniqueRecordId(state, input.record.id);

  const responseIndex = findResponseIndex(state, input.record.treatmentTypeId);
  const existingResponse =
    responseIndex >= 0
      ? state.treatmentTypeResponses[responseIndex]
      : undefined;

  if (existingResponse?.answer === "no" && !input.confirmedNoToYesTransition) {
    throw new Error(
      "Confirmation required to create a record after an explicit no response.",
    );
  }

  let nextResponses = state.treatmentTypeResponses;
  if (existingResponse?.answer === "no" && input.confirmedNoToYesTransition) {
    nextResponses = [...state.treatmentTypeResponses];
    nextResponses[responseIndex] = {
      treatmentTypeId: input.record.treatmentTypeId,
      answer: "yes",
      updatedOn: input.responseUpdatedOn,
    };
  }

  return {
    ...state,
    treatmentTypeResponses: nextResponses,
    treatments: [input.record, ...state.treatments],
  };
}

export function updateHistoricalTreatmentRecord(
  state: HealthData,
  input: {
    recordId: string;
    patch: MutableHistoricalRecordPatch;
  },
): HealthData {
  const existing = assertRecordExists(state, input.recordId);
  const merged = applyRecordPatch(existing, input.patch);

  validateHistoricalRecord(merged);

  return {
    ...state,
    treatments: state.treatments.map((record) =>
      record.id === input.recordId ? merged : record,
    ),
  };
}

export function deleteTreatmentRecord(
  state: HealthData,
  recordId: string,
): HealthData {
  const exists = state.treatments.some((record) => record.id === recordId);
  if (!exists) {
    throw new Error("Treatment record not found.");
  }

  return {
    ...state,
    treatments: state.treatments.filter((record) => record.id !== recordId),
    notes: state.notes.filter(
      (note) => note.patientTreatmentRecordId !== recordId,
    ),
  };
}

export function createTreatmentNote(
  state: HealthData,
  note: HistoricalTreatmentNote,
): HealthData {
  assertUniqueNoteId(state, note.id);
  assertCalendarDate(note.notedOn, "notedOn");
  if (
    !state.treatments.some(
      (record) => record.id === note.patientTreatmentRecordId,
    )
  ) {
    throw new Error("Treatment note parent record is missing.");
  }

  return {
    ...state,
    notes: [note, ...state.notes],
  };
}

export function updateTreatmentNote(
  state: HealthData,
  input: {
    noteId: string;
    patch: MutableTreatmentNotePatch;
  },
): HealthData {
  const note = state.notes.find((item) => item.id === input.noteId);
  if (!note) {
    throw new Error("Treatment note not found.");
  }

  const merged: HistoricalTreatmentNote = {
    ...note,
    notedOn: input.patch.notedOn ?? note.notedOn,
    kind: input.patch.kind ?? note.kind,
    text: input.patch.text ?? note.text,
  };

  assertCalendarDate(merged.notedOn, "notedOn");

  return {
    ...state,
    notes: state.notes.map((item) =>
      item.id === input.noteId ? merged : item,
    ),
  };
}

export function deleteTreatmentNote(
  state: HealthData,
  noteId: string,
): HealthData {
  const exists = state.notes.some((note) => note.id === noteId);
  if (!exists) {
    throw new Error("Treatment note not found.");
  }

  return {
    ...state,
    notes: state.notes.filter((note) => note.id !== noteId),
  };
}
