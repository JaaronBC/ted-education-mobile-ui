jest.mock("../src/i18n/LanguageContext", () => ({
  useLanguage: () => ({
    language: "en",
    t: (value) => value,
    tr: (value) => value,
  }),
}));
jest.mock("../src/contexts/AccessibilityContext", () => ({
  useAccessibility: () => ({
    fontScale: 1,
    highContrast: false,
    reduceMotion: false,
  }),
}));

const React = require("react");
const { render, fireEvent } = require("@testing-library/react-native");
const {
  labMeasurementDefinitions,
} = require("../src/features/health/constants/lab-measurements");
const LabResultRow =
  require("../src/features/health/components/labs/lab-result-row").default;
const LabMeasurementSelector =
  require("../src/features/health/components/labs/lab-measurement-selector").default;
const LabReviewModal =
  require("../src/features/health/components/labs/lab-review-modal").default;
const MedicationHistory =
  require("../src/features/health/components/medications/medication-history").default;
const TreatmentDetails =
  require("../src/features/health/components/treatments/treatment-details-modal").default;
const TreatmentCard =
  require("../src/features/health/components/treatments/treatment-card").default;
const TreatmentNoteModal =
  require("../src/features/health/components/treatments/treatment-note-modal").default;
const TreatmentFormModal =
  require("../src/features/health/components/treatments/treatment-form-modal").default;
const TreatmentSelector =
  require("../src/features/health/components/treatments/treatment-selector").default;
const {
  buildValidatedLabReport,
  createReviewFormFromDraft,
} = require("../src/features/health/components/labs/lab-review-form");
const {
  getScheduledOccurrencesForDate,
} = require("../src/features/health/utils/medication-schedule");

async function mount(Component, props) {
  return render(React.createElement(Component, props));
}

test("lab row reports absent measurements and forwards selection", async () => {
  const onPress = jest.fn();
  const view = await mount(LabResultRow, {
    measurementId: "tsh",
    measurementName: "TSH",
    result: null,
    showReferenceRange: true,
    onPress,
  });
  expect(view.getAllByText("Not reported")).toHaveLength(2);
  await fireEvent.press(view.getByRole("button"));
  expect(onPress).toHaveBeenCalledWith("tsh");
});

test("measurement selector shows fallback when selected id is unavailable", async () => {
  const view = await mount(LabMeasurementSelector, {
    measurements: labMeasurementDefinitions,
    selectedMeasurementId: "missing",
    onSelectMeasurement: jest.fn(),
  });
  expect(view.getByText("Select measurement")).toBeTruthy();
});

test("medication history renders unknown medication and short timestamp fallbacks", async () => {
  const log = {
    id: "synthetic-log",
    patientMedicationId: "missing",
    takenAt: "bad",
    dose: 1,
    unit: "tablet",
    notes: "",
  };
  const view = await mount(MedicationHistory, {
    logs: [log],
    medications: [],
    selectedMedicationId: "missing",
    onChangeSelectedMedicationId: jest.fn(),
    filterMenuOpen: false,
    onToggleFilterMenu: jest.fn(),
  });
  expect(view.getAllByText("Medication")).toHaveLength(2);
  expect(view.getByText(/Taken:/)).toBeTruthy();
});

test("treatment detail preserves malformed date text and supports closed statuses", async () => {
  const treatment = {
    id: "synthetic-treatment",
    treatmentTypeId: "teprotumumab",
    status: "completed",
    startedOn: "bad-date",
    endedOn: null,
    sideEffectNotes: "bad-expected",
  };
  const view = await mount(TreatmentDetails, {
    visible: true,
    treatment,
    notes: [],
    onClose: jest.fn(),
    onEditTreatment: jest.fn(),
    onEndTreatment: jest.fn(),
    onAddNote: jest.fn(),
    onEditNote: jest.fn(),
  });
  expect(view.getByText("Date started: bad-date")).toBeTruthy();
  expect(view.getByText("Side effect notes: bad-expected")).toBeTruthy();
  expect(view.queryByText("End Treatment")).toBeNull();
});

