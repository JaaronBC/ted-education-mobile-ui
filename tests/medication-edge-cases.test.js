/* global describe, test, expect */

const schedule = require(
  '../src/features/health/utils/medication-schedule'
);

const date = '2026-12-02';

const medication = {
  id: 'medication-1',
  name: 'Test medication',
  dose: 5,
  unit: 'mg',
  startDate: date,
  endDate: date,
  isActive: true,
  remindersEnabled: false,
  schedule: {
    type: 'daily',
    times: ['08:00', '18:00'],
  },
};

describe('Medication edge cases', () => {
  test('rejects normalized but invalid calendar dates', () => {
    expect(schedule.isValidDateKey('2026-02-30')).toBe(false);
    expect(schedule.isValidDateKey('2026-13-01')).toBe(false);
    expect(schedule.isValidDateKey('2024-02-29')).toBe(true);
  });

  test('handles invalid timestamps using the recorded date prefix',
    () => {
      const entry = {
        id: 'log-1',
        patientMedicationId: medication.id,
        takenAt: '2026-12-02-invalid',
        dose: 5,
        unit: 'mg',
      };

      expect(schedule.groupLogsByLocalDate([entry]))
        .toEqual([{
          dateKey: date,
          logs: [entry],
        }]);
    }
  );

  test('returns no history groups when no logs exist', () => {
    expect(schedule.groupLogsByLocalDate([])).toEqual([]);
  });

  test('handles a scheduled medication without any dose times',
    () => {
      expect(schedule.getScheduledOccurrencesForDate([
        {
          ...medication,
          schedule: { type: 'daily', times: [] },
        },
      ], date)).toEqual([]);
    }
  );

  test('counts inactive medications separately', () => {
    const overview = schedule.getTodayOverview(
      [
        medication,
        { ...medication, id: 'inactive', isActive: false },
      ],
      [],
      new Date(2026, 11, 2)
    );

    expect(overview).toEqual({
      activeMedicationCount: 1,
      scheduledCount: 2,
      takenCount: 0,
      progressRatio: 0,
    });
  });

  test('calculates complete scheduled adherence', () => {
    const occurrences = schedule
      .getScheduledOccurrencesForDate([medication], date);

    const logs = occurrences.map((occurrence, index) => ({
      id: 'log-' + index,
      patientMedicationId: medication.id,
      scheduledOccurrenceId: occurrence.id,
      takenAt: occurrence.scheduledAt,
      dose: medication.dose,
      unit: medication.unit,
    }));

    expect(schedule.getTodayOverview(
      [medication],
      logs,
      new Date(2026, 11, 2)
    )).toEqual({
      activeMedicationCount: 1,
      scheduledCount: 2,
      takenCount: 2,
      progressRatio: 1,
    });
  });
});
