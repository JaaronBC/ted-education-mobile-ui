/* global jest, describe, test, expect, beforeEach */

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

jest.mock("expo-document-picker", () => ({
  getDocumentAsync: jest.fn(),
}));

jest.mock("../src/features/health/api/apiLabs", () => ({
  uploadLabPdf: jest.fn(),
}));

jest.mock("../src/components/ui/app-button", () => ({
  __esModule: true,
  default: ({ title, disabled, onPress }) =>
    require("react").createElement(require("react-native").Text, {
      testID: "guard-button-" + title,
      accessibilityRole: "button",
      accessibilityState: { disabled: Boolean(disabled) },
      onPress,
    }, title),
}));

const React = require("react");
const { render, fireEvent, act, waitFor } = require("@testing-library/react-native");
const DocumentPicker = require("expo-document-picker");
const { uploadLabPdf } = require("../src/features/health/api/apiLabs");
const LabPdfUpload =
  require("../src/features/health/components/labs/lab-pdf-upload").default;
const LabReviewModal =
  require("../src/features/health/components/labs/lab-review-modal").default;

function fullDraftMeasurements() {
  return {
    tsh: { value: "1.6", unit: "mIU/L", low: "0.4", high: "4.0" },
    freeT4: { value: "1.2", unit: "ng/dL", low: "0.8", high: "1.8" },
    freeT3: { value: "", unit: "pg/mL", low: "", high: "" },
    trab: { value: "1.5", unit: "IU/L", low: "", high: "1.75" },
    tsi: { value: "", unit: "%", low: "", high: "140" },
    tpo: { value: "90", unit: "IU/mL", low: "", high: "35" },
    selenium: { value: "102", unit: "mcg/L", low: "70", high: "150" },
  };
}


beforeEach(() => {
  DocumentPicker.getDocumentAsync.mockReset();
  uploadLabPdf.mockReset();
});

describe("Function-level defensive guards", () => {
  test("upload guard returns even if the disabled callback is invoked directly", async () => {
    const onUploadSuccess = jest.fn();
    const view = await render(React.createElement(LabPdfUpload, {
      disabled: true, onUploadSuccess,
    }));
    const button = view.getByTestId("guard-button-Upload Lab Report");
    expect(button.props.accessibilityState.disabled).toBe(true);
    await act(async () => { await button.props.onPress(); });
    expect(DocumentPicker.getDocumentAsync).not.toHaveBeenCalled();
    expect(uploadLabPdf).not.toHaveBeenCalled();
    expect(onUploadSuccess).not.toHaveBeenCalled();
  });

  test("modal save guard blocks a second callback while submitting", async () => {
    let resolveSave;
    let pending;
    const onSave = jest.fn(() => new Promise(resolve => { resolveSave = resolve; }));
    const view = await render(React.createElement(LabReviewModal, {
      visible: true,
      initialDraft: {
        pdfFileName: "guarded-modal.pdf",
        collectedAt: "2026-12-10",
        measurements: fullDraftMeasurements(),
      },
      onCancel: jest.fn(),
      onSave,
    }));
    await fireEvent.press(view.getByText("☐ I verified the extracted values"));
    const button = () => view.getByTestId("guard-button-Save report");
    expect(button().props.accessibilityState.disabled).toBe(false);
    await act(async () => { pending = button().props.onPress(); });
    await waitFor(() => expect(button().props.accessibilityState.disabled).toBe(true));
    expect(onSave).toHaveBeenCalledTimes(1);
    await act(async () => { await button().props.onPress(); });
    expect(onSave).toHaveBeenCalledTimes(1);
    await act(async () => { resolveSave(); await pending; });
    await waitFor(() => expect(button().props.accessibilityState.disabled).toBe(false));
  });
});
