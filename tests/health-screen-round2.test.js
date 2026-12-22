/* global jest, describe, test, expect, beforeEach */
jest.mock("../src/i18n/LanguageContext", () => ({
  useLanguage: () => ({ language: "en", t: (x) => x, tr: (x) => x }),
}));
jest.mock("../src/contexts/AccessibilityContext", () => ({
  useAccessibility: () => ({
    fontScale: 1,
    highContrast: false,
    reduceMotion: false,
  }),
}));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn() },
}));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("../src/services/sessionTokens", () => ({
  sessionGeneration: () => 1,
  subscribeSessionInvalidation: () => () => {},
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.fn(),
}));
jest.mock("../src/features/health/storage/HealthWorkspace", () => {
  const React = require("react");
  const Context = React.createContext(null);
  function HealthWorkspace({ children }) {
    const [data, setData] = React.useState(() => mockStore.data);
    async function update(change) {
      const mode = mockStore.mode;
      mockStore.mode = "ok";
      try {
        const next = change(
          mode === "race" ? mockStore.concurrent : mockStore.data,
        );
        if (mode === "fail") return false;
        mockStore.data = next;
        setData(next);
        return true;
      } catch (error) {
        mockStore.error = error;
        return false;
      }
    }
    return mockCreateElement(
      Context.Provider,
      {
        value: {
          data,
          update,
          busy: false,
          getToken: async () => "synthetic-token",
        },
      },
      children,
    );
  }
  function useHealthWorkspace() {
    return React.useContext(Context);
  }
  function useHealthCollection(key) {
    const { data, update } = useHealthWorkspace();
    return [
      data[key],
      (change) => update((old) => ({ ...old, [key]: change(old[key]) })),
    ];
  }
  return { HealthWorkspace, useHealthWorkspace, useHealthCollection };
});
jest.mock(
  "../src/features/health/components/imaging/imaging-report-form-modal",
  () => {
    const Actual = jest.requireActual(
      "../src/features/health/components/imaging/imaging-report-form-modal",
    ).default;
    return {
      __esModule: true,
      default: (props) => {
        mockControls.imagingForm = props;
        return mockCreateElement(Actual, props);
      },
    };
  },
);
jest.mock("../src/features/health/components/labs/lab-review-modal", () => {
  const Actual = jest.requireActual(
    "../src/features/health/components/labs/lab-review-modal",
  ).default;
  return {
    __esModule: true,
    default: (props) => {
      mockControls.labForm = props;
      return mockCreateElement(Actual, props);
    },
  };
});
jest.mock(
  "../src/features/health/components/medications/medication-form-modal",
  () => {
    const Actual = jest.requireActual(
      "../src/features/health/components/medications/medication-form-modal",
    ).default;
    return {
      __esModule: true,
      default: (props) => {
        mockControls.medForm = props;
        return mockCreateElement(Actual, props);
      },
    };
  },
);
jest.mock(
  "../src/features/health/components/medications/medication-log-modal",
  () => {
    const Actual = jest.requireActual(
      "../src/features/health/components/medications/medication-log-modal",
    ).default;
    return {
      __esModule: true,
      default: (props) => {
        mockControls.logForm = props;
        return mockCreateElement(Actual, props);
      },
    };
  },
);
jest.mock(
  "../src/features/health/components/medications/medication-dose-card",
  () => {
    const Actual = jest.requireActual(
      "../src/features/health/components/medications/medication-dose-card",
    ).default;
    return {
      __esModule: true,
      default: (props) => {
        mockControls.dose = props;
        return mockCreateElement(Actual, props);
      },
    };
  },
);
jest.mock(
  "../src/features/health/components/treatments/treatment-form-modal",
  () => {
    const Actual = jest.requireActual(
      "../src/features/health/components/treatments/treatment-form-modal",
    ).default;
    return {
      __esModule: true,
      default: (props) => {
        mockControls.treatmentForm = props;
        return mockCreateElement(Actual, props);
      },
    };
  },
);
jest.mock(
  "../src/features/health/components/treatments/treatment-note-modal",
  () => {
    const Actual = jest.requireActual(
      "../src/features/health/components/treatments/treatment-note-modal",
    ).default;
    return {
      __esModule: true,
      default: (props) => {
        mockControls.noteForm = props;
        return mockCreateElement(Actual, props);
      },
    };
  },
);