test("lab review validation reports invalid numbers, missing units and reversed ranges", () => {
  const measurements = Object.fromEntries(
    labMeasurementDefinitions.map((item) => [
      item.id,
      { value: "", unit: "", low: "", high: "" },
    ]),
  );
  const form = createReviewFormFromDraft({
    pdfFileName: "synthetic.pdf",
    collectedAt: "invalid-date",
    measurements,
  });
  form.measurements.tsh = { value: "1", unit: "", low: "bad", high: "1" };
  form.measurements.freeT4 = { value: "2", unit: "ng/dL", low: "5", high: "3" };
  const result = buildValidatedLabReport(form);
  expect(result.ok).toBe(false);
  expect(result.errors.collectionDate).toBeTruthy();
  expect(result.errors.measurements.tsh).toMatchObject({
    unit: expect.any(String),
    low: expect.any(String),
  });
  expect(result.errors.measurements.freeT4.range).toMatch(/greater/);
});

test("lab review modal edits measurement fields and reports field errors", async () => {
  const measurements = Object.fromEntries(
    labMeasurementDefinitions.map((item) => [
      item.id,
      { value: "", unit: "", low: "", high: "" },
    ]),
  );
  const onSave = jest.fn();
  const view = await mount(LabReviewModal, {
    visible: true,
    initialDraft: {
      pdfFileName: "synthetic-lab.pdf",
      collectedAt: "2026-12-01",
      measurements,
    },
    onCancel: jest.fn(),
    onSave,
  });
  const measurement = "Thyroid Stimulating Hormone";
  await fireEvent.changeText(
    view.getByLabelText(`${measurement}, Result`),
    "1.2",
  );
  await fireEvent.changeText(
    view.getByLabelText(`${measurement}, Unit`),
    "mIU/L",
  );
  await fireEvent.changeText(
    view.getByLabelText(`${measurement}, Reference range lower limit`),
    "5",
  );
  await fireEvent.changeText(
    view.getByLabelText(`${measurement}, Reference range upper limit`),
    "2",
  );
  await fireEvent.press(view.getByText(/I verified the extracted values/));
  await fireEvent.press(view.getByRole("button", { name: "Save report" }));
  expect(
    view.getByText("Reference low cannot be greater than reference high."),
  ).toBeTruthy();
  expect(onSave).not.toHaveBeenCalled();
});

test("unknown medication schedule types produce no scheduled occurrences", () => {
  const medication = {
    id: "synthetic-medication",
    isActive: true,
    startDate: "2026-01-01",
    endDate: null,
    dose: 1,
    unit: "tablet",
    schedule: { type: "as-needed", times: ["09:00"] },
  };
  expect(getScheduledOccurrencesForDate([medication], "2026-12-10")).toEqual(
    [],
  );
});

test("treatment card renders fallback values for missing dates", async () => {
  const onViewDetails = jest.fn();
  const view = await mount(TreatmentCard, {
    treatment: {
      id: "synthetic-card",
      treatmentTypeId: "radioactive-iodine",
      status: "completed",
      startedOn: undefined,
      lastTreatmentOn: undefined,
      endedOn: undefined,
    },
    noteCount: 0,
    onViewDetails,
  });

  expect(view.getByText("Procedure date: —")).toBeTruthy();
  expect(view.getByText("Date ended: —")).toBeTruthy();
  await fireEvent.press(
    view.getByRole("button", { name: /View treatment details for/ }),
  );
  expect(onViewDetails).toHaveBeenCalledWith("synthetic-card");
});

test("treatment card renders steroid and start-end summaries", async () => {
  const onViewDetails = jest.fn();

  const steroid = await mount(TreatmentCard, {
    treatment: {
      id: "synthetic-steroid",
      treatmentTypeId: "iv-steroids",
      status: "ongoing",
      treatmentWeek: 4,
      startingDose: 30,
      currentDose: 20,
      doseUnit: "mg",
    },
    noteCount: 1,
    onViewDetails,
  });

  expect(
    steroid.getByText("Week: 4 · Start dose: 30 mg · Current dose: 20 mg"),
  ).toBeTruthy();

  const startEnd = await mount(TreatmentCard, {
    treatment: {
      id: "synthetic-start-end",
      treatmentTypeId: "orbital-radiation",
      status: "completed",
      startedOn: "2026-01-01",
      endedOn: "2026-02-01",
    },
    noteCount: 0,
    onViewDetails,
  });

  expect(
    startEnd.getByText("Started: Jan 1, 2026 · Ended: Feb 1, 2026"),
  ).toBeTruthy();

  const surgery = await mount(TreatmentCard, {
    treatment: {
      id: "synthetic-surgery",
      treatmentTypeId: "orbital-decompression",
      status: "completed",
      startedOn: "2026-03-01",
      surgeonName: "Dr Synthetic",
    },
    noteCount: 0,
    onViewDetails,
  });

  expect(
    surgery.getByText("Surgery date: Mar 1, 2026 · Surgeon: Dr Synthetic"),
  ).toBeTruthy();
});

