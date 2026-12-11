/* global jest, test, expect, beforeEach */

// ==================================================
// EXTERNAL DEPENDENCIES
// ==================================================

jest.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({
    language: 'en',
    t: value => value,
    tr: value => value,
  }),
}));

jest.mock('../src/contexts/AccessibilityContext', () => ({
  useAccessibility: () => ({
    fontScale: 1,
    highContrast: false,
    reduceMotion: false,
  }),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.fn(),
}));

jest.mock('../src/features/health/mockdata/medications', () => ({
  mockPatientMedications: [],
  mockMedicationLogs: [],
}));

jest.mock('../src/features/health/mockdata/treatments', () => ({
  mockPatientTreatments: [],
  mockTreatmentNotes: [],
}));

// ==================================================
// REAL COMPONENTS AND UTILITIES
// ==================================================

const React = require('react');

const { View } = require('react-native');

const {
  render,
  fireEvent,
  waitFor,
  within,
} = require('@testing-library/react-native');

const {
  SafeAreaView,
} = require('react-native-safe-area-context');

const {
  mockPatientMedications,
  mockMedicationLogs,
} = require('../src/features/health/mockdata/medications');

const {
  mockPatientTreatments,
  mockTreatmentNotes,
} = require('../src/features/health/mockdata/treatments');

const {
  toLocalDateKey,
} = require('../src/features/health/utils/medication-schedule');

const MedicationForm = require(
  '../src/features/health/components/medications/medication-form-modal'
).default;

const MedicationSelector = require(
  '../src/features/health/components/medications/medication-selector'
).default;

const MedicationCard = require(
  '../src/features/health/components/medications/medication-card'
).default;

const MedicationDoseCard = require(
  '../src/features/health/components/medications/medication-dose-card'
).default;

const MedicationHistory = require(
  '../src/features/health/components/medications/medication-history'
).default;

const MedicationLog = require(
  '../src/features/health/components/medications/medication-log-modal'
).default;

const MedicationsScreen = require(
  '../src/app/health/medications'
).default;

const TreatmentForm = require(
  '../src/features/health/components/treatments/treatment-form-modal'
).default;

const TreatmentSelector = require(
  '../src/features/health/components/treatments/treatment-selector'
).default;

const TreatmentCard = require(
  '../src/features/health/components/treatments/treatment-card'
).default;

const TreatmentDetails = require(
  '../src/features/health/components/treatments/treatment-details-modal'
).default;

const TreatmentNote = require(
  '../src/features/health/components/treatments/treatment-note-modal'
).default;

const TreatmentsScreen = require(
  '../src/app/health/treatments'
).default;

// ==================================================
// SYNTHETIC TEST FIXTURES
// ==================================================

const start = '2020-01-01';
const end = '2020-02-01';
const future = '2099-01-01';

const medDefinitions = [
  {
    id: 'definition-a',
    name: 'Test catalog medication A',
    category: 'thyroid-hormone',
    brandNames: ['Test Brand'],
  },
  {
    id: 'definition-b',
    name: 'Test catalog medication B',
    category: 'antithyroid',
    brandNames: [],
  },
];

const treatmentDefinitions = [
  { id: 'treatment-a', name: 'Test catalog treatment A' },
  { id: 'treatment-b', name: 'Test catalog treatment B' },
];

function medication(overrides = {}) {
  return {
    id: 'patient-med-a',
    name: 'Synthetic Medication',
    dose: 1,
    unit: 'mg',
    schedule: {
      type: 'daily',
      times: ['08:00'],
    },
    startDate: start,
    remindersEnabled: true,
    isActive: true,
    ...overrides,
  };
}

function treatment(overrides = {}) {
  return {
    id: 'patient-treatment-a',
    name: 'Synthetic Treatment',
    startDate: start,
    status: 'ongoing',
    ...overrides,
  };
}

function note(overrides = {}) {
  return {
    id: 'note-a',
    patientTreatmentId: 'patient-treatment-a',
    date: end,
    notes: 'Synthetic observation',
    ...overrides,
  };
}

function log(overrides = {}) {
  return {
    id: 'log-a',
    patientMedicationId: 'patient-med-a',
    takenAt: '2020-02-01T08:00:00',
    dose: 1,
    unit: 'mg',
    ...overrides,
  };
}

function occurrence(overrides = {}) {
  return {
    id: 'occurrence-a',
    patientMedicationId: 'patient-med-a',
    medicationName: 'Synthetic Medication',
    scheduledAt: '2020-02-01T08:00:00',
    dose: 1,
    unit: 'mg',
    ...overrides,
  };
}

beforeEach(() => {
  SafeAreaView.mockImplementation(
    ({ children, edges, ...props }) =>
      React.createElement(View, props, children)
  );

  mockPatientMedications.splice(0);
  mockMedicationLogs.splice(0);
  mockPatientTreatments.splice(0);
  mockTreatmentNotes.splice(0);
});

// ==================================================
// TEST HELPERS
// ==================================================

async function mount(Component, props = {}) {
  return await render(
    React.createElement(Component, props)
  );
}

async function press(view, name, role = 'button') {
  const control = await view.findByRole(role, { name });

  await fireEvent.press(control);
}

async function fill(view, label, value) {
  await fireEvent.changeText(
    await view.findByLabelText(label),
    value
  );
}

async function select(view, current, next) {
  await press(view, current);

  // The current option may appear both in the trigger
  // and in the expanded menu.
  const options = view.getAllByRole('button', {
    name: next,
  });

  await fireEvent.press(options[options.length - 1]);
}

async function expectText(view, value) {
  expect(await view.findByText(value)).toBeTruthy();
}

async function medForm(overrides = {}) {
  const onSave = jest.fn();
  const onCancel = jest.fn();

  const view = await mount(MedicationForm, {
    visible: true,
    mode: 'create',
    medicationDefinitions: medDefinitions,
    onSave,
    onCancel,
    ...overrides,
  });

  return { view, onSave, onCancel };
}

async function fillMedication(
  view,
  name = 'Custom Test Medication',
  dose = '2'
) {
  await fill(view, 'Custom medication name', name);
  await fill(view, 'Dose amount', dose);
  await fill(view, 'Start date (YYYY-MM-DD)', start);
}

async function treatmentForm(overrides = {}) {
  const onSave = jest.fn();
  const onCancel = jest.fn();

  const view = await mount(TreatmentForm, {
    visible: true,
    mode: 'create',
    treatmentDefinitions,
    relatedNotes: [],
    onSave,
    onCancel,
    ...overrides,
  });

  return { view, onSave, onCancel };
}

async function fillTreatment(
  view,
  name = 'Custom Test Treatment',
  date = start
) {
  await fill(view, 'Custom treatment name', name);
  await fill(view, 'Date started (YYYY-MM-DD)', date);
}

async function logForm(overrides = {}) {
  const onSave = jest.fn();
  const onCancel = jest.fn();

  const view = await mount(MedicationLog, {
    visible: true,
    medication: medication(),
    scheduledOccurrences: [occurrence()],
    existingLogs: [],
    onSave,
    onCancel,
    ...overrides,
  });

  return { view, onSave, onCancel };
}

async function noteForm(overrides = {}) {
  const onSave = jest.fn();
  const onCancel = jest.fn();

  const view = await mount(TreatmentNote, {
    visible: true,
    mode: 'create',
    treatmentName: 'Synthetic Treatment',
    treatmentStartDate: start,
    onSave,
    onCancel,
    ...overrides,
  });

  return { view, onSave, onCancel };
}

// ==================================================
// 1. MEDICATION SELECTOR
// ==================================================

test('medication selector groups catalog entries and returns selected ID',
  async () => {
    const onSelect = jest.fn();

    const view = await mount(MedicationSelector, {
      medications: medDefinitions,
      selectedMedicationId: 'definition-a',
      onSelectMedicationId: onSelect,
    });

    await expectText(view, 'Test Brand');
    await expectText(view, 'No listed brand names');

    expect(view.getByRole('button', {
      name: /Test catalog medication A/,
    }).props.accessibilityState.selected).toBe(true);

    await press(view, /Test catalog medication B/);

    expect(onSelect)
      .toHaveBeenLastCalledWith('definition-b');

    await press(view, /Other medication/);

    expect(onSelect).toHaveBeenLastCalledWith(null);
  }
);

test('empty medication catalog still supports custom entries',
  async () => {
    const onSelect = jest.fn();

    const view = await mount(MedicationSelector, {
      medications: [],
      selectedMedicationId: null,
      onSelectMedicationId: onSelect,
    });

    await expectText(view, 'No medications available.');

    await press(view, /Other medication/);

    expect(onSelect).toHaveBeenCalledWith(null);
  }
);

// ==================================================
// 2. MEDICATION FORM
// ==================================================

