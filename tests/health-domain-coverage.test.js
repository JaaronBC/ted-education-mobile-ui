/* global describe, test, expect, jest */

const labs = require(
  '../src/features/health/constants/lab-measurements'
);

const review = require(
  '../src/features/health/components/labs/lab-review-form'
);

const imaging = require(
  '../src/features/health/constants/imaging-reports'
);

const medications = require(
  '../src/features/health/constants/medications'
);

const treatments = require(
  '../src/features/health/constants/treatments'
);

function measurement(value, referenceRange) {
  return {
    value,
    unit: 'test-unit',
    referenceRange,
  };
}

function report(id, date, result) {
  return {
    id,
    collectedAt: date,
    pdfFileName: id + '.pdf',
    measurements: {
      ...Object.fromEntries(
        labs.labMeasurementIds.map(id => [id, null])
      ),
      tsh: result,
    },
  };
}

describe('Laboratory measurement definitions', () => {
  test('all supported measurements have definitions', () => {
    expect(labs.labMeasurementIds).toEqual([
      'tsh',
      'freeT4',
      'freeT3',
      'trab',
      'tsi',
      'tpo',
      'selenium',
    ]);

    for (const id of labs.labMeasurementIds) {
      const definition = labs.getMeasurementDefinition(id);

      expect(definition.id).toBe(id);
      expect(definition.defaultUnit).not.toBe('');
    }
  });

  test('unknown measurements use the first definition', () => {
    expect(
      labs.getMeasurementDefinition('unknown')
    ).toEqual(labs.labMeasurementDefinitions[0]);
  });
});

describe('Laboratory reference ranges', () => {
  test.each([
    [null, 'not-reported'],
    [measurement(5, null), 'reference-range-unavailable'],
    [measurement(5, undefined), 'reference-range-unavailable'],
    [measurement(5, {}), 'reference-range-unavailable'],
    [measurement(0, { low: 1, high: 10 }), 'below-range'],
    [measurement(11, { low: 1, high: 10 }), 'above-range'],
    [measurement(5, { low: 1, high: 10 }), 'within-range'],
    [measurement(1, { low: 1, high: 10 }), 'within-range'],
    [measurement(10, { low: 1, high: 10 }), 'within-range'],
    [measurement(0, { low: 1 }), 'below-range'],
    [measurement(5, { low: 1 }), 'within-range'],
    [measurement(11, { high: 10 }), 'above-range'],
    [measurement(5, { high: 10 }), 'within-range'],
  ])('classifies result %j as %s', (result, status) => {
    expect(labs.getRangeStatus(result)).toBe(status);
  });

  test.each([
    ['within-range', 'Within range'],
    ['above-range', 'Above range'],
    ['below-range', 'Below range'],
    ['not-reported', 'Not reported'],
    ['reference-range-unavailable', 'Reference range unavailable'],
  ])('formats status %s', (status, label) => {
    expect(labs.getRangeStatusLabel(status)).toBe(label);
  });

  test.each([
    [undefined, 'Not reported'],
    [null, 'Not reported'],
    [{}, 'Not reported'],
    [{ low: 1, high: 5 }, '1 - 5'],
    [{ low: 1 }, '\u2265 1'],
    [{ high: 5 }, '\u2264 5'],
    [{ low: 0, high: 0 }, '0 - 0'],
  ])('formats reference range %j', (range, text) => {
    expect(labs.formatReferenceRange(range)).toBe(text);
  });
});

describe('Laboratory reports and trends', () => {
  const first = report(
    'first', '2026-01-01',
    measurement(2, { low: 1, high: 5 })
  );

  const second = report(
    'second', '2026-02-01',
    measurement(3, { low: 1, high: 5 })
  );

  const missing = report(
    'missing', '2026-03-01', null
  );

  test('sorts reports without mutating the input', () => {
    const reports = [second, first];

    expect(
      labs.sortReportsByCollectionDate(reports, 'asc')
    ).toEqual([first, second]);

    expect(
      labs.sortReportsByCollectionDate(reports, 'desc')
    ).toEqual([second, first]);

    expect(reports).toEqual([second, first]);
  });

  test('formats collection dates and preserves invalid strings', () => {
    expect(labs.formatCollectionDate('invalid')).toBe('invalid');

    expect(labs.formatCollectionDate('2026-01-01'))
      .toBe(new Date(2026, 0, 1).toLocaleDateString(
        undefined, {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        }
      ));
  });

  test('counts only reported measurements', () => {
    expect(labs.countReportedMeasurements(first)).toBe(1);
    expect(labs.countReportedMeasurements(missing)).toBe(0);
  });

  test('sorts trend points and excludes missing measurements', () => {
    const points = labs.getMeasurementTrend(
      [second, missing, first],
      'tsh'
    );

    expect(points).toEqual([
      {
        reportId: 'first',
        collectedAt: '2026-01-01',
        value: 2,
        unit: 'test-unit',
        referenceRange: { low: 1, high: 5 },
      },
      {
        reportId: 'second',
        collectedAt: '2026-02-01',
        value: 3,
        unit: 'test-unit',
        referenceRange: { low: 1, high: 5 },
      },
    ]);

    expect(
      labs.getMeasurementTrend([first], 'freeT4')
    ).toEqual([]);
  });

  test('requires consistent units for a trend', () => {
    expect(labs.getSharedTrendUnit([])).toBeNull();

    expect(labs.getSharedTrendUnit([
      { unit: 'a' }, { unit: 'a' },
    ])).toBe('a');

    expect(labs.getSharedTrendUnit([
      { unit: 'a' }, { unit: 'b' },
    ])).toBeNull();
  });

  test.each([
    [[], null],
    [[{}], null],
    [[{ referenceRange: {} }], null],
    [[{ referenceRange: { low: 1 } }], { low: 1 }],
    [[{ referenceRange: { high: 5 } }], { high: 5 }],
    [[
      { referenceRange: { low: 1, high: 5 } },
      { referenceRange: { low: 1, high: 5 } },
    ], { low: 1, high: 5 }],
    [[{ referenceRange: { low: 1 } }, {}], null],
    [[
      { referenceRange: { low: 1, high: 5 } },
      { referenceRange: { low: 2, high: 5 } },
    ], null],
    [[
      { referenceRange: { low: 1, high: 5 } },
      { referenceRange: { low: 1, high: 6 } },
    ], null],
  ])('validates shared range %j', (points, expected) => {
    expect(
      labs.getSharedReferenceRange(points)
    ).toEqual(expected);
  });
});

