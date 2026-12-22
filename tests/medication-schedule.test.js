/* global describe, test, expect */

const {
  toLocalDateKey,
  isValidDateKey,
  isValidTimeKey,
  combineLocalDateAndTime,
  formatDateForDisplay,
  formatTimeForDisplay,
  buildScheduledOccurrenceId,
  getScheduledOccurrencesForDate,
  hasLogForOccurrence,
  getTodayOverview,
  groupLogsByLocalDate,
  getCandidateOccurrencesForMedicationDate,
} = require("../src/features/health/utils/medication-schedule");

const date = "2026-12-02";

function medication(overrides = {}) {
  return {
    id: "test-medication",
    name: "Test medication",
    dose: 5,
    unit: "mg",
    startDate: "2026-12-01",
    isActive: true,
    remindersEnabled: false,
    schedule: {
      type: "daily",
      times: ["18:00", "08:00"],
    },
    ...overrides,
  };
}

describe("Medication schedule validation", () => {
  test("formats a local date", () => {
    expect(toLocalDateKey(new Date(2026, 0, 2))).toBe("2026-01-02");
  });

  test("accepts valid calendar dates", () => {
    expect(isValidDateKey(date)).toBe(true);
    expect(isValidDateKey("2024-02-29")).toBe(true);
  });

  test("rejects invalid calendar dates", () => {
    for (const value of [
      "",
      "12/02/2026",
      "2026-02-29",
      "2026-04-31",
      "2026-99-01",
    ]) {
      expect(isValidDateKey(value)).toBe(false);
    }
  });

  test("validates time boundaries", () => {
    expect(isValidTimeKey("00:00")).toBe(true);
    expect(isValidTimeKey("23:59")).toBe(true);
    expect(isValidTimeKey("24:00")).toBe(false);
    expect(isValidTimeKey("10:60")).toBe(false);
    expect(isValidTimeKey("8:00")).toBe(false);
  });

  test("combines dates and times", () => {
    expect(combineLocalDateAndTime(date, "08:00")).toBe("2026-12-02T08:00:00");
  });

  test("builds stable occurrence identifiers", () => {
    expect(buildScheduledOccurrenceId("m1", date, "08:00")).toBe(
      "m1__2026-12-02__08:00",
    );
  });

  test("handles invalid display values", () => {
    expect(formatDateForDisplay("invalid")).toBe("invalid");
    expect(formatTimeForDisplay("invalid")).toBe("invalid");
  });

  test("formats valid display values", () => {
    expect(formatDateForDisplay(date)).not.toBe("");
    expect(formatTimeForDisplay("08:00")).not.toBe("");
  });
});

describe("Medication occurrence generation", () => {
  test("generates and sorts daily doses", () => {
    const items = getScheduledOccurrencesForDate([medication()], date);

    expect(items).toHaveLength(2);

    expect(items.map((item) => item.scheduledAt)).toEqual([
      "2026-12-02T08:00:00",
      "2026-12-02T18:00:00",
    ]);

    expect(items[0]).toMatchObject({
      patientMedicationId: "test-medication",
      dose: 5,
      unit: "mg",
    });
  });

  test("excludes inactive and out-of-range medications", () => {
    const items = getScheduledOccurrencesForDate(
      [
        medication({ isActive: false }),
        medication({ startDate: "2026-12-03" }),
        medication({ endDate: "2026-12-01" }),
      ],
      date,
    );

    expect(items).toEqual([]);
  });

  test("includes doses on the end date", () => {
    expect(
      getScheduledOccurrencesForDate([medication({ endDate: date })], date),
    ).toHaveLength(2);
  });

  test("honors weekly schedules", () => {
    const included = medication({
      schedule: {
        type: "weekly",
        days: [3],
        times: ["09:00"],
      },
    });

    const excluded = medication({
      schedule: {
        type: "weekly",
        days: [1],
        times: ["09:00"],
      },
    });

    expect(getScheduledOccurrencesForDate([included], date)).toHaveLength(1);

    expect(getScheduledOccurrencesForDate([excluded], date)).toEqual([]);
  });

  test("does not schedule as-needed or custom doses", () => {
    expect(
      getScheduledOccurrencesForDate(
        [
          medication({
            schedule: { type: "as-needed" },
          }),
          medication({
            schedule: {
              type: "custom",
              instructions: "Test only",
            },
          }),
        ],
        date,
      ),
    ).toEqual([]);
  });

  test("skips invalid scheduled times", () => {
    const items = getScheduledOccurrencesForDate(
      [
        medication({
          schedule: {
            type: "daily",
            times: ["25:00", "08:00"],
          },
        }),
      ],
      date,
    );

    expect(items).toHaveLength(1);
  });

  test("filters occurrences by medication ID", () => {
    expect(
      getCandidateOccurrencesForMedicationDate(
        [medication({ id: "first" }), medication({ id: "second" })],
        "first",
        date,
      ),
    ).toHaveLength(2);
  });
});

describe("Medication progress", () => {
  const occurrenceId = "test-medication__2026-12-02__08:00";

  const log = {
    id: "log-1",
    patientMedicationId: "test-medication",
    scheduledOccurrenceId: occurrenceId,
    takenAt: "2026-12-02T08:05:00",
    dose: 5,
    unit: "mg",
  };

  test("finds matching occurrence logs", () => {
    expect(hasLogForOccurrence([log], occurrenceId)).toBe(true);
    expect(hasLogForOccurrence([log], "missing")).toBe(false);
    expect(hasLogForOccurrence([], occurrenceId)).toBe(false);
  });

  test("calculates daily adherence without double counting", () => {
    expect(
      getTodayOverview([medication()], [log, log], new Date(2026, 11, 2)),
    ).toEqual({
      activeMedicationCount: 1,
      scheduledCount: 2,
      takenCount: 1,
      progressRatio: 0.5,
    });
  });

  test("handles days without scheduled doses", () => {
    expect(getTodayOverview([], [], new Date(2026, 11, 2))).toEqual({
      activeMedicationCount: 0,
      scheduledCount: 0,
      takenCount: 0,
      progressRatio: 0,
    });
  });

  test("groups and sorts medication logs", () => {
    const groups = groupLogsByLocalDate([
      log,
      {
        ...log,
        id: "log-2",
        takenAt: "2026-12-02T09:00:00",
      },
      {
        ...log,
        id: "log-3",
        takenAt: "2026-12-01T09:00:00",
      },
    ]);

    expect(groups.map((group) => group.dateKey)).toEqual([
      "2026-12-02",
      "2026-12-01",
    ]);

    expect(groups[0].logs[0].id).toBe("log-2");
  });
});

describe("Mock medication seed dates", () => {
  test("uses the most recent Monday for historical weekly logs", () => {
    const RealDate = Date;
    const fixedNow = new RealDate(2024, 0, 2, 12, 0, 0);

    class MockDate extends RealDate {
      constructor(...args) {
        if (args.length === 0) {
          super(fixedNow.getTime());
          return;
        }

        super(...args);
      }

      static now() {
        return fixedNow.getTime();
      }
    }

    global.Date = MockDate;
    jest.resetModules();

    const {
      mockMedicationLogs,
    } = require("../src/features/health/mockdata/medications");

    const historicalLog = mockMedicationLogs.find(
      (entry) => entry.id === "log-liothyronine-old",
    );

    expect(historicalLog).toBeDefined();
    expect(historicalLog.scheduledOccurrenceId).toContain("__2024-01-01__");

    global.Date = RealDate;
  });
});