test("treatment card fallback branches render placeholders", async () => {
  const onViewDetails = jest.fn();

  const steroid = await mount(TreatmentCard, {
    treatment: {
      id: "synthetic-steroid-fallback",
      treatmentTypeId: "iv-steroids",
      status: "completed",
      treatmentWeek: undefined,
      startingDose: undefined,
      currentDose: undefined,
      doseUnit: "",
    },
    noteCount: 0,
    onViewDetails,
  });

  expect(
    steroid.getByText("Week: — · Start dose: — · Current dose: —"),
  ).toBeTruthy();

  const startEnd = await mount(TreatmentCard, {
    treatment: {
      id: "synthetic-start-end-fallback",
      treatmentTypeId: "orbital-radiation",
      status: "completed",
      startedOn: undefined,
      endedOn: undefined,
    },
    noteCount: 0,
    onViewDetails,
  });

  expect(startEnd.getByText("Started: — · Ended: —")).toBeTruthy();

  const surgery = await mount(TreatmentCard, {
    treatment: {
      id: "synthetic-surgery-fallback",
      treatmentTypeId: "orbital-decompression",
      status: "completed",
      startedOn: undefined,
      surgeonName: undefined,
    },
    noteCount: 0,
    onViewDetails,
  });

  expect(surgery.getByText("Surgery date: — · Surgeon: —")).toBeTruthy();
});

test("treatment selector supports non-canonical categories and collapse", async () => {
  const onSelectTreatmentId = jest.fn();
  const view = await mount(TreatmentSelector, {
    treatments: [
      {
        id: "radioactive-iodine",
        name: "Radioactive Iodine",
        category: "thyroid-gland-procedures",
      },
      {
        id: "synthetic-legacy",
        name: "Legacy Synthetic Treatment",
        category: "legacy-category",
      },
    ],
    selectedTreatmentId: null,
    onSelectTreatmentId,
  });

  expect(view.queryByText("Thyroid Eye Disease Medical Management")).toBeNull();

  await fireEvent.press(
    view.getByRole("button", { name: "legacy-category section" }),
  );

  expect(view.getByText("Legacy Synthetic Treatment")).toBeTruthy();

  await fireEvent.press(
    view.getByRole("button", { name: "legacy-category section" }),
  );

  expect(view.queryByText("Legacy Synthetic Treatment")).toBeNull();

  await fireEvent.press(view.getByRole("button", { name: "Radioactive Iodine" }));
  expect(onSelectTreatmentId).toHaveBeenCalledWith("radioactive-iodine");
});

test("treatment details invokes optional destructive actions", async () => {
  const onDeleteNote = jest.fn();
  const onDeleteTreatment = jest.fn();
  const onEditNote = jest.fn();

  const view = await mount(TreatmentDetails, {
    visible: true,
    treatment: {
      id: "synthetic-details",
      treatmentTypeId: "teprotumumab",
      status: "ongoing",
      startedOn: "2026-01-01",
      treatmentsCompleted: 8,
      treatmentWeek: 3,
      startingDose: 20,
      currentDose: 10,
      doseUnit: "mg",
      surgeonName: "Dr Synthetic",
      notes: "general note",
      sideEffectNotes: "side effect note",
    },
    notes: [
      {
        id: "synthetic-note",
        patientTreatmentRecordId: "synthetic-details",
        notedOn: "2026-01-02",
        kind: "general",
        text: "hello note",
      },
    ],
    onClose: jest.fn(),
    onEditTreatment: jest.fn(),
    onEndTreatment: jest.fn(),
    onAddNote: jest.fn(),
    onEditNote,
    onDeleteNote,
    onDeleteTreatment,
  });

  await fireEvent.press(
    view.getByRole("button", { name: "Edit side effect note" }),
  );
  await fireEvent.press(view.getByRole("button", { name: "Delete note" }));
  await fireEvent.press(
    view.getByRole("button", { name: "Delete treatment record" }),
  );

  expect(onEditNote).toHaveBeenCalledWith("synthetic-note");
  expect(onDeleteNote).toHaveBeenCalledWith("synthetic-note");
  expect(onDeleteTreatment).toHaveBeenCalledWith("synthetic-details");
});

