/* global test, expect */

const {
  treatmentCategories,
  treatmentDefinitions,
  treatmentTypeIds,
  deriveEffectiveTreatmentTypeResponse,
  getTreatmentDefinitionById,
} = require("../src/features/health/constants/treatments");

test("defines all 14 treatment types exactly once", () => {
  expect(treatmentTypeIds).toHaveLength(14);
  expect(new Set(treatmentTypeIds).size).toBe(14);
  expect(treatmentDefinitions).toHaveLength(14);
  expect(new Set(treatmentDefinitions.map((x) => x.id)).size).toBe(14);
});

test("assigns each treatment to one of the three approved categories", () => {
  expect(treatmentCategories).toEqual([
    "thyroid-gland-procedures",
    "thyroid-eye-disease-medical-management",
    "ted-reconstructive-surgeries",
  ]);

  const used = new Set(treatmentDefinitions.map((x) => x.category));

  expect([...used].sort()).toEqual([...treatmentCategories].sort());
});

test("maps treatment IDs to expected field structures", () => {
  const expected = {
    thyroidectomy: "event-date-notes",
    "radioactive-iodine": "event-date-notes",
    teprotumumab: "count-last-date-side-effects",
    veligrotug: "count-last-date-side-effects",
    satralizumab: "count-last-date-side-effects",
    "oral-steroids": "steroid-course",
    "iv-steroids": "steroid-course",
    "steroid-injections": "count-last-date-side-effects",
    "orbital-radiation": "start-end-side-effects",
    "orbital-decompression": "surgery-event",
    "strabismus-surgery": "surgery-event",
    "eyelid-retraction-repair": "surgery-event",
    tarsorrhaphy: "surgery-event",
    "other-eyelid-surgeries": "surgery-event",
  };

  for (const [id, fieldStructure] of Object.entries(expected)) {
    expect(getTreatmentDefinitionById(id).fieldStructure).toBe(fieldStructure);
  }
});

test("effective treatment response derives yes/no/unanswered correctly", () => {
  expect(
    deriveEffectiveTreatmentTypeResponse("thyroidectomy", undefined, 0),
  ).toMatchObject({ effectiveAnswer: "unanswered", source: "none" });

  expect(
    deriveEffectiveTreatmentTypeResponse(
      "thyroidectomy",
      {
        treatmentTypeId: "thyroidectomy",
        answer: "no",
        updatedOn: "2026-12-21",
      },
      0,
    ),
  ).toMatchObject({ effectiveAnswer: "no", source: "explicit" });

  expect(
    deriveEffectiveTreatmentTypeResponse(
      "thyroidectomy",
      {
        treatmentTypeId: "thyroidectomy",
        answer: "no",
        updatedOn: "2026-12-21",
      },
      2,
    ),
  ).toMatchObject({
    effectiveAnswer: "yes",
    source: "historical",
    explicitAnswer: "no",
  });
});

test("throws for unknown treatment IDs", () => {
  expect(() => getTreatmentDefinitionById("unknown-treatment-id")).toThrow(
    "Unknown treatment type ID",
  );
});
