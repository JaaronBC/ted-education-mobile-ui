/* global jest, describe, test, expect */

jest.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({ language: 'en', t: value => value, tr: value => value }),
}));

jest.mock('../src/contexts/AccessibilityContext', () => ({
  useAccessibility: () => ({ fontScale: 1, highContrast: false, reduceMotion: false }),
}));

jest.mock('../src/features/health/storage/HealthWorkspace', () => require('./helpers/health-test-workspace.cjs')(() => ({})));

const React = require('react');
const { render } = require('@testing-library/react-native');
const Labs = require('../src/app/health/labs').default;

describe('Labs screen empty-state coverage', () => {
  test('renders trend and latest values when there are no reports', async () => {
    const {HealthWorkspace}=require("../src/features/health/storage/HealthWorkspace");
    const view = await render(React.createElement(HealthWorkspace,null,React.createElement(Labs)));

    expect(view.getByText(/No reports/)).toBeTruthy();
    expect(view.getByText('No results recorded yet for this measurement.')).toBeTruthy();
    expect(view.getAllByText('Not reported').length).toBeGreaterThan(0);
  });
});