test('medication form rejects missing required fields',
  async () => {
    const { view, onSave } = await medForm();

    await press(view, 'Save Medication');

    for (const message of [
      'Select a medication or provide a custom name.',
      'Dose amount must be a positive number.',
      'Enter a valid start date (YYYY-MM-DD).',
    ]) {
      await expectText(view, message);
    }

    expect(onSave).not.toHaveBeenCalled();
  }
);

test.each(['0', '-1', 'invalid', 'Infinity'])(
  'medication rejects invalid dose %s',
  async dose => {
    const { view, onSave } = await medForm();

    await fillMedication(
      view, 'Custom Test Medication', dose
    );

    await press(view, 'Save Medication');

    await expectText(
      view,
      'Dose amount must be a positive number.'
    );

    expect(onSave).not.toHaveBeenCalled();
  }
);

test.each([
  'not-a-date',
  '2020-02-30',
  '2020-13-01',
])('medication rejects invalid calendar date %s',
  async date => {
    const { view, onSave } = await medForm();

    await fillMedication(view);

    await fill(
      view, 'Start date (YYYY-MM-DD)', date
    );

    await press(view, 'Save Medication');

    await expectText(
      view,
      'Enter a valid start date (YYYY-MM-DD).'
    );

    expect(onSave).not.toHaveBeenCalled();
  }
);

test('custom daily medication produces a normalized record',
  async () => {
    const { view, onSave } = await medForm();

    await fillMedication(view, '  Synthetic Entry  ', '2.5');

    await fill(
      view,
      '1, Scheduled time (HH:MM)',
      '09:30'
    );

    await fill(
      view,
      'Prescription notes (optional)',
      '  Test note  '
    );

    await press(view, 'Save Medication');

    expect(onSave).toHaveBeenCalledTimes(1);

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        id: expect.stringMatching(/^pm-/),
        name: 'Synthetic Entry',
        dose: 2.5,
        unit: 'mg',
        schedule: {
          type: 'daily',
          times: ['09:30'],
        },
        startDate: start,
        notes: 'Test note',
        remindersEnabled: true,
        isActive: true,
      })
    );
  }
);

test('catalog medication retains its definition ID',
  async () => {
    const { view, onSave } = await medForm();

    await press(view, /Test catalog medication A/);

    expect(view.queryByLabelText(
      'Custom medication name'
    )).toBeNull();

    await fill(view, 'Dose amount', '1');
    await fill(view, 'Start date (YYYY-MM-DD)', start);

    await select(view, 'mg', 'mcg');

    await press(view, 'Save Medication');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        medicationId: 'definition-a',
        name: 'Test catalog medication A',
        unit: 'mcg',
      })
    );
  }
);

test('custom dose unit must not be empty',
  async () => {
    const { view, onSave } = await medForm();

    await fillMedication(view);

    await select(view, 'mg', 'Other');

    await press(view, 'Save Medication');

    await expectText(
      view,
      'Select a dose unit or enter a custom unit.'
    );

    expect(onSave).not.toHaveBeenCalled();

    await fill(view, 'Custom unit', '  test-unit  ');

    await press(view, 'Save Medication');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        unit: 'test-unit',
      })
    );
  }
);

test.each([
  ['Twice daily', ['08:00', '18:00']],
  ['Three times daily', ['08:00', '13:00', '18:00']],
])('medication supports %s schedule',
  async (frequency, times) => {
    const { view, onSave } = await medForm();

    await fillMedication(view);

    await select(view, 'Once daily', frequency);

    for (let i = 0; i < times.length; i++) {
      await fill(
        view,
        `${i + 1}, Scheduled time (HH:MM)`,
        times[i]
      );
    }

    await press(view, 'Save Medication');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        schedule: { type: 'daily', times },
      })
    );
  }
);

test('medication rejects duplicate daily scheduled times',
  async () => {
    const { view, onSave } = await medForm();

    await fillMedication(view);

    await select(view, 'Once daily', 'Twice daily');

    await fill(
      view,
      '1, Scheduled time (HH:MM)',
      '08:00'
    );

    await fill(
      view,
      '2, Scheduled time (HH:MM)',
      '08:00'
    );

    await press(view, 'Save Medication');

    await expectText(
      view,
      'Duplicate scheduled times are not allowed.'
    );

    expect(onSave).not.toHaveBeenCalled();
  }
);

test('medication rejects invalid scheduled time',
  async () => {
    const { view, onSave } = await medForm();

    await fillMedication(view);

    await fill(
      view,
      '1, Scheduled time (HH:MM)',
      '25:99'
    );

    await press(view, 'Save Medication');

    await expectText(
      view,
      'Provide valid HH:MM times for all schedule entries.'
    );

    expect(onSave).not.toHaveBeenCalled();
  }
);

test('weekly schedule stores the chosen weekday and time',
  async () => {
    const { view, onSave } = await medForm();

    await fillMedication(view);

    await select(view, 'Once daily', 'Weekly');
    await select(view, 'Monday', 'Friday');

    await fill(
      view, 'Scheduled time (HH:MM)', '10:15'
    );

    await press(view, 'Save Medication');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        schedule: {
          type: 'weekly',
          days: [5],
          times: ['10:15'],
        },
      })
    );
  }
);

test('weekly medication rejects invalid time',
  async () => {
    const { view, onSave } = await medForm();

    await fillMedication(view);

    await select(view, 'Once daily', 'Weekly');

    await fill(
      view, 'Scheduled time (HH:MM)', 'invalid'
    );

    await press(view, 'Save Medication');

    await expectText(
      view,
      'Provide a valid weekly time in HH:MM format.'
    );

    expect(onSave).not.toHaveBeenCalled();
  }
);

test('as-needed medications do not enable scheduled reminders',
  async () => {
    const { view, onSave } = await medForm();

    await fillMedication(view);

    await select(view, 'Once daily', 'As needed');

    expect(view.getByRole('switch')).toBeDisabled();

    await expectText(
      view, 'Disabled for this schedule'
    );

    await press(view, 'Save Medication');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        schedule: { type: 'as-needed' },
        remindersEnabled: false,
      })
    );
  }
);

test('custom medication schedule requires instructions',
  async () => {
    const { view, onSave } = await medForm();

    await fillMedication(view);

    await select(view, 'Once daily', 'Custom');

    await press(view, 'Save Medication');

    await expectText(
      view,
      'Custom frequency instructions are required.'
    );

    expect(onSave).not.toHaveBeenCalled();

    await fill(
      view,
      'Custom frequency instructions',
      '  Synthetic schedule instruction  '
    );

    await press(view, 'Save Medication');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        schedule: {
          type: 'custom',
          instructions: 'Synthetic schedule instruction',
        },
        remindersEnabled: false,
      })
    );
  }
);

test('medication reminder preference can be disabled',
  async () => {
    const { view, onSave } = await medForm();

    await fillMedication(view);

    await fireEvent.press(view.getByRole('switch'));

    expect(view.getByRole('switch')
      .props.accessibilityState.checked).toBe(false);

    await press(view, 'Save Medication');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        remindersEnabled: false,
      })
    );
  }
);

test.each([
  { type: 'daily', times: ['08:00'] },
  { type: 'daily', times: ['08:00', '18:00'] },
  { type: 'daily', times: ['08:00', '13:00', '18:00'] },
  { type: 'weekly', days: [3], times: ['10:00'] },
  { type: 'as-needed' },
  { type: 'custom', instructions: 'Synthetic schedule' },
])('editing medication preserves existing schedule %j',
  async schedule => {
    const initial = medication({
      schedule,
      unit: 'custom-test-unit',
      isActive: false,
      endDate: end,
      remindersEnabled:
        schedule.type === 'daily' ||
        schedule.type === 'weekly',
    });

    const { view, onSave } = await medForm({
      mode: 'edit',
      initialMedication: initial,
    });

    await expectText(view, 'Edit Medication');

    expect(view.getByLabelText(
      'Custom unit'
    ).props.value).toBe('custom-test-unit');

    await fill(view, 'Dose amount', '3');

    await press(view, 'Save Medication');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        id: initial.id,
        dose: 3,
        schedule,
        unit: 'custom-test-unit',
        isActive: false,
        endDate: end,
      })
    );
  }
);

test('editing known medication preserves catalog selection',
  async () => {
    const { view, onSave } = await medForm({
      mode: 'edit',
      initialMedication: medication({
        medicationId: 'definition-a',
        name: 'Test catalog medication A',
        notes: 'Saved test note',
      }),
    });

    expect(view.queryByLabelText(
      'Custom medication name'
    )).toBeNull();

    expect(view.getByLabelText(
      'Prescription notes (optional)'
    ).props.value).toBe('Saved test note');

    await press(view, 'Save Medication');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        medicationId: 'definition-a',
        notes: 'Saved test note',
      })
    );
  }
);

test('cancel medication form does not save a record',
  async () => {
    const { view, onSave, onCancel } = await medForm();

    await press(view, 'Cancel');

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  }
);

// ==================================================
// 3. MEDICATION DOSE LOG
// ==================================================