function draft() {
  return {
    pdfFileName: 'synthetic.pdf',
    collectedAt: '2026-12-02',
    measurements: Object.fromEntries(
      labs.labMeasurementIds.map(id => [
        id, { value: '', unit: '', low: '', high: '' },
      ])
    ),
  };
}

function form(fields = {}) {
  const state = review.createReviewFormFromDraft(draft());

  state.measurements.tsh = {
    value: '2.5',
    unit: 'test-unit',
    low: '',
    high: '',
    ...fields,
  };

  return state;
}

describe('Laboratory report review validation', () => {
  test('copies measurement fields without mutating the draft', () => {
    const input = draft();

    const state = review.createReviewFormFromDraft(input);

    expect(state.confirmed).toBe(false);
    expect(state.pdfFileName).toBe(input.pdfFileName);

    expect(state.measurements).toEqual(input.measurements);

    state.measurements.tsh.value = '1';

    expect(input.measurements.tsh.value).toBe('');
  });

  test('allows unreported measurements', () => {
    const state = review.createReviewFormFromDraft(draft());

    const result = review.buildValidatedLabReport(state);

    expect(result.ok).toBe(true);

    for (const value of Object.values(
      result.report.measurements
    )) {
      expect(value).toBeNull();
    }
  });

  test.each([
    [{ value: 'abc' }, 'value'],
    [{ value: 'Infinity' }, 'value'],
    [{ unit: '  ' }, 'unit'],
    [{ low: 'abc' }, 'low'],
    [{ high: 'abc' }, 'high'],
    [{ low: '10', high: '1' }, 'range'],
  ])('rejects invalid measurement %j', (fields, key) => {
    const result = review.buildValidatedLabReport(
      form(fields)
    );

    expect(result.ok).toBe(false);
    expect(result.errors.measurements.tsh[key])
      .toEqual(expect.any(String));
  });

  test('preserves multiple validation errors', () => {
    const result = review.buildValidatedLabReport(
      form({
        unit: '',
        low: 'invalid',
        high: 'invalid',
      })
    );

    expect(result.ok).toBe(false);

    expect(
      Object.keys(result.errors.measurements.tsh).sort()
    ).toEqual(['high', 'low', 'unit']);
  });

  test.each(['', ' ', 'invalid'])(
    'rejects an invalid collection date %s',
    date => {
      const state = form();

      state.collectedAt = date;

      const result = review.buildValidatedLabReport(state);

      expect(result.ok).toBe(false);
      expect(result.errors.collectionDate)
        .toEqual(expect.any(String));
    }
  );

  test.each([
    [{}, null],
    [{ low: '1' }, { low: 1 }],
    [{ high: '5' }, { high: 5 }],
    [{ low: '1', high: '5' }, { low: 1, high: 5 }],
    [{ low: '0', high: '0' }, { low: 0, high: 0 }],
  ])('builds a validated range %j', (fields, range) => {
    const state = form({
      ...fields,
      unit: ' test-unit ',
      value: ' 2.5 ',
    });

    const result = review.buildValidatedLabReport(state);

    expect(result.ok).toBe(true);

    expect(result.report.measurements.tsh).toEqual({
      value: 2.5,
      unit: 'test-unit',
      referenceRange: range,
    });
  });
});

