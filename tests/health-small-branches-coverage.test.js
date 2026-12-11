jest.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({ language: 'en', t: value => value, tr: value => value })
}));
jest.mock('../src/contexts/AccessibilityContext', () => ({
  useAccessibility: () => ({ fontScale: 1, highContrast: false, reduceMotion: false })
}));

const React = require('react');
const { render, fireEvent } = require('@testing-library/react-native');
const { labMeasurementDefinitions } = require('../src/features/health/constants/lab-measurements');
const LabResultRow = require('../src/features/health/components/labs/lab-result-row').default;
const LabMeasurementSelector = require('../src/features/health/components/labs/lab-measurement-selector').default;
const LabReviewModal = require('../src/features/health/components/labs/lab-review-modal').default;
const MedicationHistory = require('../src/features/health/components/medications/medication-history').default;
const TreatmentDetails = require('../src/features/health/components/treatments/treatment-details-modal').default;
const { buildValidatedLabReport, createReviewFormFromDraft } = require('../src/features/health/components/labs/lab-review-form');
const { getScheduledOccurrencesForDate } = require('../src/features/health/utils/medication-schedule');

async function mount(Component, props) {
  return render(React.createElement(Component, props));
}

test('lab row reports absent measurements and forwards selection', async () => {
  const onPress = jest.fn();
  const view = await mount(LabResultRow, { measurementId: 'tsh', measurementName: 'TSH', result: null, showReferenceRange: true, onPress });
  expect(view.getAllByText('Not reported')).toHaveLength(2);
  await fireEvent.press(view.getByRole('button'));
  expect(onPress).toHaveBeenCalledWith('tsh');
});

test('measurement selector shows fallback when selected id is unavailable', async () => {
  const view = await mount(LabMeasurementSelector, { measurements: labMeasurementDefinitions, selectedMeasurementId: 'missing', onSelectMeasurement: jest.fn() });
  expect(view.getByText('Select measurement')).toBeTruthy();
});

test('medication history renders unknown medication and short timestamp fallbacks', async () => {
  const log = { id: 'synthetic-log', patientMedicationId: 'missing', takenAt: 'bad', dose: 1, unit: 'tablet', notes: '' };
  const view = await mount(MedicationHistory, { logs: [log], medications: [], selectedMedicationId: 'missing', onChangeSelectedMedicationId: jest.fn(), filterMenuOpen: false, onToggleFilterMenu: jest.fn() });
  expect(view.getAllByText('Medication')).toHaveLength(2);
  expect(view.getByText(/Taken:/)).toBeTruthy();
});

test('treatment detail preserves malformed date text and supports closed statuses', async () => {
  const treatment = { id: 'synthetic-treatment', name: 'Synthetic care', status: 'completed', startDate: 'bad-date', endDate: null, expectedEndDate: 'bad-expected' };
  const view = await mount(TreatmentDetails, { visible: true, treatment, notes: [], onClose: jest.fn(), onEditTreatment: jest.fn(), onEndTreatment: jest.fn(), onAddNote: jest.fn(), onEditNote: jest.fn() });
  expect(view.getByText('Date started: bad-date')).toBeTruthy();
  expect(view.getByText('Expected end date: bad-expected')).toBeTruthy();
  expect(view.queryByText('End Treatment')).toBeNull();
});

test('lab review validation reports invalid numbers, missing units and reversed ranges', () => {
  const measurements = Object.fromEntries(labMeasurementDefinitions.map(item => [item.id, { value: '', unit: '', low: '', high: '' }]));
  const form = createReviewFormFromDraft({ pdfFileName: 'synthetic.pdf', collectedAt: 'invalid-date', measurements });
  form.measurements.tsh = { value: '1', unit: '', low: 'bad', high: '1' };
  form.measurements.freeT4 = { value: '2', unit: 'ng/dL', low: '5', high: '3' };
  const result = buildValidatedLabReport(form);
  expect(result.ok).toBe(false);
  expect(result.errors.collectionDate).toBeTruthy();
  expect(result.errors.measurements.tsh).toMatchObject({ unit: expect.any(String), low: expect.any(String) });
  expect(result.errors.measurements.freeT4.range).toMatch(/greater/);
});

test('lab review modal edits measurement fields and reports field errors', async () => {
  const measurements = Object.fromEntries(labMeasurementDefinitions.map(item => [item.id, { value: '', unit: '', low: '', high: '' }]));
  const onSave = jest.fn();
  const view = await mount(LabReviewModal, {
    visible: true,
    initialDraft: { pdfFileName: 'synthetic-lab.pdf', collectedAt: '2026-12-01', measurements },
    onCancel: jest.fn(),
    onSave,
  });
  const measurement = 'Thyroid Stimulating Hormone';
  await fireEvent.changeText(view.getByLabelText(`${measurement}, Result`), '1.2');
  await fireEvent.changeText(view.getByLabelText(`${measurement}, Unit`), 'mIU/L');
  await fireEvent.changeText(view.getByLabelText(`${measurement}, Reference range lower limit`), '5');
  await fireEvent.changeText(view.getByLabelText(`${measurement}, Reference range upper limit`), '2');
  await fireEvent.press(view.getByText(/I verified the extracted values/));
  await fireEvent.press(view.getByRole('button', { name: 'Save mock report' }));
  expect(view.getByText('Reference low cannot be greater than reference high.')).toBeTruthy();
  expect(onSave).not.toHaveBeenCalled();
});

test('unknown medication schedule types produce no scheduled occurrences', () => {
  const medication = { id: 'synthetic-medication', isActive: true, startDate: '2026-01-01', endDate: null, dose: 1, unit: 'tablet', schedule: { type: 'as-needed', times: ['09:00'] } };
  expect(getScheduledOccurrencesForDate([medication], '2026-12-10')).toEqual([]);
});