test('manual medication log rejects invalid date, dose and unit',
  async () => {
    const { view, onSave } = await logForm();

    await fill(view, 'Date taken (YYYY-MM-DD)', 'invalid');
    await fill(view, 'Actual amount', '0');
    await fill(view, 'Actual unit', ' ');

    await press(view, 'Save Dose');

    for (const message of [
      'Enter a valid date and time.',
      'Dose must be a positive number.',
      'Dose unit is required.',
    ]) {
      await expectText(view, message);
    }

    expect(onSave).not.toHaveBeenCalled();
  }
);

test('manual medication log rejects invalid time',
  async () => {
    const { view, onSave } = await logForm();

    await fill(view, 'Time taken (HH:MM)', '24:99');

    await press(view, 'Save Dose');

    await expectText(view, 'Enter a valid date and time.');

    expect(onSave).not.toHaveBeenCalled();
  }
);

test('manual medication log rejects future dose timestamp',
  async () => {
    const { view, onSave } = await logForm();

    await fill(view, 'Date taken (YYYY-MM-DD)', future);

    await press(view, 'Save Dose');

    await expectText(
      view, 'Dose time cannot be in the future.'
    );

    expect(onSave).not.toHaveBeenCalled();
  }
);

test.each(['-1', 'NaN', 'Infinity'])(
  'manual medication log rejects invalid amount %s',
  async dose => {
    const { view, onSave } = await logForm();

    await fill(view, 'Actual amount', dose);

    await press(view, 'Save Dose');

    await expectText(
      view, 'Dose must be a positive number.'
    );

    expect(onSave).not.toHaveBeenCalled();
  }
);

test('manual medication log stores normalized timestamp and notes',
  async () => {
    const { view, onSave } = await logForm();

    await fill(view, 'Date taken (YYYY-MM-DD)', end);
    await fill(view, 'Time taken (HH:MM)', '09:30');
    await fill(view, 'Actual amount', '2.5');
    await fill(view, 'Actual unit', ' test-unit ');
    await fill(view, 'Notes (optional)', ' Test log ');

    await press(view, 'Save Dose');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        patientMedicationId: 'patient-med-a',
        takenAt: new Date(
          `${end}T09:30:00`
        ).toISOString(),
        dose: 2.5,
        unit: 'test-unit',
        notes: 'Test log',
        scheduledOccurrenceId: undefined,
      })
    );
  }
);

test('dose record can be associated with a scheduled occurrence',
  async () => {
    const { view, onSave } = await logForm();

    await select(
      view, 'None', '2020-02-01 08:00:00'
    );

    await press(view, 'Save Dose');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        scheduledOccurrenceId: 'occurrence-a',
        scheduledAt: '2020-02-01T08:00:00',
      })
    );
  }
);

test('duplicate scheduled dose is rejected',
  async () => {
    const { view, onSave } = await logForm({
      existingLogs: [
        log({
          scheduledOccurrenceId: 'occurrence-a',
        }),
      ],
    });

    await select(
      view, 'None', '2020-02-01 08:00:00'
    );

    await press(view, 'Save Dose');

    await expectText(
      view,
      'A dose is already recorded for this scheduled occurrence.'
    );

    expect(onSave).not.toHaveBeenCalled();

    await select(
      view, '2020-02-01 08:00:00', 'None'
    );

    await press(view, 'Save Dose');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        scheduledOccurrenceId: undefined,
      })
    );
  }
);

test('cancelling dose entry preserves existing records',
  async () => {
    const { view, onSave, onCancel } = await logForm();

    await press(view, 'Cancel');

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  }
);

// ==================================================
// 4. MEDICATION CARD AND HISTORY
// ==================================================

function medicationActions() {
  return {
    onEdit: jest.fn(),
    onManualLog: jest.fn(),
    onToggleReminder: jest.fn(),
    onDeactivate: jest.fn(),
    onReactivate: jest.fn(),
  };
}

test('active medication card dispatches the correct record ID',
  async () => {
    const actions = medicationActions();

    const view = await mount(MedicationCard, {
      medication: medication({
        notes: 'Synthetic note',
      }),
      ...actions,
    });

    await expectText(view, 'Notes: Synthetic note');

    await expectText(
      view, 'Reminders: Enabled (simulated)'
    );

    for (const [label, fn] of [
      ['Edit', actions.onEdit],
      ['Log Dose', actions.onManualLog],
      ['Toggle Reminder', actions.onToggleReminder],
      ['Deactivate', actions.onDeactivate],
    ]) {
      await press(view, label);

      expect(fn)
        .toHaveBeenCalledWith('patient-med-a');
    }
  }
);

test('inactive medication can be reactivated',
  async () => {
    const actions = medicationActions();

    const view = await mount(MedicationCard, {
      medication: medication({
        isActive: false,
        remindersEnabled: false,
      }),
      ...actions,
    });

    await expectText(view, 'Reminders: Disabled');

    await press(view, 'Reactivate');

    expect(actions.onReactivate)
      .toHaveBeenCalledWith('patient-med-a');
  }
);

test.each([
  { type: 'as-needed' },
  { type: 'custom', instructions: 'Test schedule' },
])('unsupported reminder schedule disables its control %j',
  async schedule => {
    const actions = medicationActions();

    const view = await mount(MedicationCard, {
      medication: medication({ schedule }),
      ...actions,
    });

    await expectText(
      view,
      'Reminders: Not available for this schedule'
    );

    expect(view.getByRole('button', {
      name: 'Toggle Reminder',
    })).toBeDisabled();

    await press(view, 'Toggle Reminder');

    expect(actions.onToggleReminder)
      .not.toHaveBeenCalled();
  }
);

test.each([false, true])(
  'scheduled dose card supports recorded state %s',
  async isTaken => {
    const onMarkTaken = jest.fn();
    const onUndoTaken = jest.fn();

    const view = await mount(MedicationDoseCard, {
      medication: medication(),
      scheduledOccurrenceId: 'occurrence-a',
      scheduledAt: '2020-02-01T08:00:00',
      isTaken,
      onMarkTaken,
      onUndoTaken,
    });

    await expectText(
      view, isTaken ? 'Taken' : 'Not recorded'
    );

    await press(
      view,
      isTaken
        ? 'Undo recorded dose'
        : 'Mark dose as taken'
    );

    const expected = isTaken
      ? onUndoTaken
      : onMarkTaken;

    const other = isTaken
      ? onMarkTaken
      : onUndoTaken;

    expect(expected)
      .toHaveBeenCalledWith('occurrence-a');

    expect(other).not.toHaveBeenCalled();
  }
);

function historyProps(overrides = {}) {
  return {
    logs: [],
    medications: [medication()],
    selectedMedicationId: 'all',
    onChangeSelectedMedicationId: jest.fn(),
    filterMenuOpen: false,
    onToggleFilterMenu: jest.fn(),
    ...overrides,
  };
}

test('empty medication history displays a useful empty state',
  async () => {
    const view = await mount(
      MedicationHistory,
      historyProps()
    );

    await expectText(
      view, 'No medication logs available.'
    );
  }
);

test('medication history displays logs, notes and missing-record fallback',
  async () => {
    const view = await mount(
      MedicationHistory,
      historyProps({
        logs: [
          log({ notes: 'Synthetic log note' }),
          log({
            id: 'log-b',
            patientMedicationId: 'unknown-med',
            takenAt: '2020-02-02T09:00:00',
          }),
        ],
      })
    );

    await expectText(view, 'Synthetic Medication');
    await expectText(view, 'Medication');
    await expectText(view, 'Notes: Synthetic log note');
  }
);

test('history filter dispatches all and individual medication selections',
  async () => {
    const props = historyProps({
      filterMenuOpen: true,
      logs: [log()],
    });

    const view = await mount(
      MedicationHistory,
      props
    );

    const allButtons = view.getAllByRole('button', {
      name: 'All medications',
    });

    await fireEvent.press(allButtons[0]);

    expect(props.onToggleFilterMenu)
      .toHaveBeenCalledTimes(1);

    await fireEvent.press(allButtons[1]);

    expect(props.onChangeSelectedMedicationId)
      .toHaveBeenLastCalledWith('all');

    await press(view, 'Synthetic Medication');

    expect(props.onChangeSelectedMedicationId)
      .toHaveBeenLastCalledWith('patient-med-a');
  }
);

test('history filter excludes unrelated medication logs',
  async () => {
    const view = await mount(
      MedicationHistory,
      historyProps({
        selectedMedicationId: 'patient-med-a',
        medications: [
          medication(),
          medication({
            id: 'other-med',
            name: 'Other Synthetic Medication',
          }),
        ],
        logs: [
          log({ notes: 'Selected record' }),
          log({
            id: 'other-log',
            patientMedicationId: 'other-med',
            notes: 'Unrelated record',
          }),
        ],
      })
    );

    await expectText(view, 'Notes: Selected record');

    expect(view.queryByText(
      'Notes: Unrelated record'
    )).toBeNull();
  }
);

