/* global jest, describe, test, expect */

jest.mock('../src/contexts/AccessibilityContext', () => ({
  useAccessibility: () => ({
    fontScale: 1,
    highContrast: false,
  }),
}));

jest.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({
    t: value => value,
    tr: value => value,
  }),
}));

const React = require('react');

const {
  render,
  fireEvent,
} = require('@testing-library/react-native');

const {
  Text,
} = require('react-native');

const AppButton = require(
  '../src/components/ui/app-button'
).default;

const AppCard = require(
  '../src/components/ui/app-card'
).default;

const {
  AppText,
} = require('../src/components/ui/AppText');

describe('Shared accessible controls', () => {
  test('renders primary button and handles a press', async () => {
    const onPress = jest.fn();

    const view = await render(
      React.createElement(AppButton, {
        title: 'Save changes',
        onPress,
      })
    );

    const button = view.getByRole('button', {
      name: 'Save changes',
    });

    await fireEvent.press(button);

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('renders and activates a secondary button', async () => {
    const onPress = jest.fn();

    const view = await render(
      React.createElement(AppButton, {
        title: 'Cancel',
        variant: 'secondary',
        onPress,
      })
    );

    await fireEvent.press(
      view.getByRole('button', { name: 'Cancel' })
    );

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('disabled button does not invoke its action', async () => {
    const onPress = jest.fn();

    const view = await render(
      React.createElement(AppButton, {
        title: 'Save changes',
        disabled: true,
        onPress,
      })
    );

    await fireEvent.press(
      view.getByRole('button', { name: 'Save changes' })
    );

    expect(onPress).not.toHaveBeenCalled();
  });

  test('card renders its children', async () => {
    const view = await render(
      React.createElement(
        AppCard,
        { testID: 'health-card' },
        React.createElement(Text, null, 'My Health')
      )
    );

    expect(view.getByTestId('health-card')).toBeTruthy();
    expect(view.getByText('My Health')).toBeTruthy();
  });

  test('accessible text renders a label', async () => {
    const view = await render(
      React.createElement(
        AppText,
        { style: { fontSize: 18, lineHeight: 24 } },
        'Profile'
      )
    );

    expect(view.getByText('Profile')).toBeTruthy();
  });
});