test("treatment details renders other surgery name metadata", async () => {
  const view = await mount(TreatmentDetails, {
    visible: true,
    treatment: {
      id: "synthetic-other-surgery",
      treatmentTypeId: "other-eyelid-surgeries",
      status: "completed",
      startedOn: "2026-01-01",
      otherSurgeryName: "Custom eyelid procedure",
    },
    notes: [],
    onClose: jest.fn(),
    onEditTreatment: jest.fn(),
    onEndTreatment: jest.fn(),
    onAddNote: jest.fn(),
    onEditNote: jest.fn(),
  });

  expect(view.getByText("Other surgery: Custom eyelid procedure")).toBeTruthy();
});

test("treatment form rejects future endedOn for start-end structures", async () => {
  const onSave = jest.fn();
  const view = await mount(TreatmentFormModal, {
    visible: true,
    mode: "edit",
    treatmentDefinitions: [
      {
        id: "orbital-radiation",
        name: "Orbital Radiation",
        category: "thyroid-eye-disease-medical-management",
        fieldStructure: "start-end-side-effects",
      },
    ],
    relatedNotes: [],
    initialRecord: {
      id: "synthetic-ended-on",
      treatmentTypeId: "orbital-radiation",
      status: "completed",
      startedOn: "2026-01-01",
      endedOn: "2099-01-01",
    },
    onCancel: jest.fn(),
    onSave,
  });

  await fireEvent.press(view.getByRole("button", { name: "Update Treatment" }));

  expect(
    view.getByText("Enter a valid end date (YYYY-MM-DD) that is not in the future."),
  ).toBeTruthy();
  expect(onSave).not.toHaveBeenCalled();
});

test("treatment details renders dose values without unit when unit is absent", async () => {
  const view = await mount(TreatmentDetails, {
    visible: true,
    treatment: {
      id: "synthetic-dose",
      treatmentTypeId: "teprotumumab",
      status: "completed",
      startedOn: "2026-01-01",
      startingDose: 12,
      currentDose: 6,
    },
    notes: [],
    onClose: jest.fn(),
    onEditTreatment: jest.fn(),
    onEndTreatment: jest.fn(),
    onAddNote: jest.fn(),
    onEditNote: jest.fn(),
  });

  expect(view.getByText("Starting dose: 12")).toBeTruthy();
  expect(view.getByText("Current dose: 6")).toBeTruthy();
});

test("treatment details hides started date when no start-like date exists", async () => {
  const view = await mount(TreatmentDetails, {
    visible: true,
    treatment: {
      id: "synthetic-no-start",
      treatmentTypeId: "radioactive-iodine",
      status: "completed",
    },
    notes: [],
    onClose: jest.fn(),
    onEditTreatment: jest.fn(),
    onEndTreatment: jest.fn(),
    onAddNote: jest.fn(),
    onEditNote: jest.fn(),
  });

  expect(view.queryByText(/^Date started:/)).toBeNull();
});

test("treatment note modal toggles kind and saves trimmed payload", async () => {
  const onSave = jest.fn();
  const view = await mount(TreatmentNoteModal, {
    visible: true,
    mode: "create",
    treatmentName: "Synthetic Treatment",
    treatmentStartDate: "2026-01-01",
    onCancel: jest.fn(),
    onSave,
  });

  await fireEvent.press(view.getByRole("button", { name: "Side effect" }));
  await fireEvent.press(view.getByRole("button", { name: "General" }));
  await fireEvent.changeText(
    view.getByLabelText("Date experienced (YYYY-MM-DD)"),
    "2026-01-03",
  );
  await fireEvent.changeText(
    view.getByLabelText("Side effect description"),
    "  saved note  ",
  );
  await fireEvent.press(view.getByRole("button", { name: "Save Note" }));

  expect(onSave).toHaveBeenCalledWith({
    notedOn: "2026-01-03",
    text: "saved note",
    kind: "general",
  });
});

