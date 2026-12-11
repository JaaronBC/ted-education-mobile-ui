/* global jest, test, expect, beforeEach */

jest.mock('../src/contexts/AccessibilityContext', () => ({
  useAccessibility: jest.fn(),
}));

jest.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: jest.fn(),
}));

jest.mock('../src/contexts/SessionContext', () => ({
  useSession: jest.fn(),
}));

jest.mock('expo-router', () => ({
  router: {
    back: jest.fn(),
    push: jest.fn(),
  },

  Redirect: jest.fn(),
}));

const React = require('react');

const {
  StyleSheet,
  Text,
} = require('react-native');

const {
  render,
  fireEvent,
} = require('@testing-library/react-native');

const {
  useAccessibility,
} = require('../src/contexts/AccessibilityContext');

const {
  useLanguage,
} = require('../src/i18n/LanguageContext');

const {
  useSession,
} = require('../src/contexts/SessionContext');

const {
  AppText,
} = require('../src/components/ui/AppText');

const {
  AccessibleInput,
} = require('../src/components/ui/AccessibleInput');

const SectionHeader = require(
  '../src/components/ui/section-header'
).default;

const Index = require('../src/app/index').default;

const { router, Redirect } = require('expo-router');

beforeEach(() => {
  // Render outside the hoisted mock factory.
  Redirect.mockImplementation(({ href }) =>
    React.createElement(Text, null, href)
  );

  useAccessibility.mockReturnValue({
    fontScale: 1.5,
    highContrast: false,
  });

  useLanguage.mockReturnValue({
    t: text => text,
    tr: text => text,
  });

  useSession.mockReturnValue({
    user: null,
    loading: false,
  });
});

test('default accessible text uses scaled typography', async () => {
  const view = await render(
    React.createElement(AppText, null, 'Label')
  );

  const style = StyleSheet.flatten(
    view.getByText('Label').props.style
  );

  expect(style.fontSize).toBe(21);
  expect(style.lineHeight).toBeCloseTo(28.35);
});

test('explicit font and line height are scaled', async () => {
  const view = await render(
    React.createElement(AppText, {
      style: { fontSize: 20, lineHeight: 30 },
    }, 'Label')
  );

  expect(StyleSheet.flatten(
    view.getByText('Label').props.style
  )).toMatchObject({
    fontSize: 30,
    lineHeight: 45,
  });
});

test('NativeWind text sizes are scaled', async () => {
  const view = await render(
    React.createElement(AppText, {
      className: 'text-[20px] leading-[24px]',
    }, 'Label')
  );

  expect(StyleSheet.flatten(
    view.getByText('Label').props.style
  )).toMatchObject({
    fontSize: 30,
    lineHeight: 36,
  });
});

test('NativeWind spacing-based line height is scaled', async () => {
  const view = await render(
    React.createElement(AppText, {
      className: 'leading-6',
    }, 'Label')
  );

  expect(StyleSheet.flatten(
    view.getByText('Label').props.style
  ).lineHeight).toBe(36);
});

test('high contrast darkens ordinary text', async () => {
  useAccessibility.mockReturnValue({
    fontScale: 1,
    highContrast: true,
  });

  const view = await render(
    React.createElement(AppText, {
      style: { color: '#888888' },
    }, 'Label')
  );

  expect(StyleSheet.flatten(
    view.getByText('Label').props.style
  ).color).toBe('#141A20');
});

test.each([
  '#FFFFFF', '#ffffff', '#FFF', 'white',
])('high contrast preserves white foreground %s',
  async color => {
    useAccessibility.mockReturnValue({
      fontScale: 1,
      highContrast: true,
    });

    const view = await render(
      React.createElement(AppText, {
        style: { color },
      }, 'Label')
    );

    expect(StyleSheet.flatten(
      view.getByText('Label').props.style
    ).color).toBe(color);
  }
);

test('nested text children remain intact', async () => {
  const view = await render(
    React.createElement(
      AppText,
      null,
      React.createElement(Text, null, 'Nested label')
    )
  );

  expect(view.getByText('Nested label')).toBeTruthy();
});