// ==================================================
// 5. MEDICATION SCREEN INTEGRATION
// ==================================================

test('medication screen exposes empty views when no records exist',
  async () => {
    const view = await mount(MedicationsScreen);

    await expectText(view, 'No scheduled doses today.');

    await press(view, 'My Medications');

    await expectText(view, 'No active medications.');

    await press(view, 'History');

    await expectText(view, 'No medication logs available.');
  }
);

test('marking and undoing a scheduled dose updates the overview',
  async () => {
    mockPatientMedications.push(medication());

    const view = await mount(MedicationsScreen);

    await expectText(view, 'Taken today: 0 of 1');

    await press(view, 'Mark dose as taken');

    await expectText(view, 'Taken today: 1 of 1');
    await expectText(view, '100% of scheduled doses recorded');

    await press(view, 'Undo recorded dose');

    await expectText(view, 'Taken today: 0 of 1');
  }
);

test('adding a medication through the real form updates the page',
  async () => {
    const view = await mount(MedicationsScreen);

    await press(view, 'Add Medication');

    await fillMedication(
      view, 'New Synthetic Medication', '2'
    );

    await press(view, 'Save Medication');

    await expectText(view, 'Active medications: 1');

    await press(view, 'My Medications');

    await expectText(view, 'New Synthetic Medication');
    await expectText(view, 'Dose: 2 mg');
  }
);

test('editing medication changes its existing record',
  async () => {
    mockPatientMedications.push(medication());

    const view = await mount(MedicationsScreen);

    await press(view, 'My Medications');
    await press(view, 'Edit');

    await fill(
      view, 'Custom medication name', 'Updated Test Name'
    );

    await fill(view, 'Dose amount', '3');

    await press(view, 'Save Medication');

    await expectText(view, 'Updated Test Name');
    await expectText(view, 'Dose: 3 mg');
    await expectText(view, 'Active medications: 1');

    expect(view.queryByText(
      'Synthetic Medication'
    )).toBeNull();
  }
);

test('deactivation and reactivation update active medication count',
  async () => {
    mockPatientMedications.push(medication());

    const view = await mount(MedicationsScreen);

    await press(view, 'My Medications');
    await press(view, 'Deactivate');

    await expectText(view, 'Active medications: 0');
    await expectText(view, 'Inactive Medications');

    await press(view, 'Reactivate');

    await expectText(view, 'Active medications: 1');

    expect(view.queryByText(
      'Inactive Medications'
    )).toBeNull();
  }
);

test('medication screen toggles supported reminders',
  async () => {
    mockPatientMedications.push(medication());

    const view = await mount(MedicationsScreen);

    await press(view, 'My Medications');

    await expectText(
      view, 'Reminders: Enabled (simulated)'
    );

    await press(view, 'Toggle Reminder');

    await expectText(view, 'Reminders: Disabled');

    await press(view, 'Toggle Reminder');

    await expectText(
      view, 'Reminders: Enabled (simulated)'
    );
  }
);

test('manual dose entry becomes visible in medication history',
  async () => {
    mockPatientMedications.push(medication());

    const view = await mount(MedicationsScreen);

    await press(view, 'My Medications');
    await press(view, 'Log Dose');

    await fill(view, 'Date taken (YYYY-MM-DD)', end);
    await fill(view, 'Time taken (HH:MM)', '10:00');

    await fill(
      view, 'Notes (optional)', 'Manual test record'
    );

    await press(view, 'Save Dose');

    await press(view, 'History');

    await expectText(view, 'Notes: Manual test record');
  }
);

test('canceling manual dose entry closes the medication log modal',
  async () => {
    mockPatientMedications.push(medication());

    const view = await mount(MedicationsScreen);

    await press(view, 'My Medications');
    await press(view, 'Log Dose');

    expect(view.getByLabelText('Date taken (YYYY-MM-DD)'))
      .toBeTruthy();

    await press(view, 'Cancel');

    expect(view.queryByLabelText('Date taken (YYYY-MM-DD)'))
      .toBeNull();
    expect(mockMedicationLogs).toHaveLength(0);
  }
);

test('medication page applies and clears its history filter',
  async () => {
    mockPatientMedications.push(
      medication(),
      medication({
        id: 'patient-med-b',
        name: 'Second Synthetic Medication',
      })
    );

    mockMedicationLogs.push(
      log({ notes: 'First log record' }),
      log({
        id: 'log-b',
        patientMedicationId: 'patient-med-b',
        notes: 'Second log record',
      })
    );

    const view = await mount(MedicationsScreen);

    await press(view, 'History');

    await select(
      view,
      'All medications',
      'Second Synthetic Medication'
    );

    await expectText(view, 'Notes: Second log record');

    expect(view.queryByText(
      'Notes: First log record'
    )).toBeNull();

    await select(
      view,
      'Second Synthetic Medication',
      'All medications'
    );

    await expectText(view, 'Notes: First log record');
  }
);

test('medication page cancellation does not create a record',
  async () => {
    const view = await mount(MedicationsScreen);

    await press(view, 'Add Medication');

    await press(view, 'Cancel');

    await expectText(view, 'Active medications: 0');
  }
);

// ==================================================
// 6. TREATMENT SELECTOR AND FORM
// ==================================================

test('treatment selector returns selected and custom IDs',
  async () => {
    const onSelect = jest.fn();

    const view = await mount(TreatmentSelector, {
      treatments: treatmentDefinitions,
      selectedTreatmentId: 'treatment-a',
      onSelectTreatmentId: onSelect,
    });

    expect(view.getByRole('button', {
      name: 'Test catalog treatment A',
    }).props.accessibilityState.selected).toBe(true);

    await press(view, 'Test catalog treatment B');

    expect(onSelect)
      .toHaveBeenLastCalledWith('treatment-b');

    await press(view, 'Other treatment');

    expect(onSelect).toHaveBeenLastCalledWith(null);
  }
);

test('treatment form rejects missing treatment name and start date',
  async () => {
    const { view, onSave } = await treatmentForm();

    await press(view, 'Save Treatment');

    await expectText(
      view,
      'Select a treatment or enter a custom treatment name.'
    );

    await expectText(
      view,
      'Enter a valid start date (YYYY-MM-DD).'
    );

    expect(onSave).not.toHaveBeenCalled();
  }
);

test.each([
  ['invalid', 'Enter a valid start date (YYYY-MM-DD).'],
  ['2020-02-30', 'Enter a valid start date (YYYY-MM-DD).'],
  ['2020-13-01', 'Enter a valid start date (YYYY-MM-DD).'],
  [future, 'Start date cannot be in the future.'],
])('treatment validates start date %s',
  async (date, message) => {
    const { view, onSave } = await treatmentForm();

    await fillTreatment(
      view, 'Custom Test Treatment', date
    );

    await press(view, 'Save Treatment');

    await expectText(view, message);

    expect(onSave).not.toHaveBeenCalled();
  }
);

test('ongoing treatment saves optional expected end date',
  async () => {
    const { view, onSave } = await treatmentForm();

    await fillTreatment(view, '  Test Treatment  ');

    await fill(
      view,
      'Expected end date (optional)',
      future
    );

    await press(view, 'Save Treatment');

    expect(onSave).toHaveBeenCalledWith({
      treatmentId: undefined,
      name: 'Test Treatment',
      startDate: start,
      status: 'ongoing',
      expectedEndDate: future,
      endDate: undefined,
    });
  }
);

test.each([
  [
    'invalid',
    'Enter a valid expected end date (YYYY-MM-DD).',
  ],
  [
    '2019-01-01',
    'Expected end date cannot be earlier than start date.',
  ],
])('treatment rejects invalid expected end date %s',
  async (date, message) => {
    const { view, onSave } = await treatmentForm();

    await fillTreatment(view);

    await fill(
      view,
      'Expected end date (optional)',
      date
    );

    await press(view, 'Save Treatment');

    await expectText(view, message);

    expect(onSave).not.toHaveBeenCalled();
  }
);

test.each([
  ['Completed', 'completed'],
  ['Discontinued', 'discontinued'],
])('treatment records terminal status %s',
  async (label, status) => {
    const { view, onSave } = await treatmentForm();

    await fillTreatment(view);

    await select(view, 'Ongoing', label);

    await fill(
      view, 'Actual end date (YYYY-MM-DD)', end
    );

    await press(view, 'Save Treatment');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        status,
        endDate: end,
        expectedEndDate: undefined,
      })
    );
  }
);

test.each([
  ['', 'Enter a valid end date (YYYY-MM-DD).'],
  ['invalid', 'Enter a valid end date (YYYY-MM-DD).'],
  [
    '2019-01-01',
    'End date cannot be earlier than start date.',
  ],
  [future, 'End date cannot be in the future.'],
])('completed treatment validates end date %s',
  async (date, message) => {
    const { view, onSave } = await treatmentForm();

    await fillTreatment(view);

    await select(view, 'Ongoing', 'Completed');

    await fill(
      view, 'Actual end date (YYYY-MM-DD)', date
    );

    await press(view, 'Save Treatment');

    await expectText(view, message);

    expect(onSave).not.toHaveBeenCalled();
  }
);