test("treatment form edit mode updates all field handlers", async () => {
  const onSave = jest.fn();
  const view = await mount(TreatmentFormModal, {
    visible: true,
    mode: "edit",
    treatmentDefinitions: [
      {
        id: "iv-steroids",
        name: "IV Steroids",
        category: "thyroid-eye-disease-medical-management",
      },
    ],
    relatedNotes: [],
    initialRecord: {
      id: "synthetic-form",
      treatmentTypeId: "iv-steroids",
      status: "ongoing",
      startedOn: "2026-01-01",
    },
    onCancel: jest.fn(),
    onSave,
  });

  await fireEvent.changeText(
    view.getByLabelText("Actual end date (YYYY-MM-DD)"),
    "2026-01-30",
  );
  await fireEvent.changeText(
    view.getByLabelText("Last treatment date (YYYY-MM-DD)"),
    "2026-01-29",
  );
  await fireEvent.changeText(view.getByLabelText("Treatments completed"), "8");
  await fireEvent.changeText(view.getByLabelText("Treatment week"), "4");
  await fireEvent.changeText(view.getByLabelText("Starting dose"), "40");
  await fireEvent.changeText(view.getByLabelText("Current dose"), "20");
  await fireEvent.changeText(view.getByLabelText("Dose unit"), "mg");
  await fireEvent.changeText(view.getByLabelText("Surgeon name"), "Dr Branch");
  await fireEvent.changeText(view.getByLabelText("Surgeon name"), "");
  await fireEvent.changeText(
    view.getByLabelText("Other surgery name"),
    "N/A",
  );
  await fireEvent.changeText(view.getByLabelText("Other surgery name"), "");
  await fireEvent.changeText(
    view.getByLabelText("General notes"),
    "updated general",
  );
  await fireEvent.changeText(
    view.getByLabelText("Side effect notes"),
    "updated side effects",
  );
  await fireEvent.press(view.getByRole("button", { name: "Update Treatment" }));

  expect(onSave).not.toHaveBeenCalled();
});

test("treatment form create validates initial note date and end mode label", async () => {
  const onSaveCreate = jest.fn();
  const createView = await mount(TreatmentFormModal, {
    visible: true,
    mode: "create",
    treatmentDefinitions: [
      {
        id: "radioactive-iodine",
        name: "Radioactive Iodine",
        category: "thyroid-gland-procedures",
        fieldStructure: "event-date-notes",
      },
    ],
    relatedNotes: [],
    onCancel: jest.fn(),
    onSave: onSaveCreate,
  });

  await fireEvent.press(
    createView.getByRole("button", { name: "Radioactive Iodine" }),
  );
  await fireEvent.changeText(
    createView.getByLabelText("Date started (YYYY-MM-DD)"),
    "2026-01-02",
  );
  await fireEvent.changeText(
    createView.getByLabelText("Initial side effect note (optional)"),
    "initial note",
  );
  await fireEvent.changeText(
    createView.getByLabelText("Initial note date (YYYY-MM-DD)"),
    "bad-date",
  );
  await fireEvent.press(createView.getByRole("button", { name: "Save Treatment" }));

  expect(
    createView.getByText("Initial note date must be valid (YYYY-MM-DD)."),
  ).toBeTruthy();
  expect(onSaveCreate).not.toHaveBeenCalled();

  const endView = await mount(TreatmentFormModal, {
    visible: true,
    mode: "end",
    treatmentDefinitions: [
      {
        id: "radioactive-iodine",
        name: "Radioactive Iodine",
        category: "thyroid-gland-procedures",
        fieldStructure: "event-date-notes",
      },
    ],
    relatedNotes: [],
    initialRecord: {
      id: "end-record",
      treatmentTypeId: "radioactive-iodine",
      status: "ongoing",
      startedOn: "2026-01-01",
    },
    onCancel: jest.fn(),
    onSave: jest.fn(),
  });

  expect(endView.getByRole("button", { name: "Confirm End" })).toBeTruthy();
});

test("treatment form requires startedOn for event-date-notes structures", async () => {
  const onSave = jest.fn();
  const view = await mount(TreatmentFormModal, {
    visible: true,
    mode: "create",
    treatmentDefinitions: [
      {
        id: "radioactive-iodine",
        name: "Radioactive Iodine",
        category: "thyroid-gland-procedures",
        fieldStructure: "event-date-notes",
      },
    ],
    relatedNotes: [],
    onCancel: jest.fn(),
    onSave,
  });

  await fireEvent.press(view.getByRole("button", { name: "Radioactive Iodine" }));
  await fireEvent.press(view.getByRole("button", { name: "Save Treatment" }));

  expect(
    view.getByText("startedOn is required for this treatment type."),
  ).toBeTruthy();
  expect(onSave).not.toHaveBeenCalled();
});

