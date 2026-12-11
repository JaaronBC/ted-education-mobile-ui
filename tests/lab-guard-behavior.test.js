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

const React = require("react");
const renderer = require("react-test-renderer");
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
  test("upload guard returns when invoked while disabled", async () => {
    let tree;
    renderer.act(() => {
      tree = renderer.create(
        React.createElement(LabPdfUpload, {
          disabled: true,
          onUploadSuccess: jest.fn(),
        }),
      );
    });

    const uploadButton = tree.root.findByProps({ title: "Upload Lab Report" });

    await renderer.act(async () => {
      await uploadButton.props.onPress();
    });

    expect(DocumentPicker.getDocumentAsync).not.toHaveBeenCalled();
    expect(uploadLabPdf).not.toHaveBeenCalled();

    renderer.act(() => {
      tree.unmount();
    });
  });

  test("modal save guard blocks second invocation while submitting", async () => {
    let resolveSave;
    const onSave = jest.fn(
      () =>
        new Promise((resolve) => {
          resolveSave = resolve;
        }),
    );

    let tree;
    renderer.act(() => {
      tree = renderer.create(
        React.createElement(LabReviewModal, {
          visible: true,
          initialDraft: {
            pdfFileName: "guarded-modal.pdf",
            collectedAt: "2026-12-10",
            measurements: fullDraftMeasurements(),
          },
          onCancel: jest.fn(),
          onSave,
        }),
      );
    });

    const verifyText = tree.root.findByProps({
      children: "☐ I verified the extracted values",
    });

    renderer.act(() => {
      verifyText.props.onPress();
    });

    let saveButton = tree.root.findByProps({ title: "Save report" });

    renderer.act(() => {
      saveButton.props.onPress();
    });

    expect(onSave).toHaveBeenCalledTimes(1);

  saveButton = tree.root.findByProps({ title: "Save report" });

    renderer.act(() => {
      saveButton.props.onPress();
    });

    expect(onSave).toHaveBeenCalledTimes(1);

    await renderer.act(async () => {
      resolveSave();
      await Promise.resolve();
    });

    renderer.act(() => {
      tree.unmount();
    });
  });
});