test('treatment creation stores the selected catalog ID',
  async () => {
    const { view, onSave } = await treatmentForm();

    await press(view, 'Test catalog treatment A');

    expect(view.queryByLabelText(
      'Custom treatment name'
    )).toBeNull();

    await fill(view, 'Date started (YYYY-MM-DD)', start);

    await press(view, 'Save Treatment');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        treatmentId: 'treatment-a',
        name: 'Test catalog treatment A',
      })
    );
  }
);

test('treatment form supports returning from catalog to custom name',
  async () => {
    const { view, onSave } = await treatmentForm();

    await press(view, 'Test catalog treatment A');

    await press(view, 'Other treatment');

    await fillTreatment(view);

    await press(view, 'Save Treatment');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        treatmentId: undefined,
        name: 'Custom Test Treatment',
      })
    );
  }
);

test('initial treatment note is saved with the new treatment',
  async () => {
    const { view, onSave } = await treatmentForm();

    await fillTreatment(view);

    await fill(
      view,
      'Initial side effect note (optional)',
      '  Initial synthetic observation  '
    );

    await press(view, 'Save Treatment');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        initialNote: {
          date: toLocalDateKey(new Date()),
          notes: 'Initial synthetic observation',
        },
      })
    );
  }
);

test('editing treatment cannot move its start after existing notes',
  async () => {
    const { view, onSave } = await treatmentForm({
      mode: 'edit',
      initialTreatment: treatment(),
      relatedNotes: [note()],
    });

    await fill(
      view, 'Date started (YYYY-MM-DD)', '2020-03-01'
    );

    await press(view, 'Update Treatment');

    await expectText(
      view,
      'Start date cannot be after existing note dates. Update notes first.'
    );

    expect(onSave).not.toHaveBeenCalled();
  }
);

test('editing existing treatment preserves its catalog association',
  async () => {
    const { view, onSave } = await treatmentForm({
      mode: 'edit',
      initialTreatment: treatment({
        treatmentId: 'treatment-a',
        name: 'Test catalog treatment A',
        expectedEndDate: future,
      }),
    });

    await press(view, 'Update Treatment');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        treatmentId: 'treatment-a',
        expectedEndDate: future,
        status: 'ongoing',
      })
    );
  }
);

test('ending treatment restricts status and prevents start date editing',
  async () => {
    const { view, onSave } = await treatmentForm({
      mode: 'end',
      initialTreatment: treatment(),
    });

    await expectText(view, 'End Treatment');

    expect(view.queryByRole('button', {
      name: 'Test catalog treatment A',
    })).toBeNull();
    await expectText(view, 'Synthetic Treatment');

    expect(view.getByLabelText(
      'Date started (YYYY-MM-DD)'
    ).props.editable).toBe(false);

    await press(view, 'Completed');

    expect(view.queryByRole('button', {
      name: 'Ongoing',
    })).toBeNull();

    await press(view, 'Discontinued');

    await fill(
      view, 'Actual end date (YYYY-MM-DD)', end
    );

    await press(view, 'Confirm End');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Synthetic Treatment',
        status: 'discontinued',
        startDate: start,
        endDate: end,
      })
    );
  }
);

test('cancel treatment form does not save a record',
  async () => {
    const { view, onSave, onCancel } = await treatmentForm();

    await press(view, 'Cancel');

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  }
);

// ==================================================
// 7. TREATMENT NOTE FORM
// ==================================================

test.each([
  ['invalid', 'Enter a valid date (YYYY-MM-DD).'],
  ['2020-02-30', 'Enter a valid date (YYYY-MM-DD).'],
  ['2020-13-01', 'Enter a valid date (YYYY-MM-DD).'],
  [future, 'Note date cannot be in the future.'],
  [
    '2019-12-31',
    'Note date cannot be earlier than treatment start date.',
  ],
])('treatment note validates date %s',
  async (date, message) => {
    const { view, onSave } = await noteForm();

    await fill(
      view, 'Date experienced (YYYY-MM-DD)', date
    );

    await fill(
      view, 'Side effect description', 'Test observation'
    );

    await press(view, 'Save Note');

    await expectText(view, message);

    expect(onSave).not.toHaveBeenCalled();
  }
);

test('blank treatment note is rejected',
  async () => {
    const { view, onSave } = await noteForm();

    await fill(
      view, 'Side effect description', '   '
    );

    await press(view, 'Save Note');

    await expectText(
      view,
      'Side effect description is required.'
    );

    expect(onSave).not.toHaveBeenCalled();
  }
);

test('new treatment note saves normalized description',
  async () => {
    const { view, onSave } = await noteForm();

    await fill(
      view, 'Date experienced (YYYY-MM-DD)', end
    );

    await fill(
      view,
      'Side effect description',
      '  Synthetic observation  '
    );

    await press(view, 'Save Note');

    expect(onSave).toHaveBeenCalledWith({
      date: end,
      notes: 'Synthetic observation',
    });
  }
);

test('edit treatment note initializes existing values',
  async () => {
    const { view, onSave } = await noteForm({
      mode: 'edit',
      initialNote: note(),
    });

    await expectText(view, 'Edit Side Effect Note');

    expect(view.getByLabelText(
      'Date experienced (YYYY-MM-DD)'
    ).props.value).toBe(end);

    expect(view.getByLabelText(
      'Side effect description'
    ).props.value).toBe('Synthetic observation');

    await fill(
      view,
      'Side effect description',
      'Updated observation'
    );

    await press(view, 'Update Note');

    expect(onSave).toHaveBeenCalledWith({
      date: end,
      notes: 'Updated observation',
    });
  }
);

test('cancel treatment note does not save',
  async () => {
    const { view, onSave, onCancel } = await noteForm();

    await press(view, 'Cancel');

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  }
);

// ==================================================
// 8. TREATMENT CARD AND DETAILS
// ==================================================

test.each([
  treatment(),
  treatment({ expectedEndDate: future }),
  treatment({ status: 'completed', endDate: end }),
  treatment({ status: 'discontinued' }),
  treatment({ startDate: 'invalid-date' }),
])('treatment card renders record and opens its details',
  async record => {
    const onViewDetails = jest.fn();

    const view = await mount(TreatmentCard, {
      treatment: record,
      noteCount: 2,
      onViewDetails,
    });

    await expectText(view, record.name);
    await expectText(view, 'Side effect notes: 2');

    await press(
      view,
      `View treatment details for ${record.name}`
    );

    expect(onViewDetails)
      .toHaveBeenCalledWith(record.id);
  }
);

function detailsProps(overrides = {}) {
  return {
    visible: true,
    treatment: treatment(),
    notes: [],
    onClose: jest.fn(),
    onEditTreatment: jest.fn(),
    onEndTreatment: jest.fn(),
    onAddNote: jest.fn(),
    onEditNote: jest.fn(),
    ...overrides,
  };
}

test('ongoing treatment details exposes edit, add note and end actions',
  async () => {
    const props = detailsProps({
      treatment: treatment({
        expectedEndDate: future,
      }),
    });

    const view = await mount(TreatmentDetails, props);

    await expectText(
      view, 'No side effect notes recorded.'
    );

    for (const [label, fn] of [
      ['Edit Treatment', props.onEditTreatment],
      ['Add Note', props.onAddNote],
      ['End Treatment', props.onEndTreatment],
    ]) {
      await press(view, label);

      expect(fn)
        .toHaveBeenCalledWith('patient-treatment-a');
    }

    await press(view, 'Close');

    expect(props.onClose).toHaveBeenCalledTimes(1);
  }
);

test('historical treatment cannot be ended again',
  async () => {
    const view = await mount(
      TreatmentDetails,
      detailsProps({
        treatment: treatment({
          status: 'completed',
          endDate: end,
        }),
      })
    );

    await expectText(view, 'Status: Completed');

    expect(view.queryByRole('button', {
      name: 'End Treatment',
    })).toBeNull();
  }
);

test('treatment details orders notes newest first and edits correct note',
  async () => {
    const props = detailsProps({
      notes: [
        note({
          id: 'old-note',
          date: start,
          notes: 'Older observation',
        }),
        note({
          id: 'new-note',
          date: end,
          notes: 'Newer observation',
        }),
      ],
    });

    const view = await mount(TreatmentDetails, props);

    await expectText(view, 'Newer observation');
    await expectText(view, 'Older observation');

    const buttons = view.getAllByRole('button', {
      name: 'Edit side effect note',
    });

    await fireEvent.press(buttons[0]);

    expect(props.onEditNote)
      .toHaveBeenCalledWith('new-note');

    await fireEvent.press(buttons[1]);

    expect(props.onEditNote)
      .toHaveBeenCalledWith('old-note');
  }
);