test("treatment form includes surgery fields in valid submissions", async () => {
  const onSave = jest.fn();
  const view = await mount(TreatmentFormModal, {
    visible: true,
    mode: "create",
    treatmentDefinitions: [
      {
        id: "other-eyelid-surgeries",
        name: "Other Eyelid Surgeries",
        category: "thyroid-gland-procedures",
        fieldStructure: "surgery-event",
      },
    ],
    relatedNotes: [],
    onCancel: jest.fn(),
    onSave,
  });

  await fireEvent.press(
    view.getByRole("button", { name: "Other Eyelid Surgeries" }),
  );
  await fireEvent.changeText(view.getByLabelText("Date started (YYYY-MM-DD)"), "2026-01-01");
  await fireEvent.changeText(view.getByLabelText("Surgeon name"), "Dr Branch");
  await fireEvent.changeText(view.getByLabelText("Other surgery name"), "Synthetic surgery");
  await fireEvent.press(view.getByRole("button", { name: "Save Treatment" }));

  expect(onSave).toHaveBeenCalledWith({
    draft: expect.objectContaining({
      treatmentTypeId: "other-eyelid-surgeries",
      status: "ongoing",
      startedOn: "2026-01-01",
      surgeonName: "Dr Branch",
      otherSurgeryName: "Synthetic surgery",
    }),
  });
});

test("treatment form ignores selector presses while editing", async () => {
  const view = await mount(TreatmentFormModal, {
    visible: true,
    mode: "edit",
    treatmentDefinitions: [
      {
        id: "radioactive-iodine",
        name: "Radioactive Iodine",
        category: "thyroid-gland-procedures",
        fieldStructure: "event-date-notes",
      },
      {
        id: "teprotumumab",
        name: "Teprotumumab (Tepezza)",
        category: "thyroid-gland-procedures",
        fieldStructure: "count-last-date-side-effects",
      },
    ],
    relatedNotes: [],
    initialRecord: {
      id: "edit-selector",
      treatmentTypeId: "radioactive-iodine",
      status: "ongoing",
      startedOn: "2026-01-01",
    },
    onCancel: jest.fn(),
    onSave: jest.fn(),
  });

  await fireEvent.press(
    view.getByRole("button", { name: "Teprotumumab (Tepezza)" }),
  );
  expect(view.getByText("Radioactive Iodine")).toBeTruthy();
});

test("treatment form parses invalid numeric input into draft validation errors", async () => {
  const onSave = jest.fn();
  const view = await mount(TreatmentFormModal, {
    visible: true,
    mode: "create",
    treatmentDefinitions: [
      {
        id: "iv-steroids",
        name: "IV Steroids",
        category: "thyroid-eye-disease-medical-management",
        fieldStructure: "steroid-course",
      },
    ],
    relatedNotes: [],
    onCancel: jest.fn(),
    onSave,
  });

  await fireEvent.press(view.getByRole("button", { name: "IV Steroids" }));
  await fireEvent.changeText(view.getByLabelText("Treatment week"), "not-int");
  await fireEvent.changeText(view.getByLabelText("Starting dose"), "not-number");
  await fireEvent.changeText(view.getByLabelText("Current dose"), "nan");
  await fireEvent.changeText(view.getByLabelText("Dose unit"), "mg");
  await fireEvent.press(view.getByRole("button", { name: "Save Treatment" }));

  expect(onSave).not.toHaveBeenCalled();
});

test("treatment form initializes numeric edit fields from existing record", async () => {
  const view = await mount(TreatmentFormModal, {
    visible: true,
    mode: "edit",
    treatmentDefinitions: [
      {
        id: "iv-steroids",
        name: "IV Steroids",
        category: "thyroid-eye-disease-medical-management",
        fieldStructure: "steroid-course",
      },
    ],
    relatedNotes: [],
    initialRecord: {
      id: "numeric-init",
      treatmentTypeId: "iv-steroids",
      status: "ongoing",
      treatmentWeek: 3,
      startingDose: 30,
      currentDose: 15,
      doseUnit: "mg",
    },
    onCancel: jest.fn(),
    onSave: jest.fn(),
  });

  expect(view.getByDisplayValue("3")).toBeTruthy();
  expect(view.getByDisplayValue("30")).toBeTruthy();
  expect(view.getByDisplayValue("15")).toBeTruthy();
});