function mockCreateElement(...args) {
  const ReactModule = require("react");
  return ReactModule.createElement(...args);
}

const React = require("react");
const { Alert, AppState, View } = require("react-native");
const { render, fireEvent, act } = require("@testing-library/react-native");
const { SafeAreaView } = require("react-native-safe-area-context");
const {
  HealthWorkspace,
} = require("../src/features/health/storage/HealthWorkspace");
const {
  emptyHealth,
} = require("../src/features/health/storage/healthRepository");
const Imaging = require("../src/app/health/imaging").default;
const Labs = require("../src/app/health/labs").default;
const Medications = require("../src/app/health/medications").default;
const Treatments = require("../src/app/health/treatments").default;
const {
  mockLabReports,
} = require("../src/features/health/mockdata/lab-reports");
const ImagingForm =
  require("../src/features/health/components/imaging/imaging-report-form-modal").default;
const MedForm =
  require("../src/features/health/components/medications/medication-form-modal").default;
const TreatmentForm =
  require("../src/features/health/components/treatments/treatment-form-modal").default;
const Summary =
  require("../src/features/health/components/health-summary-card").default;
const Category =
  require("../src/features/health/components/health-category-card").default;
const {
  dummyHealthDashboard,
} = require("../src/features/health/mockdata/health-dashboard-data");
let mockStore, mockControls, alert;
const day = "2020-01-01";
const image = {
  id: "i",
  name: "Synthetic MRI",
  reportDate: day,
  location: "Test",
  fileName: "source.pdf",
  fileUri: "",
};
const med = {
  id: "m",
  name: "Synthetic medicine",
  dose: 1,
  unit: "mg",
  startDate: day,
  schedule: { type: "daily", times: ["08:00"] },
  isActive: true,
  remindersEnabled: false,
};
const log = {
  id: "l",
  patientMedicationId: "m",
  takenAt: day + "T08:00:00",
  dose: 1,
  unit: "mg",
};
const treatment = {
  id: "t",
  treatmentTypeId: "teprotumumab",
  status: "ongoing",
  lastTreatmentOn: day,
  treatmentsCompleted: 1,
  sideEffectNotes: "Synthetic note",
};
const note = {
  id: "n",
  patientTreatmentRecordId: "t",
  notedOn: day,
  kind: "side-effect",
  text: "Synthetic note",
};
const lab = mockLabReports[0];
const otherLab = { ...mockLabReports[1] };
const mount = (C, props = {}) =>
  render(
    React.createElement(HealthWorkspace, null, React.createElement(C, props)),
  );