// ==================================================
// 9. TREATMENT SCREEN INTEGRATION
// ==================================================

async function openDetails(
  view,
  name = 'Synthetic Treatment'
) {
  await press(
    view,
    `View treatment details for ${name}`
  );
}

test('treatment screen displays empty current and history views',
  async () => {
    const view = await mount(TreatmentsScreen);

    await expectText(view, 'No current treatments.');

    await press(view, 'History');

    await expectText(view, 'No treatment history yet.');
  }
);

test('creating a treatment updates record count and initial notes',
  async () => {
    const view = await mount(TreatmentsScreen);

    const buttons = view.getAllByRole('button', {
      name: 'Add Treatment',
    });

    await fireEvent.press(buttons[0]);

    await fillTreatment(
      view, 'New Synthetic Treatment'
    );

    await fill(
      view,
      'Initial side effect note (optional)',
      'Initial test observation'
    );

    await press(view, 'Save Treatment');

    await expectText(view, 'Current records: 1');
    await expectText(view, 'Side effect notes: 1');

    await openDetails(view, 'New Synthetic Treatment');

    await expectText(view, 'Initial test observation');
  }
);

test('creating a treatment without an initial note starts with zero notes',
  async () => {
    const view = await mount(TreatmentsScreen);

    await fireEvent.press(view.getAllByRole('button', {
      name: 'Add Treatment',
    })[0]);

    await fillTreatment(view, 'Treatment Without Notes');
    await press(view, 'Save Treatment');

    await expectText(view, 'Current records: 1');
    await expectText(view, 'Side effect notes: 0');
  }
);

test('editing treatment updates the existing record',
  async () => {
    mockPatientTreatments.push(treatment());

    const view = await mount(TreatmentsScreen);

    await openDetails(view);

    await press(view, 'Edit Treatment');

    await fill(
      view, 'Custom treatment name', 'Updated Treatment'
    );

    await press(view, 'Update Treatment');

    await expectText(view, 'Updated Treatment');
    await expectText(view, 'Current records: 1');
  }
);

test('editing a treatment leaves other treatment records unchanged', async () => {
  mockPatientTreatments.push(
    treatment(),
    treatment({ id: 'patient-treatment-b', name: 'Other Synthetic Treatment' })
  );

  const view = await mount(TreatmentsScreen);
  await openDetails(view);
  await press(view, 'Edit Treatment');
  await fill(view, 'Custom treatment name', 'Updated Treatment');
  await press(view, 'Update Treatment');

  await expectText(view, 'Updated Treatment');
  await expectText(view, 'Other Synthetic Treatment');
  await expectText(view, 'Current records: 2');
});

test('ending treatment moves it from current to history',
  async () => {
    mockPatientTreatments.push(treatment());

    const view = await mount(TreatmentsScreen);

    await openDetails(view);

    await press(view, 'End Treatment');

    await fill(
      view, 'Actual end date (YYYY-MM-DD)', end
    );

    await press(view, 'Confirm End');

    await expectText(view, 'Current records: 0');
    await expectText(view, 'Previous records: 1');

    await press(view, 'History');

    await expectText(view, 'Synthetic Treatment');
    await expectText(view, 'Completed');
  }
);

test('adding a treatment note updates its note count and details',
  async () => {
    mockPatientTreatments.push(treatment());

    const view = await mount(TreatmentsScreen);

    await openDetails(view);

    await press(view, 'Add Note');

    await fill(
      view, 'Date experienced (YYYY-MM-DD)', end
    );

    await fill(
      view,
      'Side effect description',
      'New test observation'
    );

    await press(view, 'Save Note');

    await expectText(view, 'Side effect notes: 1');

    await openDetails(view);

    await expectText(view, 'New test observation');
  }
);

test('editing treatment note does not create duplicate records',
  async () => {
    mockPatientTreatments.push(treatment());
    mockTreatmentNotes.push(note());

    const view = await mount(TreatmentsScreen);

    await openDetails(view);

    await press(view, 'Edit side effect note');

    await fill(
      view,
      'Side effect description',
      'Changed test observation'
    );

    await press(view, 'Update Note');

    await expectText(view, 'Side effect notes: 1');

    await openDetails(view);

    await expectText(view, 'Changed test observation');

    expect(view.queryByText(
      'Synthetic observation'
    )).toBeNull();
  }
);

test('editing one treatment note leaves its other note unchanged', async () => {
  mockPatientTreatments.push(treatment());
  mockTreatmentNotes.push(
    note(),
    note({ id: 'note-b', date: '2020-01-15', notes: 'Other synthetic observation' })
  );

  const view = await mount(TreatmentsScreen);
  await openDetails(view);
  const editButtons = view.getAllByRole('button', { name: 'Edit side effect note' });
  expect(editButtons).toHaveLength(2);
  await fireEvent.press(editButtons[0]);
  await fill(view, 'Side effect description', 'Updated synthetic observation');
  await press(view, 'Update Note');

  await expectText(view, 'Side effect notes: 2');
  await openDetails(view);
  await expectText(view, 'Updated synthetic observation');
  await expectText(view, 'Other synthetic observation');
});

test('cancel note editing returns to treatment details',
  async () => {
    mockPatientTreatments.push(treatment());

    const view = await mount(TreatmentsScreen);

    await openDetails(view);

    await press(view, 'Add Note');

    await press(view, 'Cancel');

    await expectText(view, 'Treatment Details');

    await expectText(
      view, 'No side effect notes recorded.'
    );

    await press(view, 'Close');

    await expectText(view, 'Side effect notes: 0');
  }
);

test('treatment history includes completed and discontinued records',
  async () => {
    mockPatientTreatments.push(
      treatment(),
      treatment({
        id: 'historical-b',
        name: 'Discontinued Test Record',
        status: 'discontinued',
        startDate: '2020-03-01',
      }),
      treatment({
        id: 'historical-a',
        name: 'Completed Test Record',
        status: 'completed',
        endDate: end,
      })
    );

    const view = await mount(TreatmentsScreen);

    await expectText(view, 'Current records: 1');
    await expectText(view, 'Previous records: 2');

    await press(view, 'History');

    await expectText(view, 'Completed Test Record');
    await expectText(view, 'Discontinued Test Record');

    expect(view.queryByText(
      'Synthetic Treatment'
    )).toBeNull();
  }
);



// TED_BATCH09_HEALTH

