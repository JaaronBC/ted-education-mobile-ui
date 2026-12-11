/* global jest, describe, test, expect */

function loadStore() {
  jest.resetModules();

  return require('../src/features/health/mockdata/lab-reports');
}

describe('Lab report in-memory store', () => {
  test('returns copies of reports instead of shared mutable array references', () => {
    const store = loadStore();

    const first = store.getLabReports();
    const second = store.getLabReports();

    expect(Array.isArray(first)).toBe(true);
    expect(first).toEqual(second);
    expect(first).not.toBe(second);

    first.pop();

    expect(store.getLabReports().length).toBe(second.length);
  });

  test('adds unique reports and ignores duplicate identifiers', () => {
    const store = loadStore();
    const baseline = store.getLabReports();

    const report = {
      id: 'lab-synthetic-duplicate-check',
      pdfFileName: 'synthetic-dup.pdf',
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

    store.addLabReport(report);

    const afterAdd = store.getLabReports();
    expect(afterAdd).toHaveLength(baseline.length + 1);
    expect(afterAdd.find((current) => current.id === report.id)).toEqual(report);

    store.addLabReport(report);

    const afterDuplicate = store.getLabReports();
    expect(afterDuplicate).toHaveLength(afterAdd.length);
  });
});
