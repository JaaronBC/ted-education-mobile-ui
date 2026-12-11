/* global jest, describe, test, expect, beforeEach */

jest.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({ language: 'en', t: value => value, tr: value => value }),
}));

jest.mock('../src/contexts/AccessibilityContext', () => ({
  useAccessibility: () => ({ fontScale: 1, highContrast: false, reduceMotion: false }),
}));

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(),
}));

jest.mock('../src/features/health/api/apiLabs', () => ({
  uploadLabPdf: jest.fn(),
}));

const React = require('react');
const { render, fireEvent, waitFor, act } = require('@testing-library/react-native');
const DocumentPicker = require('expo-document-picker');
const { uploadLabPdf } = require('../src/features/health/api/apiLabs');
const LabPdfUpload = require('../src/features/health/components/labs/lab-pdf-upload').default;

async function mount(props = {}) {
  return await render(React.createElement(LabPdfUpload, {
    onUploadSuccess: jest.fn(),
    getToken: async () => "synthetic-token",
    ...props,
  }));
}

async function press(view, name) {
  await fireEvent.press(view.getByText(name));
}

beforeEach(() => {
  DocumentPicker.getDocumentAsync.mockReset();
  uploadLabPdf.mockReset();
});

describe('LabPdfUpload component behavior', () => {
  test('does not open picker when disabled', async () => {
    const view = await mount({ disabled: true });

    await press(view, 'Upload Lab Report');

    expect(DocumentPicker.getDocumentAsync).not.toHaveBeenCalled();
  });

  test('shows cancellation status when document selection is canceled', async () => {
    const view = await mount();

    DocumentPicker.getDocumentAsync.mockResolvedValue({
      canceled: true,
      assets: [],
    });

    await press(view, 'Upload Lab Report');

    expect(view.getByText('PDF selection canceled.')).toBeTruthy();
    expect(uploadLabPdf).not.toHaveBeenCalled();
  });

  test('shows error when picker returns no asset', async () => {
    const view = await mount();

    DocumentPicker.getDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [],
    });

    await press(view, 'Upload Lab Report');

    expect(view.getByText('No PDF selected.')).toBeTruthy();
    expect(uploadLabPdf).not.toHaveBeenCalled();
  });

  test('uploads selected PDF with token and forwards successful response', async () => {
    const onUploadSuccess = jest.fn();
    const getToken = jest.fn().mockResolvedValue('token-abc');
    const view = await mount({ onUploadSuccess, getToken });

    const asset = {
      uri: 'file:///selected.pdf',
      name: 'selected.pdf',
      mimeType: 'application/pdf',
      size: 2048,
    };

    const response = {
      message: 'Lab PDF processed successfully',
      filename: 'selected.pdf',
      size: 2048,
      collectedAt: '2026-12-10',
      measurements: {
        tsh: null,
        freeT4: null,
        freeT3: null,
        trab: null,
        tsi: null,
        tpo: null,
        selenium: null,
      },
    };

    DocumentPicker.getDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [asset],
    });

    uploadLabPdf.mockResolvedValue(response);

    await press(view, 'Upload Lab Report');

    await waitFor(() => expect(uploadLabPdf).toHaveBeenCalled());

    const [, , signal] = uploadLabPdf.mock.calls[0];

    expect(uploadLabPdf).toHaveBeenCalledWith(asset, 'token-abc', signal);
    expect(getToken).toHaveBeenCalled();
    expect(onUploadSuccess).toHaveBeenCalledWith(response);
    expect(view.getByText('Lab PDF processed successfully')).toBeTruthy();
  });

  test('shows upload error from Error instances', async () => {
    const onUploadSuccess = jest.fn();
    const view = await mount({ onUploadSuccess });

    DocumentPicker.getDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///failed.pdf', name: 'failed.pdf' }],
    });

    uploadLabPdf.mockRejectedValue(new Error('Server unavailable'));

    await press(view, 'Upload Lab Report');

    await waitFor(() => expect(view.getByText('Server unavailable')).toBeTruthy());
    expect(onUploadSuccess).not.toHaveBeenCalled();
  });

  test('uses fallback error message for non-Error rejections', async () => {
    const view = await mount();

    DocumentPicker.getDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///fallback.pdf', name: 'fallback.pdf' }],
    });

    uploadLabPdf.mockRejectedValue('unexpected failure');

    await press(view, 'Upload Lab Report');

    await waitFor(() => expect(view.getByText('Lab PDF upload failed.')).toBeTruthy());
  });

  test('supports canceling in-flight uploads', async () => {
    const onUploadSuccess = jest.fn();
    const view = await mount({ onUploadSuccess });

    DocumentPicker.getDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///cancel.pdf', name: 'cancel.pdf' }],
    });

    uploadLabPdf.mockImplementation((pdf, token, signal) =>
      new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('aborted')));
      })
    );

    await act(async () => {
      void fireEvent.press(view.getByText('Upload Lab Report'));
    });

    await waitFor(() => expect(view.getByText('Cancel')).toBeTruthy());

    await act(async () => {
      await fireEvent.press(view.getByText('Cancel'));
    });

    await waitFor(() => expect(view.getByText('Upload canceled.')).toBeTruthy());
    expect(onUploadSuccess).not.toHaveBeenCalled();
  });
});