describe('TED Batch09 health boundaries', () => {

  test('invalid device date prevents saving a generated initial note date',
    async () => {
      jest.useFakeTimers();

      try {
        jest.setSystemTime(new Date(Number.NaN));

        const { view, onSave } = await treatmentForm();

        await fillTreatment(view, 'Invalid clock treatment', start);
        await fill(view, 'Initial side effect note (optional)', 'Synthetic note');
        await press(view, 'Save Treatment');

        await expectText(
          view,
          'Initial note date must be valid (YYYY-MM-DD).'
        );
        expect(onSave).not.toHaveBeenCalled();
      } finally {
        jest.useRealTimers();
      }
    }
  );

  test('cancelling manual dose entry preserves existing logs', async () => {
    mockPatientMedications.push(medication());

    mockMedicationLogs.push(log({
      notes: 'Existing synthetic dose record',
    }));

    const view = await mount(MedicationsScreen);

    await press(view, 'My Medications');
    await press(view, 'Log Dose');

    await fill(
      view, 'Notes (optional)', 'Unsaved synthetic dose'
    );

    await press(view, 'Cancel');

    expect(view.queryByLabelText(
      'Date taken (YYYY-MM-DD)'
    )).toBeNull();

    await press(view, 'History');

    await expectText(
      view, 'Notes: Existing synthetic dose record'
    );

    expect(view.queryByText(
      'Notes: Unsaved synthetic dose'
    )).toBeNull();
  });

  test('editing one medication preserves all unrelated records', async () => {
    mockPatientMedications.push(
      medication({
        name: 'First synthetic medication',
      }),
      medication({
        id: 'patient-med-b',
        name: 'Second synthetic medication',
        dose: 7,
      })
    );

    const view = await mount(MedicationsScreen);

    await press(view, 'My Medications');

    await fireEvent.press(
      view.getAllByRole('button', { name: 'Edit' })[0]
    );

    await fill(
      view, 'Custom medication name', 'Updated first medication'
    );

    await fill(view, 'Dose amount', '3');

    await press(view, 'Save Medication');

    await expectText(view, 'Updated first medication');
    await expectText(view, 'Second synthetic medication');
    await expectText(view, 'Dose: 3 mg');
    await expectText(view, 'Dose: 7 mg');
    await expectText(view, 'Active medications: 2');

    expect(view.queryByText(
      'First synthetic medication'
    )).toBeNull();
  });

  test('changing one reminder preserves unrelated medication reminders', async () => {
    mockPatientMedications.push(
      medication({
        name: 'First reminder medication',
      }),
      medication({
        id: 'patient-med-b',
        name: 'Second reminder medication',
      })
    );

    const view = await mount(MedicationsScreen);

    await press(view, 'My Medications');

    expect(view.getAllByText(
      'Reminders: Enabled (simulated)'
    )).toHaveLength(2);

    await fireEvent.press(
      view.getAllByRole('button', {
        name: 'Toggle Reminder',
      })[0]
    );

    expect(view.getAllByText(
      'Reminders: Enabled (simulated)'
    )).toHaveLength(1);

    expect(view.getAllByText(
      'Reminders: Disabled'
    )).toHaveLength(1);
  });

  test('deactivating one medication leaves other records active', async () => {
    mockPatientMedications.push(
      medication({
        name: 'First active medication',
      }),
      medication({
        id: 'patient-med-b',
        name: 'Second active medication',
      })
    );

    const view = await mount(MedicationsScreen);

    await press(view, 'My Medications');

    await fireEvent.press(
      view.getAllByRole('button', {
        name: 'Deactivate',
      })[0]
    );

    await expectText(view, 'Active medications: 1');

    expect(view.getAllByRole('button', {
      name: 'Deactivate',
    })).toHaveLength(1);

    expect(view.getAllByRole('button', {
      name: 'Reactivate',
    })).toHaveLength(1);

    await press(view, 'Reactivate');

    await expectText(view, 'Active medications: 2');

    expect(view.getAllByRole('button', {
      name: 'Deactivate',
    })).toHaveLength(2);

    expect(view.queryByRole('button', {
      name: 'Reactivate',
    })).toBeNull();
  });

  test('empty weekly schedule restores safe weekday and time defaults', async () => {
    const { view, onSave } = await medForm({
      mode: 'edit',

      initialMedication: medication({
        schedule: {
          type: 'weekly',
          days: [],
          times: [],
        },
      }),
    });

    expect(view.getByRole('button', {
      name: 'Monday',
    })).toBeTruthy();

    expect(view.getByLabelText(
      'Scheduled time (HH:MM)'
    ).props.value).toBe('08:00');

    await press(view, 'Save Medication');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        schedule: {
          type: 'weekly',
          days: [1],
          times: ['08:00'],
        },
      })
    );
  });

  test('invalid saved weekday can be corrected through the selector', async () => {
    const { view, onSave } = await medForm({
      mode: 'edit',

      initialMedication: medication({
        schedule: {
          type: 'weekly',
          days: [99],
          times: ['08:00'],
        },
      }),
    });

    await select(view, 'Select day', 'Monday');

    await press(view, 'Save Medication');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        schedule: {
          type: 'weekly',
          days: [1],
          times: ['08:00'],
        },
      })
    );
  });

  test('daily schedule with missing time can be repaired', async () => {
    const { view, onSave } = await medForm({
      mode: 'edit',

      initialMedication: medication({
        schedule: {
          type: 'daily',
          times: [],
        },
      }),
    });

    const input = view.getByLabelText(
      '1, Scheduled time (HH:MM)'
    );

    expect(input.props.value).toBe('');

    await fireEvent.changeText(input, '09:30');

    await press(view, 'Save Medication');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        schedule: {
          type: 'daily',
          times: ['09:30'],
        },
      })
    );
  });

  test('removed medication catalog selection cannot save an empty name', async () => {
    const onSave = jest.fn();

    const props = {
      visible: true,
      mode: 'create',
      medicationDefinitions: medDefinitions,
      onSave,
      onCancel: jest.fn(),
    };

    const view = await mount(MedicationForm, props);

    await press(view, /Test catalog medication A/);

    await fill(view, 'Dose amount', '2');

    await fill(
      view, 'Start date (YYYY-MM-DD)', start
    );

    await view.rerender(
      React.createElement(MedicationForm, {
        ...props,
        medicationDefinitions: [],
      })
    );

    await press(view, 'Save Medication');

    await expectText(
      view,
      'Select a medication or provide a custom name.'
    );

    expect(onSave).not.toHaveBeenCalled();
  });

  test('removed treatment catalog selection requires a valid name', async () => {
    const onSave = jest.fn();

    const props = {
      visible: true,
      mode: 'create',
      treatmentDefinitions,
      relatedNotes: [],
      onSave,
      onCancel: jest.fn(),
    };

    const view = await mount(TreatmentForm, props);

    await press(view, 'Test catalog treatment A');

    await fill(
      view, 'Date started (YYYY-MM-DD)', start
    );

    await view.rerender(
      React.createElement(TreatmentForm, {
        ...props,
        treatmentDefinitions: [],
      })
    );

    await press(view, 'Save Treatment');

    await expectText(
      view,
      'Select a treatment or enter a custom treatment name.'
    );

    expect(onSave).not.toHaveBeenCalled();
  });

  test('missing treatment status prevents saving', async () => {
    const { view, onSave } = await treatmentForm({
      mode: 'edit',

      initialTreatment: treatment({
        status: '',
      }),
    });

    await press(view, 'Update Treatment');

    await expectText(
      view, 'Select a treatment status.'
    );

    expect(onSave).not.toHaveBeenCalled();

    await select(view, 'Select status', 'Ongoing');

    await press(view, 'Update Treatment');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'ongoing',
      })
    );
  });

  test('unrecognized treatment status displays fallback selector', async () => {
    const { view, onSave } = await treatmentForm({
      mode: 'edit',

      initialTreatment: treatment({
        status: 'unknown-synthetic-status',
      }),
    });

    expect(view.getByRole('button', {
      name: 'Select status',
    })).toBeTruthy();

    await select(view, 'Select status', 'Completed');

    await fill(
      view, 'Actual end date (YYYY-MM-DD)', end
    );

    await press(view, 'Update Treatment');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'completed',
        endDate: end,
      })
    );
  });

  test('ongoing treatment with a conflicting actual end date is rejected', async () => {
    const { view, onSave } = await treatmentForm({
      mode: 'edit',

      initialTreatment: treatment({
        status: 'ongoing',
        endDate: end,
      }),
    });

    await press(view, 'Update Treatment');

    expect(onSave).not.toHaveBeenCalled();

    await select(view, 'Ongoing', 'Completed');

    await press(view, 'Update Treatment');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'completed',
        endDate: end,
      })
    );
  });

  test.each([
    {
      clock: '2026-12-10T12:00:00',
      startDate: '2020-01-01',

      message:
        'Initial note date cannot be in the future.',
    },
    {
      clock: '2026-12-12T12:00:00',
      startDate: '2026-12-12',

      message:
        'Initial note date cannot be earlier than treatment start date.',
    },
  ])('treatment note validates a changed system date: $message',
    async scenario => {
      jest.useFakeTimers();

      try {
        jest.setSystemTime(
          new Date('2026-12-11T12:00:00')
        );

        const { view, onSave } = await treatmentForm();

        jest.setSystemTime(new Date(scenario.clock));

        await fillTreatment(
          view,
          'Synthetic clock validation treatment',
          scenario.startDate
        );

        await fill(
          view,
          'Initial side effect note (optional)',
          'Synthetic note'
        );

        await press(view, 'Save Treatment');

        await expectText(view, scenario.message);

        expect(onSave).not.toHaveBeenCalled();

        await view.unmount();

      } finally {
        jest.useRealTimers();
      }
    }
  );
});



// TED_BATCH11_HEALTH