async function press(v, name, index = 0) {
  const buttons = v.getAllByRole("button", { name });
  await fireEvent.press(buttons[index]);
}
async function submit(key, value) {
  const save = mockControls[key].onSave;
  await act(async () => {
    await save(value);
  });
}
async function confirm() {
  const button = alert.mock.calls.at(-1)[2].find((b) => b.text === "Delete");
  await act(async () => {
    button.onPress();
  });
}
function fail() {
  mockStore.mode = "fail";
}
beforeEach(() => {
  mockStore = { data: emptyHealth(), mode: "ok" };
  mockControls = {};
  SafeAreaView.mockImplementation(({ children }) =>
    React.createElement(View, null, children),
  );
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
});
describe("Health screen durable operation contracts", () => {
  test("imaging create and edit remain open after failed writes; delete requires confirmation and respects failure", async () => {
    mockStore.data.imaging = [image];
    const v = await mount(Imaging);
    await press(v, "Add Imaging Record");
    fail();
    await submit("imagingForm", { ...image, id: "new", name: "New image" });
    expect(v.getByText("Save Report")).toBeTruthy();
    expect(mockStore.data.imaging).toEqual([image]);
    await press(v, "Cancel");
    await press(v, "View report: Synthetic MRI");
    await press(v, "Edit Report Details");
    fail();
    await submit("imagingForm", { ...image, name: "Edited" });
    expect(v.getByText("Save Report")).toBeTruthy();
    expect(mockStore.data.imaging[0].name).toBe(image.name);
    await submit("imagingForm", { ...image, name: "Edited" });
    expect(v.getByText("Imaging Record Details")).toBeTruthy();
    await press(v, "Delete imaging record");
    expect(mockStore.data.imaging).toHaveLength(1);
    fail();
    await confirm();
    expect(v.getByText("Imaging Record Details")).toBeTruthy();
    await press(v, "Delete imaging record");
    await confirm();
    expect(mockStore.data.imaging).toEqual([]);
    expect(v.queryByText("Imaging Record Details")).toBeNull();
  });
  test("lab duplicate detection, edit preserving id, failed writes and deletion", async () => {
    mockStore.data.labs = [lab, otherLab];
    const v = await mount(Labs);
    await press(v, "Enter lab results manually");
    await submit("labForm", { ...lab, id: "duplicate" });
    expect(alert).toHaveBeenCalledWith(
      "Duplicate lab report",
      expect.any(String),
    );
    expect(mockStore.data.labs).toHaveLength(2);
    await press(v, "Cancel");
    await fireEvent.press(v.getByText(/Lab History/));
    await press(v, "Edit lab report", 0);
    const id = lab.id;
    const updated = {
      ...lab,
      id: "replacement-id",
      measurements: {
        ...lab.measurements,
        tsh: { ...lab.measurements.tsh, value: 2.1 },
      },
    };
    fail();
    await submit("labForm", updated);
    expect(v.getByText("Review lab results")).toBeTruthy();
    expect(mockStore.data.labs[0]).toEqual(lab);
    await submit("labForm", updated);
    expect(mockStore.data.labs.find((x) => x.id === id)).toEqual({
      ...updated,
      id,
    });
    expect(mockStore.data.labs.find((x) => x.id === otherLab.id)).toEqual(
      otherLab,
    );
    await press(v, "Delete lab report", 0);
    expect(mockStore.data.labs).toHaveLength(2);
    await confirm();
    expect(mockStore.data.labs.map((x) => x.id)).toEqual([otherLab.id]);
  });
  test("lab duplicate introduced between render and write is refused", async () => {
    const v = await mount(Labs);
    await press(v, "Enter lab results manually");
    mockStore.mode = "race";
    mockStore.concurrent = { ...emptyHealth(), labs: [lab] };
    await submit("labForm", { ...lab, id: "duplicate" });
    expect(mockStore.error.message).toBe("Duplicate report");
    expect(v.getByText("Review lab results")).toBeTruthy();
  });
  test("medication add/edit and manual log keep forms open on write failure", async () => {
    mockStore.data.medications = [med];
    const v = await mount(Medications);
    await press(v, "Add Medication");
    fail();
    await submit("medForm", { ...med, id: "m2" });
    expect(v.getByText("Save Medication")).toBeTruthy();
    expect(mockStore.data.medications).toHaveLength(1);
    await press(v, "Cancel");
    await press(v, "My Medications");
    await press(v, "Edit");
    fail();
    await submit("medForm", { ...med, dose: 2 });
    expect(v.getByText("Save Medication")).toBeTruthy();
    expect(mockStore.data.medications[0].dose).toBe(1);
    await press(v, "Cancel");
    await press(v, "Log Dose");
    fail();
    await submit("logForm", log);
    expect(v.getByText("Save Dose")).toBeTruthy();
    expect(mockStore.data.logs).toEqual([]);
  });
  test("rapid dose callbacks cannot duplicate a scheduled occurrence; deletion cleans associated history", async () => {
    mockStore.data.medications = [med];
    const v = await mount(Medications);
    const { onMarkTaken, scheduledOccurrenceId } = mockControls.dose;
    await act(async () => {
      onMarkTaken(scheduledOccurrenceId);
      onMarkTaken(scheduledOccurrenceId);
    });
    expect(mockStore.data.logs).toHaveLength(1);
    const scheduledLog = mockStore.data.logs[0];
    await press(v, "My Medications");
    await press(v, "Log Dose");
    await submit("logForm", { ...scheduledLog, id: "duplicate" });
    expect(mockStore.data.logs).toHaveLength(1);
    await press(v, "History");
    await press(v, "Delete dose log");
    await confirm();
    expect(mockStore.data.logs).toEqual([]);
    await press(v, "My Medications");
    await press(v, "Log Dose");
    await submit("logForm", log);
    expect(mockStore.data.logs).toHaveLength(1);
    await press(v, "Delete medication record");
    expect(mockStore.data.medications).toHaveLength(1);
    await confirm();
    expect(mockStore.data.medications).toEqual([]);
    expect(mockStore.data.logs).toEqual([]);
  });
  test("medication foreground and background transitions refresh only safely", async () => {
    const listeners = jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation(() => ({ remove: jest.fn() }));
    const v = await mount(Medications);
    const cb = listeners.mock.calls.find(([event]) => event === "change")[1];
    await act(async () => {
      cb("background");
      cb("active");
    });
    expect(v.getByText("Medication Overview")).toBeTruthy();
  });
  test("treatment and note save failures preserve form; confirmed deletion removes linked notes", async () => {
    mockStore.data.treatments = [treatment];
    mockStore.data.notes = [note];
    const v = await mount(Treatments);
    await press(v, "Add Treatment");
    fail();
    await submit("treatmentForm", {
      name: "New",
      startDate: day,
      status: "ongoing",
    });
    expect(v.getByText("Save Treatment")).toBeTruthy();
    expect(mockStore.data.treatments).toHaveLength(1);
    await press(v, "Cancel");
    await press(v, "View treatment details for Teprotumumab (Tepezza)");
    await press(v, "Edit Treatment");
    fail();
    await submit("treatmentForm", {
      name: "Edited",
      startDate: day,
      status: "ongoing",
    });
    expect(v.getByText("Update Treatment")).toBeTruthy();
    expect(mockStore.data.treatments[0]).toEqual(treatment);
    await press(v, "Cancel");
    await press(v, "View treatment details for Teprotumumab (Tepezza)");
    await press(v, "Add Note");
    fail();
    await submit("noteForm", {
      notedOn: day,
      text: "new",
      kind: "side-effect",
    });
    expect(mockStore.data.notes).toEqual([note]);
    await press(v, "Cancel");
    await press(v, "Edit side effect note");
    fail();
    await submit("noteForm", {
      notedOn: day,
      text: "edited",
      kind: "side-effect",
    });
    expect(mockStore.data.notes).toEqual([note]);
    await press(v, "Cancel");
    await press(v, "Delete note");
    await confirm();
    expect(mockStore.data.notes).toEqual([]);
    await press(v, "Add Note");
    await submit("noteForm", {
      notedOn: day,
      text: "new",
      kind: "side-effect",
    });
    expect(mockStore.data.notes).toHaveLength(1);
    await press(v, "View treatment details for Teprotumumab (Tepezza)");
    await press(v, "Delete treatment record");
    fail();
    await confirm();
    expect(v.getByText("Treatment Details")).toBeTruthy();
    await press(v, "Delete treatment record");
    await confirm();
    expect(mockStore.data.treatments).toEqual([]);
    expect(mockStore.data.notes).toEqual([]);
  });

  test("adding a historical record after explicit no requires confirmation", async () => {
    mockStore.data.treatmentTypeResponses = [
      {
        treatmentTypeId: "teprotumumab",
        answer: "no",
        updatedOn: day,
      },
    ];

    const v = await mount(Treatments);
    await press(v, "Add Treatment");
    await submit("treatmentForm", {
      draft: {
        treatmentTypeId: "teprotumumab",
        status: "completed",
        treatmentsCompleted: 8,
        lastTreatmentOn: day,
      },
    });

    expect(alert).toHaveBeenCalledWith(
      "Confirm treatment response change",
      expect.any(String),
      expect.any(Array),
    );
    expect(mockStore.data.treatments).toHaveLength(0);

    const confirmButton = alert.mock.calls
      .at(-1)[2]
      .find((button) => button.text === "Confirm");
    await act(async () => {
      confirmButton.onPress();
    });

    expect(mockStore.data.treatments).toHaveLength(1);
    expect(mockStore.data.treatmentTypeResponses).toEqual([
      {
        treatmentTypeId: "teprotumumab",
        answer: "yes",
        updatedOn: expect.any(String),
      },
    ]);
  });

  test("edit save aborts when selected treatment is no longer present", async () => {
    mockStore.data.treatments = [treatment];
    const v = await mount(Treatments);

    await press(v, "View treatment details for Teprotumumab (Tepezza)");
    await press(v, "Edit Treatment");

    mockStore.data = {
      ...mockStore.data,
      treatments: [],
    };

    await submit("treatmentForm", {
      draft: {
        treatmentTypeId: "teprotumumab",
        status: "completed",
        treatmentsCompleted: 8,
        lastTreatmentOn: day,
      },
    });

    expect(v.getByText("Update Treatment")).toBeTruthy();
    expect(mockStore.error?.message).toBe("Treatment record not found.");
  });

  test("treatments list tolerates records with missing date fields", async () => {
    mockStore.data.treatments = [
      {
        id: "ongoing-no-dates",
        treatmentTypeId: "radioactive-iodine",
        status: "ongoing",
      },
      {
        id: "ongoing-with-start",
        treatmentTypeId: "teprotumumab",
        status: "ongoing",
        startedOn: day,
      },
      {
        id: "history-no-dates",
        treatmentTypeId: "thyroidectomy",
        status: "completed",
      },
      {
        id: "history-last-only",
        treatmentTypeId: "radioactive-iodine",
        status: "completed",
        lastTreatmentOn: day,
      },
      {
        id: "history-ended",
        treatmentTypeId: "teprotumumab",
        status: "completed",
        endedOn: day,
      },
    ];

    const v = await mount(Treatments);
    expect(v.getByText("Current records: 2")).toBeTruthy();
    await press(v, "History");
    expect(v.getByText("Previous records: 3")).toBeTruthy();
  });

  test("edit submission computes null fallback fields when omitted", async () => {
    mockStore.data.treatments = [
      {
        id: "edit-target",
        treatmentTypeId: "radioactive-iodine",
        status: "completed",
        startedOn: day,
      },
    ];

    const v = await mount(Treatments);
    await press(v, "History");
    await press(v, "View treatment details for Radioactive Iodine");
    await press(v, "Edit Treatment");

    await submit("treatmentForm", {
      draft: {
        treatmentTypeId: "radioactive-iodine",
        status: "completed",
      },
    });

    expect(v.queryByText("Update Treatment")).toBeNull();
    expect(mockStore.data.treatments[0].startedOn).toBeUndefined();
  });

  test("date fallback sort branches run across mixed treatment permutations", async () => {
    const variants = [
      [
        {
          id: "current-last-only",
          treatmentTypeId: "radioactive-iodine",
          status: "ongoing",
          lastTreatmentOn: day,
        },
        {
          id: "current-no-date",
          treatmentTypeId: "teprotumumab",
          status: "ongoing",
        },
        {
          id: "current-started",
          treatmentTypeId: "thyroidectomy",
          status: "ongoing",
          startedOn: day,
        },
      ],
      [
        {
          id: "history-ended",
          treatmentTypeId: "teprotumumab",
          status: "completed",
          endedOn: day,
        },
        {
          id: "history-started",
          treatmentTypeId: "radioactive-iodine",
          status: "completed",
          startedOn: day,
        },
        {
          id: "history-no-date",
          treatmentTypeId: "thyroidectomy",
          status: "completed",
        },
      ],
      [
        {
          id: "combo-a",
          treatmentTypeId: "teprotumumab",
          status: "completed",
          lastTreatmentOn: day,
        },
        {
          id: "combo-b",
          treatmentTypeId: "radioactive-iodine",
          status: "ongoing",
        },
        {
          id: "combo-c",
          treatmentTypeId: "thyroidectomy",
          status: "ongoing",
          lastTreatmentOn: day,
        },
        {
          id: "combo-d",
          treatmentTypeId: "teprotumumab",
          status: "completed",
        },
      ],
    ];

    for (const list of variants) {
      mockStore.data = {
        ...emptyHealth(),
        treatments: list,
      };
      const v = await mount(Treatments);
      expect(v.getByText("Treatment Overview")).toBeTruthy();
    }
  });
});
describe("retained component contracts", () => {
  test("summary renderers display the matching data and category children", async () => {
    const v = await mount(Category, {
      title: "Synthetic category",
      description: "Details",
      icon: "Records",
      route: "/health/labs",
      children: React.createElement(
        React.Fragment,
        null,
        React.createElement(Summary, { data: dummyHealthDashboard.labs }),
        React.createElement(Summary, { data: dummyHealthDashboard.imaging }),
        React.createElement(Summary, {
          data: dummyHealthDashboard.medications,
        }),
      ),
    });
    expect(v.getByText("Labs Snapshot")).toBeTruthy();
    expect(v.getByText("CT Scan")).toBeTruthy();
    expect(v.getByText("Medication A")).toBeTruthy();
    await press(v, "Synthetic category: Details");
    expect(require("expo-router").router.push).toHaveBeenCalledWith(
      "/health/labs",
    );
  });
  test("imaging source filename is editable metadata", async () => {
    const onSave = jest.fn();
    const v = await mount(ImagingForm, {
      visible: true,
      mode: "edit",
      initialReport: image,
      onSave,
      onCancel: jest.fn(),
    });
    await fireEvent.changeText(
      v.getByLabelText("Source filename (optional)"),
      "updated.pdf",
    );
    await press(v, "Save Report");
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        id: image.id,
        fileName: "updated.pdf",
        fileUri: "",
      }),
    );
  });
  test("removed medication catalog item cannot silently save as a valid definition", async () => {
    const onSave = jest.fn();
    const def = {
      id: "known",
      name: "Known",
      category: "thyroid-hormone",
      brandNames: [],
    };
    const props = {
      visible: true,
      mode: "edit",
      initialMedication: { ...med, medicationId: def.id },
      medicationDefinitions: [def],
      onSave,
      onCancel: jest.fn(),
    };
    const v = await mount(MedForm, props);
    await v.rerender(
      React.createElement(
        HealthWorkspace,
        null,
        React.createElement(MedForm, { ...props, medicationDefinitions: [] }),
      ),
    );
    await press(v, "Save Medication");
    expect(onSave).not.toHaveBeenCalled();
  });
  test("removed treatment catalog item cannot silently save as a valid definition", async () => {
    const onSave = jest.fn();
    const def = { id: "teprotumumab", name: "Teprotumumab (Tepezza)" };
    const props = {
      visible: true,
      mode: "edit",
      initialRecord: {
        id: "t-edit",
        treatmentTypeId: def.id,
        startedOn: day,
        status: "ongoing",
      },
      treatmentDefinitions: [def],
      relatedNotes: [],
      onSave,
      onCancel: jest.fn(),
    };
    const v = await mount(TreatmentForm, props);
    await v.rerender(
      React.createElement(
        HealthWorkspace,
        null,
        React.createElement(TreatmentForm, {
          ...props,
          treatmentDefinitions: [],
        }),
      ),
    );
    await press(v, "Update Treatment");
    expect(onSave).not.toHaveBeenCalled();
    expect(v.getByText("Select a treatment type.")).toBeTruthy();
  });
});