test('accessible input builds a contextual translated label',
  async () => {
    useLanguage.mockReturnValue({
      t: text => 'translated:' + text,
    });

    const change = jest.fn();

    const view = await render(
      React.createElement(AccessibleInput, {
        labelKey: 'Email',
        labelContext: 'Account',
        placeholder: 'Enter email',
        onChangeText: change,
      })
    );

    const input = view.getByLabelText(
      'Account, translated:Email'
    );

    expect(input.props.placeholder)
      .toBe('translated:Enter email');

    expect(input.props.allowFontScaling).toBe(true);

    await fireEvent.changeText(input, 'test@example.invalid');

    expect(change)
      .toHaveBeenCalledWith('test@example.invalid');
  }
);

test('explicit accessibility label and font scaling are preserved',
  async () => {
    const view = await render(
      React.createElement(AccessibleInput, {
        labelKey: 'Email',
        accessibilityLabel: 'Custom label',
        allowFontScaling: false,
        placeholderTextColor: '#777777',
        style: { fontSize: 20, lineHeight: 24 },
      })
    );

    const input = view.getByLabelText('Custom label');

    expect(input.props.allowFontScaling).toBe(false);
    expect(input.props.placeholderTextColor).toBe('#777777');

    expect(StyleSheet.flatten(input.props.style))
      .toMatchObject({
        fontSize: 30,
        lineHeight: 36,
      });
  }
);

test('high contrast input uses accessible colors', async () => {
  useAccessibility.mockReturnValue({
    fontScale: 1,
    highContrast: true,
  });

  const view = await render(
    React.createElement(AccessibleInput, {
      labelKey: 'Name',
    })
  );

  const input = view.getByLabelText('Name');

  expect(input.props.placeholderTextColor).toBe('#454545');

  expect(StyleSheet.flatten(input.props.style))
    .toMatchObject({
      fontSize: 14,
      color: '#141414',
      backgroundColor: '#FFFFFF',
      borderColor: '#161616',
    });
});

test('header without back navigation renders only the title',
  async () => {
    const view = await render(
      React.createElement(SectionHeader, {
        title: 'Profile',
      })
    );

    expect(view.getByText('Profile')).toBeTruthy();
    expect(view.queryByLabelText('Go back')).toBeNull();
  }
);

test('header invokes an explicit back callback', async () => {
  const onBackPress = jest.fn();

  const view = await render(
    React.createElement(SectionHeader, {
      title: 'Profile',
      BackButton: true,
      onBackPress,
    })
  );

  await fireEvent.press(view.getByLabelText('Go back'));

  expect(onBackPress).toHaveBeenCalledTimes(1);
  expect(router.back).not.toHaveBeenCalled();
});

test('header defaults to router.back', async () => {
  const view = await render(
    React.createElement(SectionHeader, {
      title: 'Profile',
      BackButton: true,
    })
  );

  await fireEvent.press(view.getByLabelText('Go back'));

  expect(router.back).toHaveBeenCalledTimes(1);
});

test('header navigates to the specified back route', async () => {
  useAccessibility.mockReturnValue({
    fontScale: 1,
    highContrast: true,
  });

  const view = await render(
    React.createElement(SectionHeader, {
      title: 'Profile',
      BackButton: true,
      backRoute: '/home',
    })
  );

  await fireEvent.press(view.getByLabelText('Go back'));

  expect(router.push).toHaveBeenCalledWith('/home');
});

test.each([
  [null, '/welcome'],
  [{ onboardingCompletedAt: '2026-12-01' }, '/(tabs)/home'],
  [{ onboardingStep: 3 }, '/(setup)/security'],
  [{ onboardingStep: 4 }, '/(setup)/security'],
  [{ onboardingStep: 2 }, '/(setup)/preferences'],
  [{ onboardingStep: 1 }, '/(setup)/your-name'],
])('initial route follows account setup state %j',
  async (user, expected) => {
    useSession.mockReturnValue({
      user,
      loading: false,
    });

    const view = await render(
      React.createElement(Index)
    );

    expect(view.getByText(expected)).toBeTruthy();
  }
);

test('initial route does not redirect while session loads',
  async () => {
    useSession.mockReturnValue({
      user: null,
      loading: true,
    });

    const view = await render(
      React.createElement(Index)
    );

    expect(view.queryByText('/welcome')).toBeNull();
  }
);
