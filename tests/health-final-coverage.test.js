jest.mock("../src/features/health/storage/HealthWorkspace", () =>
  require("./helpers/health-test-workspace.cjs")(() => ({
    labs: require("../src/features/health/mockdata/lab-reports").mockLabReports,
    imaging: require("../src/features/health/mockdata/imaging-reports")
      .mockImagingReports,
  })),
);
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
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.fn(),
}));
jest.mock("expo-document-picker", () => ({
  getDocumentAsync: jest.fn(),
}));
jest.mock("../src/features/health/api/apiLabs", () => ({
  uploadLabPdf: jest.fn(),
}));
const React = require("react");
const { View } = require("react-native");
const {
  render,
  fireEvent,
  within,
  waitFor,
} = require("@testing-library/react-native");
const DocumentPicker = require("expo-document-picker");
const { uploadLabPdf } = require("../src/features/health/api/apiLabs");
const { SafeAreaView } = require("react-native-safe-area-context");
const Imaging = require("../src/app/health/imaging").default;
const Labs = require("../src/app/health/labs").default;
const ImagingForm =
  require("../src/features/health/components/imaging/imaging-report-form-modal").default;
const ImagingViewer =
  require("../src/features/health/components/imaging/imaging-report-viewer").default;
const LabTrendCard =
  require("../src/features/health/components/labs/lab-trend-card").default;
const LabTrendChart =
  require("../src/features/health/components/labs/lab-trend-chart").default;
const LabPdfUpload =
  require("../src/features/health/components/labs/lab-pdf-upload").default;
