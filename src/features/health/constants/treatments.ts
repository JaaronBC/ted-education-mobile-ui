export const treatmentCategories = [
  "thyroid-gland-procedures",
  "thyroid-eye-disease-medical-management",
  "ted-reconstructive-surgeries",
] as const;

export type TreatmentCategory = (typeof treatmentCategories)[number];

export const treatmentFieldStructures = [
  "event-date-notes",
  "count-last-date-side-effects",
  "steroid-course",
  "start-end-side-effects",
  "surgery-event",
] as const;

export type TreatmentFieldStructure = (typeof treatmentFieldStructures)[number];

export type TreatmentDefinition = {
  id: string;
  name: string;
  category: TreatmentCategory;
  fieldStructure: TreatmentFieldStructure;
};

export const treatmentTypeIds = [
  "thyroidectomy",
  "radioactive-iodine",
  "teprotumumab",
  "veligrotug",
  "satralizumab",
  "oral-steroids",
  "iv-steroids",
  "steroid-injections",
  "orbital-radiation",
  "orbital-decompression",
  "strabismus-surgery",
  "eyelid-retraction-repair",
  "tarsorrhaphy",
  "other-eyelid-surgeries",
] as const;

export type TreatmentTypeId = (typeof treatmentTypeIds)[number];

export type TreatmentStatus = "ongoing" | "completed" | "discontinued";

export type CalendarDate = string;

export type PatientTreatment = {
  id: string;
  treatmentId?: string;
  name: string;
  startDate: string;
  endDate?: string;
  expectedEndDate?: string;
  status: TreatmentStatus;
};

export type TreatmentNote = {
  id: string;
  patientTreatmentId: string;
  date: string;
  notes: string;
};

export type TreatmentNoteKind = "general" | "side-effect";

export type HistoricalTreatmentRecord = {
  id: string;
  treatmentTypeId: TreatmentTypeId;
  status: TreatmentStatus;
  startedOn?: CalendarDate;
  endedOn?: CalendarDate;
  lastTreatmentOn?: CalendarDate;
  treatmentsCompleted?: number;
  treatmentWeek?: number;
  startingDose?: number;
  currentDose?: number;
  doseUnit?: string;
  surgeonName?: string;
  otherSurgeryName?: string;
  notes?: string;
  sideEffectNotes?: string;
};

export type HistoricalTreatmentRecordDraft = Omit<
  HistoricalTreatmentRecord,
  "id"
>;

export type HistoricalTreatmentNote = {
  id: string;
  patientTreatmentRecordId: string;
  notedOn: CalendarDate;
  kind: TreatmentNoteKind;
  text: string;
};

export type TreatmentResponseAnswer = "yes" | "no";

export type TreatmentTypeResponse = {
  treatmentTypeId: TreatmentTypeId;
  answer: TreatmentResponseAnswer;
  updatedOn: CalendarDate;
};

export type EffectiveTreatmentResponseAnswer = "yes" | "no" | "unanswered";

export type EffectiveTreatmentTypeResponse = {
  treatmentTypeId: TreatmentTypeId;
  effectiveAnswer: EffectiveTreatmentResponseAnswer;
  source: "explicit" | "historical" | "none";
  explicitAnswer?: TreatmentResponseAnswer;
  historicalRecordCount: number;
};

export const treatmentDefinitions: TreatmentDefinition[] = [
  {
    id: "thyroidectomy",
    name: "Thyroidectomy",
    category: "thyroid-gland-procedures",
    fieldStructure: "event-date-notes",
  },
  {
    id: "radioactive-iodine",
    name: "Radioactive Iodine",
    category: "thyroid-gland-procedures",
    fieldStructure: "event-date-notes",
  },
  {
    id: "teprotumumab",
    name: "Teprotumumab (Tepezza)",
    category: "thyroid-eye-disease-medical-management",
    fieldStructure: "count-last-date-side-effects",
  },
  {
    id: "veligrotug",
    name: "Veligrotug (Lumvoa)",
    category: "thyroid-eye-disease-medical-management",
    fieldStructure: "count-last-date-side-effects",
  },
  {
    id: "satralizumab",
    name: "Satralizumab (Enspryng)",
    category: "thyroid-eye-disease-medical-management",
    fieldStructure: "count-last-date-side-effects",
  },
  {
    id: "oral-steroids",
    name: "Oral steroids",
    category: "thyroid-eye-disease-medical-management",
    fieldStructure: "steroid-course",
  },
  {
    id: "iv-steroids",
    name: "IV Steroids",
    category: "thyroid-eye-disease-medical-management",
    fieldStructure: "steroid-course",
  },
  {
    id: "steroid-injections",
    name: "Steroid Injections",
    category: "thyroid-eye-disease-medical-management",
    fieldStructure: "count-last-date-side-effects",
  },
  {
    id: "orbital-radiation",
    name: "Orbital Radiation",
    category: "thyroid-eye-disease-medical-management",
    fieldStructure: "start-end-side-effects",
  },
  {
    id: "orbital-decompression",
    name: "Orbital Decompression",
    category: "ted-reconstructive-surgeries",
    fieldStructure: "surgery-event",
  },
  {
    id: "strabismus-surgery",
    name: "Strabismus Surgery",
    category: "ted-reconstructive-surgeries",
    fieldStructure: "surgery-event",
  },
  {
    id: "eyelid-retraction-repair",
    name: "Eyelid Retraction Repair",
    category: "ted-reconstructive-surgeries",
    fieldStructure: "surgery-event",
  },
  {
    id: "tarsorrhaphy",
    name: "Tarsorrhaphy",
    category: "ted-reconstructive-surgeries",
    fieldStructure: "surgery-event",
  },
  {
    id: "other-eyelid-surgeries",
    name: "Other Eyelid Surgeries",
    category: "ted-reconstructive-surgeries",
    fieldStructure: "surgery-event",
  },
];

const treatmentDefinitionById = new Map(
  treatmentDefinitions.map((definition) => [definition.id, definition]),
);

export function getTreatmentDefinitionById(
  treatmentTypeId: TreatmentTypeId,
): TreatmentDefinition {
  const found = treatmentDefinitionById.get(treatmentTypeId);

  if (!found) {
    throw new Error(`Unknown treatment type ID: ${treatmentTypeId}`);
  }

  return found;
}

export function deriveEffectiveTreatmentTypeResponse(
  treatmentTypeId: TreatmentTypeId,
  explicitResponse: TreatmentTypeResponse | undefined,
  historicalRecordCount: number,
): EffectiveTreatmentTypeResponse {
  if (historicalRecordCount > 0) {
    return {
      treatmentTypeId,
      effectiveAnswer: "yes",
      source: "historical",
      explicitAnswer: explicitResponse?.answer,
      historicalRecordCount,
    };
  }

  if (explicitResponse) {
    return {
      treatmentTypeId,
      effectiveAnswer: explicitResponse.answer,
      source: "explicit",
      explicitAnswer: explicitResponse.answer,
      historicalRecordCount,
    };
  }

  return {
    treatmentTypeId,
    effectiveAnswer: "unanswered",
    source: "none",
    historicalRecordCount,
  };
}

export const treatmentStatusOptions: { id: TreatmentStatus; label: string }[] =
  [
    { id: "ongoing", label: "Ongoing" },
    { id: "completed", label: "Completed" },
    { id: "discontinued", label: "Discontinued" },
  ];

export function getTreatmentStatusLabel(status: TreatmentStatus): string {
  const found = treatmentStatusOptions.find((option) => option.id === status);
  return found ? found.label : status;
}
