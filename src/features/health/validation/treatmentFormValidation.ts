import {
  getTreatmentDefinitionById,
  type CalendarDate,
  type HistoricalTreatmentRecordDraft,
  type TreatmentTypeId,
} from "@/features/health/constants/treatments";

export type TreatmentValidationIssue = {
  field: string;
  message: string;
};

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function isValidCalendarDate(value: string): boolean {
  if (!datePattern.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);

  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function isNonEmpty(value: string | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function pushDateIssue(
  issues: TreatmentValidationIssue[],
  field: string,
  value: string | undefined,
): void {
  if (value === undefined) {
    return;
  }

  if (!isValidCalendarDate(value)) {
    issues.push({
      field,
      message: `${field} must be a valid calendar date (YYYY-MM-DD).`,
    });
  }
}

function validateCount(
  issues: TreatmentValidationIssue[],
  field: string,
  value: number | undefined,
): void {
  if (value === undefined) {
    return;
  }

  if (!Number.isInteger(value) || value < 0) {
    issues.push({
      field,
      message: `${field} must be an integer greater than or equal to 0.`,
    });
  }
}

function validateDose(
  issues: TreatmentValidationIssue[],
  field: string,
  value: number | undefined,
  allowZero: boolean,
): void {
  if (value === undefined) {
    return;
  }

  if (!Number.isFinite(value)) {
    issues.push({ field, message: `${field} must be a finite number.` });
    return;
  }

  if ((!allowZero && value <= 0) || (allowZero && value < 0)) {
    const qualifier = allowZero
      ? "greater than or equal to 0"
      : "greater than 0";

    issues.push({
      field,
      message: `${field} must be ${qualifier}.`,
    });
  }
}

function assertAllowedFields(
  treatmentTypeId: TreatmentTypeId,
  draft: HistoricalTreatmentRecordDraft,
  issues: TreatmentValidationIssue[],
): void {
  const definition = getTreatmentDefinitionById(treatmentTypeId);

  const allowedByStructure: Record<string, Set<string>> = {
    "event-date-notes": new Set(["startedOn", "notes"]),
    "count-last-date-side-effects": new Set([
      "treatmentsCompleted",
      "lastTreatmentOn",
      "sideEffectNotes",
    ]),
    "steroid-course": new Set([
      "treatmentWeek",
      "startingDose",
      "currentDose",
      "doseUnit",
      "sideEffectNotes",
    ]),
    "start-end-side-effects": new Set([
      "startedOn",
      "endedOn",
      "sideEffectNotes",
    ]),
    "surgery-event": new Set([
      "startedOn",
      "surgeonName",
      "otherSurgeryName",
      "notes",
    ]),
  };

  const optionalFields = [
    "startedOn",
    "endedOn",
    "lastTreatmentOn",
    "treatmentsCompleted",
    "treatmentWeek",
    "startingDose",
    "currentDose",
    "doseUnit",
    "surgeonName",
    "otherSurgeryName",
    "notes",
    "sideEffectNotes",
  ] as const;

  const allowed = allowedByStructure[definition.fieldStructure];

  for (const field of optionalFields) {
    const value = draft[field];

    if (value === undefined) {
      continue;
    }

    if (!allowed.has(field)) {
      issues.push({
        field,
        message: `${field} is not compatible with ${definition.name}.`,
      });
    }
  }

  if (
    draft.otherSurgeryName !== undefined &&
    treatmentTypeId !== "other-eyelid-surgeries"
  ) {
    issues.push({
      field: "otherSurgeryName",
      message: "otherSurgeryName is allowed only for Other Eyelid Surgeries.",
    });
  }
}

function compareDates(
  issues: TreatmentValidationIssue[],
  leftField: string,
  leftDate: CalendarDate | undefined,
  rightField: string,
  rightDate: CalendarDate | undefined,
): void {
  if (!leftDate || !rightDate) {
    return;
  }

  if (leftDate > rightDate) {
    issues.push({
      field: rightField,
      message: `${rightField} cannot be earlier than ${leftField}.`,
    });
  }
}

export function validateHistoricalTreatmentRecordDraft(
  draft: HistoricalTreatmentRecordDraft,
): TreatmentValidationIssue[] {
  const issues: TreatmentValidationIssue[] = [];

  if (!draft.treatmentTypeId) {
    issues.push({
      field: "treatmentTypeId",
      message: "treatmentTypeId is required.",
    });
    return issues;
  }

  if (!draft.status) {
    issues.push({
      field: "status",
      message: "status is required.",
    });
  }

  assertAllowedFields(draft.treatmentTypeId, draft, issues);

  pushDateIssue(issues, "startedOn", draft.startedOn);
  pushDateIssue(issues, "endedOn", draft.endedOn);
  pushDateIssue(issues, "lastTreatmentOn", draft.lastTreatmentOn);

  compareDates(issues, "startedOn", draft.startedOn, "endedOn", draft.endedOn);
  compareDates(
    issues,
    "startedOn",
    draft.startedOn,
    "lastTreatmentOn",
    draft.lastTreatmentOn,
  );

  validateCount(issues, "treatmentsCompleted", draft.treatmentsCompleted);
  validateCount(issues, "treatmentWeek", draft.treatmentWeek);

  validateDose(issues, "startingDose", draft.startingDose, false);
  validateDose(issues, "currentDose", draft.currentDose, true);

  if (
    (draft.startingDose !== undefined || draft.currentDose !== undefined) &&
    !isNonEmpty(draft.doseUnit)
  ) {
    issues.push({
      field: "doseUnit",
      message: "doseUnit is required when dose fields are provided.",
    });
  }

  return issues;
}