const imagingData = require("../src/features/health/mockdata/imaging-reports");
const labsData = require("../src/features/health/mockdata/lab-reports");
const medications = require("../src/features/health/mockdata/medications");
const treatments = require("../src/features/health/mockdata/treatments");
const {
  getMeasurementTrend,
} = require("../src/features/health/constants/lab-measurements");
const originalImagingReports = imagingData.mockImagingReports;
const originalLabReports = labsData.mockLabReports;
function mount(Component, props = {}) {
  const {
    HealthWorkspace,
  } = require("../src/features/health/storage/HealthWorkspace");
  return render(
    React.createElement(
      HealthWorkspace,
      null,
      React.createElement(Component, {
        ...props,
        ...(Component === LabPdfUpload
          ? { getToken: async () => "synthetic-token" }
          : {}),
      }),
    ),
  );
}
async function press(view, name) {
  await fireEvent.press(
    view.getByRole("button", {
      name,
    }),
  );
}
async function change(view, label, value) {
  await fireEvent.changeText(view.getByLabelText(label), value);
}
beforeEach(() => {
  SafeAreaView.mockImplementation(({ children }) =>
    React.createElement(View, null, children),
  );

  DocumentPicker.getDocumentAsync.mockReset();
  uploadLabPdf.mockReset();

  imagingData.mockImagingReports = originalImagingReports;
  labsData.mockLabReports = originalLabReports;
});
afterEach(() => {
  imagingData.mockImagingReports = originalImagingReports;
  labsData.mockLabReports = originalLabReports;
});
describe("Imaging report workflow", () => {
  test("reports can be sorted, viewed and closed", async () => {
    const view = await mount(Imaging);
    await press(view, "Sort imaging reports");
    await fireEvent.press(view.getByText("Oldest first"));
    expect(view.getByText("Oldest first")).toBeTruthy();
    await press(view, "Sort imaging reports");
    await fireEvent.press(view.getByText("Newest first"));
    await press(view, "View report: MRI Orbits");
    expect(view.getByText("Imaging Record Details")).toBeTruthy();
    await press(view, "Close");
    expect(view.queryByText("Imaging Record Details")).toBeNull();
  });
  test("creates an imaging metadata record without a fake document", async () => {
    const view = await mount(Imaging);
    await press(view, "Add Imaging Record");
    await press(view, "Save Report");
    expect(view.getByText("Report name is required.")).toBeTruthy();
    expect(view.getByText("Report date is required.")).toBeTruthy();
    expect(view.getByText("Facility or location is required.")).toBeTruthy();
    expect(view.queryByText("Simulate selecting a PDF report")).toBeNull();
    await change(view, "Report name", "Synthetic CT report");
    await change(view, "Report date (YYYY-MM-DD)", "2026-02-30");
    await change(view, "Facility / location", "Test facility");
    await press(view, "Save Report");
    expect(
      view.getByText("Enter a valid report date (YYYY-MM-DD)."),
    ).toBeTruthy();
    await change(view, "Report date (YYYY-MM-DD)", "2026-12-01");
    await change(view, "Personal notes (optional)", "Synthetic notes");
    await press(view, "Save Report");
    expect(view.getByText("Synthetic CT report")).toBeTruthy();
    await press(view, "View report: Synthetic CT report");
    expect(view.getByText(/Synthetic notes/)).toBeTruthy();
  });
  test("edits an existing imaging report", async () => {
    const view = await mount(Imaging);
    await press(view, "View report: MRI Orbits");
    await press(view, "Edit Report Details");
    await change(view, "Report name", "Updated MRI");
    await change(view, "Personal notes (optional)", "");
    await press(view, "Save Report");
    expect(view.getByText("Imaging Record Details")).toBeTruthy();
    await press(view, "Close");
    expect(view.getByText("Updated MRI")).toBeTruthy();
  });
  test("shows the empty state when no imaging reports exist", async () => {
    imagingData.mockImagingReports = [];
    const view = await mount(Imaging);
    expect(view.getByText("No imaging reports added yet.")).toBeTruthy();
    await fireEvent.press(
      view.getAllByRole("button", {
        name: "Add Imaging Record",
      })[1],
    );
    await press(view, "Cancel");
    expect(view.getByText("No imaging reports added yet.")).toBeTruthy();
  });
  test("editing preserves report identity", async () => {
    const original = originalImagingReports[2];
    const onSave = jest.fn();
    const onCancel = jest.fn();
    const view = await mount(ImagingForm, {
      visible: true,
      mode: "edit",
      initialReport: original,
      onSave,
      onCancel,
    });
    await press(view, "Save Report");
    expect(onSave).toHaveBeenCalledWith({
      ...original,
      fileUri: "",
      notes: undefined,
    });
    await press(view, "Cancel");
    expect(onCancel).toHaveBeenCalled();
  });
  test.each([0, 2])("viewer supports report notes state %s", async (index) => {
    const report = originalImagingReports[index];
    const onEdit = jest.fn();
    const onClose = jest.fn();
    const view = await mount(ImagingViewer, {
      visible: true,
      report,
      onEdit,
      onClose,
    });
    expect(view.getByText(report.fileName)).toBeTruthy();
    if (report.notes) {
      expect(view.getByText("Notes: " + report.notes)).toBeTruthy();
    }
    await press(view, "Edit Report Details");
    await press(view, "Close");
    expect(onEdit).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });
});
describe("Lab reports", () => {
  function uploadResponse(overrides = {}) {
    return {
      message: "Lab PDF processed successfully",
      filename: "uploaded-lab-report-draft.pdf",
      size: 1024,
      collectedAt: "2026-11-22",
      measurements: {
        tsh: {
          value: 1.6,
          unit: "mIU/L",
          referenceRange: { low: 0.4, high: 4.0 },
        },
        freeT4: {
          value: 1.2,
          unit: "ng/dL",
          referenceRange: { low: 0.8, high: 1.8 },
        },
        freeT3: null,
        trab: { value: 1.5, unit: "IU/L", referenceRange: { high: 1.75 } },
        tsi: null,
        tpo: { value: 90, unit: "IU/mL", referenceRange: { high: 35 } },
        selenium: {
          value: 102,
          unit: "mcg/L",
          referenceRange: { low: 70, high: 150 },
        },
      },
      ...overrides,
    };
  }

  test("switches measurements and expands report history", async () => {
    const view = await mount(Labs);
    expect(view.getByText("Latest Lab Results")).toBeTruthy();
    await press(view, "Select measurement");
    await fireEvent.press(view.getAllByText("Free T4")[0]);
    await fireEvent.press(view.getByText(/Lab History/));
    const report = originalLabReports[0];
    expect(view.getByText(report.pdfFileName)).toBeTruthy();
    await fireEvent.press(view.getByText(report.pdfFileName));
    expect(view.getByText("Hide details")).toBeTruthy();
    await fireEvent.press(view.getByText("Hide details"));
    expect(view.queryByText("Hide details")).toBeNull();
    await fireEvent.press(view.getByText(/Lab Trends/));
    expect(view.getByText("Latest Lab Results")).toBeTruthy();
  });

  test("review requires confirmation before saving", async () => {
    const view = await mount(Labs);

    DocumentPicker.getDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "file:///synthetic.pdf",
          name: "synthetic.pdf",
          mimeType: "application/pdf",
          size: 2048,
        },
      ],
    });

    uploadLabPdf.mockResolvedValue(uploadResponse());

    await press(view, "Upload Lab Report");

    await waitFor(() => expect(uploadLabPdf).toHaveBeenCalled());

    expect(
      view.getByRole("button", {
        name: "Save report",
      }),
    ).toBeDisabled();

    await fireEvent.press(view.getByText(/I verified the extracted values/));
    await press(view, "Save report");

    expect(view.getByText("uploaded-lab-report-draft.pdf")).toBeTruthy();
  });

  test("rejects an invalid collection date", async () => {
    const view = await mount(Labs);

    DocumentPicker.getDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "file:///synthetic.pdf",
          name: "synthetic.pdf",
          mimeType: "application/pdf",
          size: 2048,
        },
      ],
    });

    uploadLabPdf.mockResolvedValue(uploadResponse());

    await press(view, "Upload Lab Report");
    await waitFor(() => expect(uploadLabPdf).toHaveBeenCalled());

    await change(view, "Collection date (YYYY-MM-DD)", "invalid-date");
    await fireEvent.press(view.getByText(/I verified the extracted values/));
    await press(view, "Save report");

    expect(view.getByText("Fix validation issues before saving.")).toBeTruthy();

    await press(view, "Cancel");
    expect(view.queryByText("Review lab results")).toBeNull();
  });

  test("maps missing upload collection date to an empty review field", async () => {
    const view = await mount(Labs);

    DocumentPicker.getDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "file:///synthetic.pdf",
          name: "synthetic.pdf",
          mimeType: "application/pdf",
          size: 2048,
        },
      ],
    });

    uploadLabPdf.mockResolvedValue(uploadResponse({ collectedAt: null }));

    await press(view, "Upload Lab Report");
    await waitFor(() => expect(uploadLabPdf).toHaveBeenCalled());

    expect(
      view.getByLabelText("Collection date (YYYY-MM-DD)").props.value,
    ).toBe("");
  });

  test("supports an empty lab report collection", async () => {
    const view = await mount(LabTrendCard, {
      reports: [],
      measurementId: "tsh",
    });
    expect(
      view.getByText("No results recorded yet for this measurement."),
    ).toBeTruthy();
  });

  test("lab uploader handles canceled selection", async () => {
    const view = await mount(LabPdfUpload, {
      onUploadSuccess: jest.fn(),
    });

    DocumentPicker.getDocumentAsync.mockResolvedValue({
      canceled: true,
      assets: [],
    });

    await press(view, "Upload Lab Report");

    expect(view.getByText("PDF selection canceled.")).toBeTruthy();
    expect(uploadLabPdf).not.toHaveBeenCalled();
  });

  test("review requires confirmation before saving", async () => {
    const view = await mount(Labs);

    DocumentPicker.getDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "file:///synthetic.pdf",
          name: "synthetic.pdf",
          mimeType: "application/pdf",
          size: 2048,
        },
      ],
    });

    uploadLabPdf.mockResolvedValue(uploadResponse());

    await press(view, "Upload Lab Report");
    await waitFor(() => expect(uploadLabPdf).toHaveBeenCalled());

    await fireEvent.changeText(
      view.getByLabelText("Thyroid Stimulating Hormone, Result"),
      "2.5",
    );

    expect(
      view.getByRole("button", {
        name: "Save report",
      }),
    ).toBeDisabled();
  });
  test("mixed laboratory units suppress misleading trends", async () => {
    const reports = [
      originalLabReports[0],
      {
        ...originalLabReports[1],
        measurements: {
          ...originalLabReports[1].measurements,
          tsh: {
            ...originalLabReports[1].measurements.tsh,
            unit: "synthetic-different-unit",
          },
        },
      },
    ];
    const view = await mount(LabTrendCard, {
      reports,
      measurementId: "tsh",
    });
    expect(view.getByText(/Trend view is unavailable/)).toBeTruthy();
  });
});
describe("Lab chart rendering", () => {
  test("displays the empty trend state", async () => {
    const view = await mount(LabTrendChart, {
      points: [],
      sharedRange: null,
      unit: "mIU/L",
    });
    expect(
      view.getByText("No recorded results for this measurement yet."),
    ).toBeTruthy();
  });
  test.each([1, 2, 4])("plots %s recorded measurements", async (count) => {
    const points = getMeasurementTrend(originalLabReports, "tsh").slice(
      0,
      count,
    );
    const view = await mount(LabTrendChart, {
      points,
      sharedRange: {
        low: 0.4,
        high: 4,
      },
      unit: "mIU/L",
    });
    const frame = view.getByTestId("lab-trend-frame");
    expect(frame).toBeDefined();
    await fireEvent(frame, "layout", {
      nativeEvent: {
        layout: {
          width: 400,
          height: 200,
        },
      },
    });
    expect(view.getAllByTestId("lab-trend-point")).toHaveLength(points.length);
    if (points.length === 1) {
      expect(view.getByText(/Only one result is available/)).toBeTruthy();
    }
  });
});
describe("Synthetic health fixture integrity", () => {
  test("medication logs reference valid medications", () => {
    const ids = new Set(
      medications.mockPatientMedications.map((item) => item.id),
    );
    expect(ids.size).toBe(medications.mockPatientMedications.length);
    for (const log of medications.mockMedicationLogs) {
      expect(ids.has(log.patientMedicationId)).toBe(true);
    }
  });
  test("treatment notes reference valid treatments", () => {
    const ids = new Set(
      treatments.mockPatientTreatments.map((item) => item.id),
    );
    expect(ids.size).toBe(treatments.mockPatientTreatments.length);
    for (const note of treatments.mockTreatmentNotes) {
      expect(ids.has(note.patientTreatmentRecordId)).toBe(true);
    }
  });
});