describe('TED Batch11 health callback contracts', () => {

  const { act } = require('@testing-library/react-native');

  // Observe the public props passed to a real child component.
  // The real component continues to render normally.

  function observeChild(modulePath) {
    const module = require(modulePath);
    const Original = module.default;

    const spy = jest.spyOn(module, 'default')
      .mockImplementation(props =>
        React.createElement(Original, props)
      );

    return {
      spy,

      latest(predicate = () => true) {
        const call = spy.mock.calls
          .filter(([props]) => predicate(props))
          .at(-1);

        expect(call).toBeDefined();

        return call[0];
      },
    };
  }

  test('unknown scheduled occurrence cannot create a dose record', async () => {
    mockPatientMedications.push(medication());

    const card = observeChild(
      '../src/features/health/components/medications/medication-dose-card'
    );

    try {
      const view = await mount(MedicationsScreen);

      await expectText(view, 'Taken today: 0 of 1');

      const props = card.latest();

      await act(async () => {
        props.onMarkTaken('nonexistent-occurrence');
      });

      await expectText(view, 'Taken today: 0 of 1');

      expect(card.latest().isTaken).toBe(false);

    } finally {
      card.spy.mockRestore();
    }
  });

  test('an already recorded occurrence cannot be recorded twice', async () => {
    mockPatientMedications.push(medication());

    const card = observeChild(
      '../src/features/health/components/medications/medication-dose-card'
    );

    try {
      const view = await mount(MedicationsScreen);

      const first = card.latest();

      await act(async () => {
        first.onMarkTaken(first.scheduledOccurrenceId);
      });

      await expectText(view, 'Taken today: 1 of 1');

      const updated = card.latest();

      expect(updated.isTaken).toBe(true);

      await act(async () => {
        updated.onMarkTaken(
          updated.scheduledOccurrenceId
        );
      });

      await expectText(view, 'Taken today: 1 of 1');

      // Removing the single occurrence should return
      // the overview to its original state.

      await act(async () => {
        card.latest().onUndoTaken(
          updated.scheduledOccurrenceId
        );
      });

      await expectText(view, 'Taken today: 0 of 1');

    } finally {
      card.spy.mockRestore();
    }
  });

  test('weekly medication reminder can be toggled independently', async () => {
    mockPatientMedications.push(
      medication({
        schedule: {
          type: 'weekly',
          days: [1],
          times: ['08:00'],
        },
      })
    );

    const view = await mount(MedicationsScreen);

    await press(view, 'My Medications');

    await expectText(
      view, 'Reminders: Enabled (simulated)'
    );

    await press(view, 'Toggle Reminder');

    await expectText(view, 'Reminders: Disabled');

    await press(view, 'Toggle Reminder');

    await expectText(
      view, 'Reminders: Enabled (simulated)'
    );
  });

  test.each([
    { type: 'as-needed' },
    { type: 'custom', instructions: 'Synthetic instructions' },
  ])('unsupported schedule cannot enable reminders: $type',
    async schedule => {
      mockPatientMedications.push(
        medication({
          schedule,
          remindersEnabled: false,
        })
      );

      const card = observeChild(
        '../src/features/health/components/medications/medication-card'
      );

      try {
        const view = await mount(MedicationsScreen);

        await press(view, 'My Medications');

        const props = card.latest();

        expect(props.medication.remindersEnabled)
          .toBe(false);

        await act(async () => {
          props.onToggleReminder(
            props.medication.id
          );
        });

        expect(card.latest().medication.remindersEnabled)
          .toBe(false);

        expect(card.latest().medication.schedule)
          .toEqual(schedule);

      } finally {
        card.spy.mockRestore();
      }
    }
  );

  test('unknown medication ID cannot open a manual dose form', async () => {
    mockPatientMedications.push(medication());

    const card = observeChild(
      '../src/features/health/components/medications/medication-card'
    );

    try {
      const view = await mount(MedicationsScreen);

      await press(view, 'My Medications');

      await act(async () => {
        card.latest().onManualLog(
          'nonexistent-medication'
        );
      });

      expect(view.queryByLabelText(
        'Date taken (YYYY-MM-DD)'
      )).toBeNull();

      await expectText(
        view, 'Active medications: 1'
      );

    } finally {
      card.spy.mockRestore();
    }
  });

  test('orphaned schedule occurrence cannot render an unrelated medication', async () => {
    const schedule = require(
      '../src/features/health/utils/medication-schedule'
    );

    const spy = jest.spyOn(
      schedule,
      'getScheduledOccurrencesForDate'
    ).mockReturnValueOnce([
      occurrence({
        patientMedicationId: 'missing-medication',
        medicationName: 'Orphaned Synthetic Record',
      }),
    ]);

    const card = observeChild(
      '../src/features/health/components/medications/medication-dose-card'
    );

    try {
      const view = await mount(MedicationsScreen);

      expect(spy).toHaveBeenCalled();

      expect(card.spy).not.toHaveBeenCalled();

      expect(view.queryByText(
        'Orphaned Synthetic Record'
      )).toBeNull();

    } finally {
      card.spy.mockRestore();
      spy.mockRestore();
    }
  });

  test('historical treatments without end dates sort by their start dates', async () => {
    mockPatientTreatments.push(
      treatment({
        id: 'older-treatment',
        name: 'Older Synthetic Treatment',
        status: 'completed',
        startDate: '2020-01-01',
        endDate: undefined,
      }),

      treatment({
        id: 'newer-treatment',
        name: 'Newer Synthetic Treatment',
        status: 'completed',
        startDate: '2021-01-01',
        endDate: undefined,
      })
    );

    const card = observeChild(
      '../src/features/health/components/treatments/treatment-card'
    );

    try {
      const view = await mount(TreatmentsScreen);

      await press(view, 'History');

      await expectText(view, 'Previous records: 2');

      expect(card.spy.mock.calls.map(
        ([props]) => props.treatment.id
      ).slice(-2)).toEqual([
        'newer-treatment',
        'older-treatment',
      ]);

    } finally {
      card.spy.mockRestore();
    }
  });

  test('creating treatment without initial note does not create a phantom note', async () => {
    const card = observeChild(
      '../src/features/health/components/treatments/treatment-card'
    );

    try {
      const view = await mount(TreatmentsScreen);

      await fireEvent.press(
        view.getAllByRole('button', {
          name: 'Add Treatment',
        })[0]
      );

      await fillTreatment(
        view,
        'Treatment Without Note',
        start
      );

      await press(view, 'Save Treatment');

      await expectText(
        view, 'Treatment Without Note'
      );

      expect(card.latest().noteCount).toBe(0);

      await expectText(view, 'Current records: 1');

    } finally {
      card.spy.mockRestore();
    }
  });

  test('unknown treatment ID cannot open another treatment details', async () => {
    mockPatientTreatments.push(treatment());

    const card = observeChild(
      '../src/features/health/components/treatments/treatment-card'
    );

    const details = observeChild(
      '../src/features/health/components/treatments/treatment-details-modal'
    );

    try {
      const view = await mount(TreatmentsScreen);

      await act(async () => {
        card.latest().onViewDetails(
          'nonexistent-treatment'
        );
      });

      expect(details.spy).not.toHaveBeenCalled();

      await expectText(view, 'Current records: 1');

    } finally {
      details.spy.mockRestore();
      card.spy.mockRestore();
    }
  });

  test('obsolete note ID cannot load another treatment note', async () => {
    mockPatientTreatments.push(treatment());

    mockTreatmentNotes.push(note({
      notes: 'Existing Synthetic Note',
    }));

    const card = observeChild(
      '../src/features/health/components/treatments/treatment-card'
    );

    const details = observeChild(
      '../src/features/health/components/treatments/treatment-details-modal'
    );

    try {
      const view = await mount(TreatmentsScreen);

      await act(async () => {
        card.latest().onViewDetails(
          'patient-treatment-a'
        );
      });

      const existing = details.latest();

      expect(existing.notes).toHaveLength(1);

      await act(async () => {
        existing.onEditNote('missing-note-id');
      });

      expect(view.getByLabelText(
        'Side effect description'
      ).props.value).toBe('');

      await press(view, 'Cancel');

      expect(details.latest().notes)
        .toEqual([
          expect.objectContaining({
            id: 'note-a',
            notes: 'Existing Synthetic Note',
          }),
        ]);

    } finally {
      details.spy.mockRestore();
      card.spy.mockRestore();
    }
  });

  test('missing persisted weekday is rejected until corrected', async () => {
    const { view, onSave } = await medForm({
      mode: 'edit',

      initialMedication: medication({
        schedule: {
          type: 'weekly',
          days: [''],
          times: ['08:00'],
        },
      }),
    });

    await press(view, 'Save Medication');

    await expectText(
      view,
      'Select a day of week for weekly schedules.'
    );

    expect(onSave).not.toHaveBeenCalled();

    await select(view, 'Select day', 'Monday');

    await press(view, 'Save Medication');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        schedule: {
          type: 'weekly',
          days: [1],
          times: ['08:00'],
        },
      })
    );
  });

});


// TED_BATCH12R_MEDICATION

test.each([
  ['As needed', { type: 'as-needed' }],

  ['Weekly', {
    type: 'weekly',
    days: [1],
    times: ['08:00']
  }],

  ['Custom', {
    type: 'custom',
    instructions: 'Synthetic schedule'
  }],

])('TED Batch12R %s medication retains default times on frequency change',
  async (label, schedule) => {

    const { view, onSave } = await medForm({
      mode: 'edit',
      initialMedication: medication({ schedule })
    });

    await select(
      view,
      label,
      'Three times daily'
    );

    await press(view, 'Save Medication');

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        schedule: {
          type: 'daily',
          times: ['08:00', '13:00', '18:00']
        }
      })
    );
  }
);



// TED_BATCH13_MEDICATION

test('TED Batch13 obsolete reminder event cannot enable an unsupported schedule', async () => {

  const { act } = require('@testing-library/react-native');
  const controls = require('./helpers/capture-pressable.cjs')();

  const { view, onSave } = await medForm({
    mode: 'edit',
    initialMedication: medication({
      schedule: { type: 'as-needed' },
      remindersEnabled: false,
    }),
  });

  expect(view.getByRole('switch')).toBeDisabled();

  await act(async () => {
    controls.get('Disabled for this schedule').onPress();
  });

  await press(view, 'Save Medication');

  expect(onSave).toHaveBeenCalledWith(
    expect.objectContaining({
      remindersEnabled: false
    })
  );
});
