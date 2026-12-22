/* global test, expect */

const {
  validateHistoricalTreatmentRecordDraft,
} = require("../src/features/health/validation/treatmentFormValidation");

test("accepts incomplete but structurally valid thyroid procedure record", () => {
  const issues = validateHistoricalTreatmentRecordDraft({
    treatmentTypeId: "thyroidectomy",
    status: "completed",
    notes: "Patient recalls prior surgery date approximately.",
  });

  expect(issues).toEqual([]);
});

test("requires treatmentTypeId before other validation", () => {
  const issues = validateHistoricalTreatmentRecordDraft({
    status: "ongoing",
    notes: "Missing treatment type id",
  });

  expect(issues).toEqual([
    expect.objectContaining({ field: "treatmentTypeId" }),
  ]);
});

test("flags missing status while still validating other fields", () => {
  const issues = validateHistoricalTreatmentRecordDraft({
    treatmentTypeId: "orbital-radiation",
    startedOn: "2026-03-10",
    endedOn: "2026-03-01",
  });

  expect(issues).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ field: "status" }),
      expect.objectContaining({ field: "endedOn" }),
    ]),
  );
});

test("rejects lastTreatmentOn earlier than startedOn", () => {
  const issues = validateHistoricalTreatmentRecordDraft({
    treatmentTypeId: "steroid-injections",
    status: "completed",
    lastTreatmentOn: "2026-01-01",
    startedOn: "2026-02-01",
  });

  expect(issues).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ field: "lastTreatmentOn" }),
      expect.objectContaining({ field: "startedOn" }),
    ]),
  );
});

test("accepts chronological date ordering when all dates are valid", () => {
  const issues = validateHistoricalTreatmentRecordDraft({
    treatmentTypeId: "orbital-radiation",
    status: "completed",
    startedOn: "2026-01-01",
    endedOn: "2026-01-20",
    sideEffectNotes: "Temporary dry eyes",
  });

  expect(issues).toEqual([]);
});

test("rejects invalid calendar dates", () => {
  const issues = validateHistoricalTreatmentRecordDraft({
    treatmentTypeId: "orbital-radiation",
    status: "ongoing",
    startedOn: "2026-02-30",
  });

  expect(issues).toEqual(
    expect.arrayContaining([expect.objectContaining({ field: "startedOn" })]),
  );
});

test("rejects malformed date format before calendar parsing", () => {
  const issues = validateHistoricalTreatmentRecordDraft({
    treatmentTypeId: "orbital-radiation",
    status: "ongoing",
    startedOn: "2026/12/01",
  });

  expect(issues).toEqual(
    expect.arrayContaining([expect.objectContaining({ field: "startedOn" })]),
  );
});

test("rejects incompatible fields for treatment structure", () => {
  const issues = validateHistoricalTreatmentRecordDraft({
    treatmentTypeId: "orbital-decompression",
    status: "completed",
    treatmentsCompleted: 3,
  });

  expect(issues).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ field: "treatmentsCompleted" }),
    ]),
  );
});

test("rejects endedOn for event-date-notes even when status is completed", () => {
  const issues = validateHistoricalTreatmentRecordDraft({
    treatmentTypeId: "radioactive-iodine",
    status: "completed",
    startedOn: "2026-01-01",
    endedOn: "2026-01-02",
  });

  expect(issues).toEqual(
    expect.arrayContaining([expect.objectContaining({ field: "endedOn" })]),
  );
});

test("rejects otherSurgeryName for non-other surgery types", () => {
  const issues = validateHistoricalTreatmentRecordDraft({
    treatmentTypeId: "strabismus-surgery",
    status: "completed",
    startedOn: "2026-01-01",
    otherSurgeryName: "Canthoplasty",
  });

  expect(issues).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ field: "otherSurgeryName" }),
    ]),
  );
});

test("validates numeric counts and week fields", () => {
  const issues = validateHistoricalTreatmentRecordDraft({
    treatmentTypeId: "oral-steroids",
    status: "ongoing",
    treatmentWeek: -1,
    startingDose: 20,
    currentDose: 10,
    doseUnit: "mg",
  });

  expect(issues).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ field: "treatmentWeek" }),
    ]),
  );
});

test("allows currentDose zero regardless of treatment status", () => {
  const issues = validateHistoricalTreatmentRecordDraft({
    treatmentTypeId: "iv-steroids",
    status: "ongoing",
    treatmentWeek: 6,
    startingDose: 60,
    currentDose: 0,
    doseUnit: "mg",
  });

  expect(issues).toEqual([]);
});

test("requires doseUnit when dose values are provided", () => {
  const issues = validateHistoricalTreatmentRecordDraft({
    treatmentTypeId: "iv-steroids",
    status: "ongoing",
    startingDose: 50,
  });

  expect(issues).toEqual(
    expect.arrayContaining([expect.objectContaining({ field: "doseUnit" })]),
  );
});

test("allows missing dose information entirely", () => {
  const issues = validateHistoricalTreatmentRecordDraft({
    treatmentTypeId: "iv-steroids",
    status: "ongoing",
    sideEffectNotes: "No dosage details remembered",
  });

  expect(issues).toEqual([]);
});

test("rejects negative currentDose and blank doseUnit", () => {
  const issues = validateHistoricalTreatmentRecordDraft({
    treatmentTypeId: "oral-steroids",
    status: "ongoing",
    startingDose: 30,
    currentDose: -1,
    doseUnit: "   ",
  });

  expect(issues).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ field: "currentDose" }),
      expect.objectContaining({ field: "doseUnit" }),
    ]),
  );
});

test("rejects startingDose zero and non-finite doses", () => {
  const zeroStartingDoseIssues = validateHistoricalTreatmentRecordDraft({
    treatmentTypeId: "iv-steroids",
    status: "ongoing",
    startingDose: 0,
    currentDose: 2,
    doseUnit: "mg",
  });

  expect(zeroStartingDoseIssues).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ field: "startingDose" }),
    ]),
  );

  const nonFiniteIssues = validateHistoricalTreatmentRecordDraft({
    treatmentTypeId: "iv-steroids",
    status: "ongoing",
    startingDose: Number.POSITIVE_INFINITY,
    currentDose: Number.NaN,
    doseUnit: "mg",
  });

  expect(nonFiniteIssues).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ field: "startingDose" }),
      expect.objectContaining({ field: "currentDose" }),
    ]),
  );
});