// TED_BATCH06_HEALTH

describe("Laboratory review regression contracts", () => {
  const ReviewModal =
    require("../src/features/health/components/labs/lab-review-modal").default;

  const definitions =
    require("../src/features/health/constants/lab-measurements").labMeasurementDefinitions;

  test.each([
    [
      "Result",
      "invalid",
      "Enter a non-negative numeric result or leave it blank.",
    ],
    ["Unit", "", "Unit is required when a value is recorded."],
    [
      "Reference range lower limit",
      "invalid",
      "Enter a valid number or leave blank.",
    ],
    [
      "Reference range upper limit",
      "invalid",
      "Enter a valid number or leave blank.",
    ],
    [
      "Reference range lower limit",
      "999",
      "Reference low cannot be greater than reference high.",
    ],
  ])(
    "rejects invalid laboratory field %s=%s",
    async (field, value, message) => {
      const onSave = jest.fn();

      const draft = JSON.parse(JSON.stringify(labsData.mockReviewDraft));

      const view = await mount(ReviewModal, {
        visible: true,
        initialDraft: draft,
        onCancel: jest.fn(),
        onSave,
      });

      const label = definitions[0].name + ", " + field;

      await fireEvent.changeText(view.getByLabelText(label), value);

      await fireEvent.press(view.getByText(/I verified the extracted values/));

      await press(view, "Save report");

      expect(view.getByText(message)).toBeTruthy();
      expect(onSave).not.toHaveBeenCalled();
    },
  );

  test("editing a verified laboratory value requires verification again", async () => {
    const onSave = jest.fn();

    const view = await mount(ReviewModal, {
      visible: true,
      initialDraft: labsData.mockReviewDraft,
      onSave,
      onCancel: jest.fn(),
    });

    await fireEvent.press(view.getByText(/I verified the extracted values/));

    expect(
      view.getByRole("button", {
        name: "Save report",
      }),
    ).toBeEnabled();

    await fireEvent.changeText(
      view.getByLabelText(definitions[0].name + ", Result"),
      "2.5",
    );

    expect(
      view.getByRole("button", {
        name: "Save report",
      }),
    ).toBeDisabled();

    await fireEvent.press(view.getByText(/I verified the extracted values/));

    await press(view, "Save report");

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        measurements: expect.objectContaining({
          tsh: expect.objectContaining({
            value: 2.5,
          }),
        }),
      }),
    );
  });

  test.each([null, { low: 2 }, { high: 2 }, { low: 2, high: 2 }])(
    "chart supports flat results and partial ranges %j",
    async (sharedRange) => {
      const points = [
        {
          reportId: "synthetic-lab",
          collectedAt: "2026-12-01",
          value: 2,
          unit: "mIU/L",
          referenceRange: sharedRange,
        },
      ];

      const view = await mount(LabTrendChart, {
        points,
        sharedRange,
        unit: "mIU/L",
      });

      await fireEvent(view.getByTestId("lab-trend-frame"), "layout", {
        nativeEvent: {
          layout: { width: 400, height: 200 },
        },
      });

      const circles = view.getAllByTestId("lab-trend-point");

      expect(circles).toHaveLength(1);

      expect(Number.isFinite(circles[0].props.cx)).toBe(true);

      expect(Number.isFinite(circles[0].props.cy)).toBe(true);
    },
  );
});
// MY_HEALTH_ROUND2_REVIEW
test("native close cancels review only when saving is not in progress", async () => {
  const ReviewModal =
    require("../src/features/health/components/labs/lab-review-modal").default;
  const { act } = require("@testing-library/react-native");
  let finish;
  const onSave = jest.fn(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const onCancel = jest.fn();
  const view = await mount(ReviewModal, {
    visible: true,
    initialDraft: labsData.mockReviewDraft,
    onSave,
    onCancel,
  });
  await fireEvent(view.getByText("Review lab results"), "requestClose");
  expect(onCancel).toHaveBeenCalledTimes(1);
  await fireEvent.press(view.getByText(/I verified the extracted values/));
  await act(async () => {
    void press(view, "Save report");
  });
  await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
  await fireEvent(view.getByText("Review lab results"), "requestClose");
  expect(onCancel).toHaveBeenCalledTimes(1);
  await act(async () => finish());
  await fireEvent(view.getByText("Review lab results"), "requestClose");
  expect(onCancel).toHaveBeenCalledTimes(2);
});