describe('Imaging report helpers', () => {
  const first = { id: 'first', reportDate: '2026-01-01' };
  const second = { id: 'second', reportDate: '2026-02-01' };

  test('validates imaging dates', () => {
    expect(imaging.isValidImagingDate('2026-12-02'))
      .toBe(true);

    expect(imaging.isValidImagingDate('invalid'))
      .toBe(false);
  });

  test('formats valid imaging dates', () => {
    expect(imaging.formatImagingDate('2026-01-01'))
      .toBe(new Date(2026, 0, 1).toLocaleDateString(
        undefined, {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        }
      ));
  });

  test('preserves invalid imaging dates', () => {
    expect(imaging.formatImagingDate('invalid'))
      .toBe('invalid');
  });

  test('sorts without mutating reports', () => {
    const input = [second, first];

    expect(
      imaging.sortImagingReports(input, 'oldest')
    ).toEqual([first, second]);

    expect(
      imaging.sortImagingReports(input, 'newest')
    ).toEqual([second, first]);

    expect(input).toEqual([second, first]);
  });

  test('finds most recent imaging date', () => {
    expect(
      imaging.getMostRecentImagingDate([first, second])
    ).toBe(second.reportDate);

    expect(imaging.getMostRecentImagingDate([]))
      .toBeNull();
  });
});

describe('Medication schedule summaries', () => {
  test.each([
    [
      { type: 'daily', times: ['08:00'] },
      'Daily at 08:00',
    ],
    [
      { type: 'daily', times: ['08:00', '18:00'] },
      '2 times daily (08:00, 18:00)',
    ],
    [
      { type: 'weekly', days: [1], times: ['08:00'] },
      'Weekly on Monday at 08:00',
    ],
    [
      { type: 'weekly', days: [99], times: ['08:00'] },
      'Weekly on selected day at 08:00',
    ],
    [
      { type: 'weekly', days: [], times: ['08:00'] },
      'Weekly on selected day at 08:00',
    ],
    [
      { type: 'as-needed' },
      'As needed',
    ],
    [
      { type: 'custom', instructions: 'Test' },
      'Custom: Test',
    ],
  ])('formats schedule %j', (schedule, expected) => {
    expect(
      medications.formatScheduleSummary(schedule)
    ).toBe(expected);
  });

  test('medication identifiers are unique', () => {
    const ids = medications.medicationDefinitions
      .map(item => item.id);

    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('Treatment status helpers', () => {
  test.each([
    ['ongoing', 'Ongoing'],
    ['completed', 'Completed'],
    ['discontinued', 'Discontinued'],
    ['unknown', 'unknown'],
  ])('formats treatment status %s', (status, text) => {
    expect(
      treatments.getTreatmentStatusLabel(status)
    ).toBe(text);
  });

  test('treatment identifiers are unique', () => {
    const ids = treatments.treatmentDefinitions
      .map(item => item.id);

    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('Medical document privacy', () => {
  test('blocks medical uploads when API URL is not configured',
    async () => {
      const previousUrl = process.env.EXPO_PUBLIC_API_URL;
      delete process.env.EXPO_PUBLIC_API_URL;

      try {
        let isolatedUploadLabPdf;

        jest.isolateModules(() => {
          isolatedUploadLabPdf = require(
            '../src/features/health/api/apiLabs'
          ).uploadLabPdf;
        });

        await expect(isolatedUploadLabPdf({
          uri: 'file:///synthetic.pdf',
          name: 'synthetic.pdf',
        })).rejects.toThrow('API URL is not configured.');
      } finally {
        if (previousUrl === undefined) {
          delete process.env.EXPO_PUBLIC_API_URL;
        } else {
          process.env.EXPO_PUBLIC_API_URL = previousUrl;
        }
      }
    }
  );
});


// TED STRICT DATE REGRESSION

describe('Strict imaging calendar dates', () => {
  test.each([
    ['2026-12-01', true],
    ['2024-02-29', true],
    ['2000-02-29', true],
    ['2026-02-29', false],
    ['2026-02-30', false],
    ['2026-04-31', false],
    ['2026-13-01', false],
    ['2026-00-01', false],
    ['2026-01-00', false],
    ['2026-1-1', false],
    ['1900-02-29', false],
    ['2026/12/01', false],
    ['2026-12-01T00:00:00Z', false],
    ['', false],
    ['invalid', false],
  ])('validates calendar date %s', (value, expected) => {
    expect(imaging.isValidImagingDate(value)).toBe(expected);
  });

  test('preserves invalid calendar dates without normalization', () => {
    expect(imaging.formatImagingDate('2026-02-30'))
      .toBe('2026-02-30');
  });

  test('date-only formatting preserves the calendar day', () => {
    expect(imaging.formatImagingDate('2026-12-01'))
      .toBe(new Date(2026, 11, 1).toLocaleDateString(
        undefined,
        {
          year: 'numeric',
          month: 'short',
          day: 'numeric'
        }
      ));
  });
});


// TED DATE TIMEZONE REGRESSION

describe('Calendar date timezone regression', () => {
  test.each([
    [2026, 0, 1],
    [2026, 11, 31],
    [2024, 1, 29],
    [2026, 6, 4],
  ])('preserves collection and imaging dates', (year, month, day) => {
    const date = [
      String(year),
      String(month + 1).padStart(2, '0'),
      String(day).padStart(2, '0'),
    ].join('-');

    const expected = new Date(year, month, day)
      .toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });

    expect(labs.formatCollectionDate(date))
      .toBe(expected);

    expect(imaging.formatImagingDate(date))
      .toBe(expected);
  });
});
