/* global jest, describe, test, expect */

jest.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({ language: 'en', t: value => value, tr: value => value }),
}));

jest.mock('../src/contexts/AccessibilityContext', () => ({
  useAccessibility: () => ({ fontScale: 1, highContrast: false, reduceMotion: false }),
}));

const mockGetLabReports = jest.fn();
const mockAddLabReport = jest.fn();

jest.mock('../src/features/health/mockdata/lab-reports', () => ({
  getLabReports: (...args) => mockGetLabReports(...args),
  addLabReport: (...args) => mockAddLabReport(...args),
}));

const React = require('react');
const { render } = require('@testing-library/react-native');
const Labs = require('../src/app/health/labs').default;

describe('Labs screen empty-state coverage', () => {
  test('renders trend and latest values when there are no reports', async () => {
    mockGetLabReports.mockReturnValue([]);

    const view = await render(React.createElement(Labs));

    expect(view.getByText(/No reports/)).toBeTruthy();
    expect(view.getByText('No results recorded yet for this measurement.')).toBeTruthy();
    expect(view.getAllByText('Not reported').length).toBeGreaterThan(0);
  });
});
