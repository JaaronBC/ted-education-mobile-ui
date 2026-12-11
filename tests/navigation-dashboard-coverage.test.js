jest.mock('../src/features/health/storage/deviceHealth', () => ({deviceHealth:{load:async()=>require('../src/features/health/storage/healthRepository').emptyHealth()}}));
/* global jest, describe, test, expect, beforeEach */

jest.mock('../src/i18n/LanguageContext', () => ({
  LANGUAGES: [
    { code: 'en', name: 'English' },
    { code: 'zh', name: 'Chinese' },
    { code: 'ja', name: 'Japanese' },
    { code: 'ko', name: 'Korean' },
    { code: 'es', name: 'Spanish' },
  ],
  useLanguage: jest.fn(),
  LanguageProvider: ({ children }) => children,
}));

jest.mock('../src/contexts/AccessibilityContext', () => ({
  useAccessibility: jest.fn(),
  AccessibilityProvider: ({ children }) => children,
}));

jest.mock('../src/contexts/SessionContext', () => ({
  useSession: jest.fn(),
  SessionProvider: ({ children }) => children,
}));

jest.mock('../src/services/sessionTokens', () => ({
  sessionGeneration: jest.fn(() => 1),
  subscribeSessionInvalidation: jest.fn(() => () => {}),
}));

jest.mock('../src/services/apiClient', () => ({
  apiRequest: jest.fn(),
  ApiError: jest.requireActual('../src/services/apiClient').ApiError,
}));

// TED BATCH 03 MOCK FIX
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
  },
  useRouter: jest.fn(),
  useLocalSearchParams: jest.fn(),
  Stack: jest.fn(),
  Slot: jest.fn(),
  Redirect: jest.fn(),
}));

jest.mock('../src/services/authApi', () => ({
  authApi: {
    forgotPassword: jest.fn(),
    resetPassword: jest.fn(),
    confirmEmailVerification: jest.fn(),
    requestEmailVerification: jest.fn(),
  },
}));

jest.mock('expo-status-bar', () => ({
  StatusBar: () => null,
}));

jest.mock('../global.css', () => ({}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }) => children,
}));

const React = require('react');
const { Alert, Text } = require('react-native');

const {
  render,
  fireEvent,
  waitFor,
} = require('@testing-library/react-native');

const { router } = require('expo-router');

const {
  useLanguage,
} = require('../src/i18n/LanguageContext');

const {
  useAccessibility,
} = require('../src/contexts/AccessibilityContext');

const {
  useSession,
} = require('../src/contexts/SessionContext');

const Home = require('../src/app/(tabs)/home').default;
const Health = require('../src/app/(tabs)/health').default;

const HealthLayout =
  require('../src/app/health/_layout').default;

const Welcome =
  require('../src/app/(onboarding)/welcome').default;

const Language =
  require('../src/app/(onboarding)/language').default;

const LanguageSettings =
  require('../src/app/(tabs)/profile/language').default;

const {
  SetupShell,
} = require('../src/components/SetupShell');

const {
  healthCategories,
} = require('../src/features/health/constants/health-categories');

const {
  dummyHealthDashboard,
} = require('../src/features/health/mockdata/health-dashboard-data');

const LabsSummary = require(
  '../src/features/health/components/summaries/labs-summary'
).default;

const ImagingSummary = require(
  '../src/features/health/components/summaries/imaging-summary'
).default;

const MedicationSummary = require(
  '../src/features/health/components/summaries/medication-summary'
).default;

const {
  apiRequest,
} = require('../src/services/apiClient');

const {
  getHealth,
} = require('../src/services/api');

const setLanguage = jest.fn();

async function mount(Component, props = {}) {
  return await render(
    React.createElement(Component, props)
  );
}

async function press(view, name) {
  await fireEvent.press(
    view.getByRole('button', { name })
  );
}

beforeEach(() => {
  const navigation = require('expo-router');
  const { View } = require('react-native');

  navigation.useRouter.mockReturnValue(navigation.router);

  navigation.useLocalSearchParams.mockReturnValue({});

  navigation.Stack.mockImplementation(({ children }) =>
    React.createElement(View, {
      testID: 'mock-stack',
    }, children)
  );

  navigation.Stack.Screen = () => null;

  navigation.Slot.mockImplementation(() =>
    React.createElement(Text, null, 'Nested health screen')
  );

  navigation.Redirect.mockImplementation(({ href }) =>
    React.createElement(Text, null, href)
  );

  setLanguage.mockReset().mockResolvedValue(undefined);

  useLanguage.mockReturnValue({
    language: 'en',
    setLanguage,
    t: text => text,
    tr: text => text,
  });

  useAccessibility.mockReturnValue({
    fontScale: 1,
    highContrast: false,
    reduceMotion: false,
  });

  useSession.mockReturnValue({
    user: null,
    loading: false,
  });
});

describe('Home navigation', () => {
  test('each home feature opens its corresponding route', async () => {
    const view = await mount(Home);

    const routes = [
      ['Learn', '/(tabs)/learn'],
      ['Track', '/(tabs)/track'],
      ['My Health', '/(tabs)/health'],
      ['Share With My Doctor', '/share'],
      ['Treatment', '/treatment'],
    ];

    for (const [name, route] of routes) {
      await press(view, name);
      expect(router.push).toHaveBeenLastCalledWith(route);
    }

    expect(router.push).toHaveBeenCalledTimes(5);
  });
});

describe('Health dashboard', () => {
  test('does not display mock patient summaries and navigates to every category', async () => {
    const view = await mount(Health);

    expect(view.queryByText('Labs Snapshot')).toBeNull();
    expect(view.queryByText('Euthyroid')).toBeNull();
    expect(view.queryByText('CT Scan')).toBeNull();
    expect(view.queryByText('Medication A')).toBeNull();

    for (const category of healthCategories) {
      const label =
        `${category.title}: ${category.description}`;

      await press(view, label);

      expect(router.push)
        .toHaveBeenLastCalledWith(category.route);
    }
  });

  test('guest can navigate but protected records require sign-in', async () => {
    const view = await mount(HealthLayout);

    expect(
      view.queryByText('Nested health screen')
    ).toBeNull();
    expect(view.getByText('Sign in to access health records.')).toBeTruthy();

    for (const category of healthCategories) {
      await fireEvent.press(
        view.getByText(category.title)
      );

      expect(router.replace)
        .toHaveBeenLastCalledWith(category.route);
    }

    await press(view, 'Go back');
    expect(router.replace).toHaveBeenLastCalledWith('/(tabs)/health');
  });

  test('health categories remain accessible after login', async () => {
    useSession.mockReturnValue({
      user: { id: 'synthetic-user' },
      loading: false,
    });

    const view = await mount(HealthLayout);

    expect(await view.findByText('Nested health screen')).toBeTruthy();

    await fireEvent.press(view.getByText('Labs'));

    expect(router.replace)
      .toHaveBeenLastCalledWith('/health/labs');
  });

  test.each([
    [LabsSummary, 'Labs Snapshot'],
    [ImagingSummary, 'CT Scan'],
    [MedicationSummary, 'Active Medication'],
  ])('summary rejects an incompatible data type', async (
    Component,
    text
  ) => {
    const view = await mount(Component, {
      data: { type: 'unsupported-summary' },
    });

    expect(view.queryByText(text)).toBeNull();
    expect(view.toJSON()).toBeNull();
  });

  test('sample dashboard contains all three summary types', () => {
    expect(dummyHealthDashboard.labs.type)
      .toBe('labsSummary');

    expect(dummyHealthDashboard.imaging.type)
      .toBe('imagingSummary');

    expect(dummyHealthDashboard.medications.type)
      .toBe('medicationSummary');
  });
});

describe('Onboarding navigation', () => {
  test('welcome screen supports registration, sign-in and guest access', async () => {
    const view = await mount(Welcome);

    await fireEvent.press(view.getByText(/English/));
    expect(router.push).toHaveBeenLastCalledWith('/language');
  });

  test('welcome authentication actions open the expected routes', async () => {
    const view = await mount(Welcome);

    await press(view, 'Create Account');
    expect(router.push)
      .toHaveBeenLastCalledWith('/(auth)/register');

    await press(view, 'Sign In');
    expect(router.push)
      .toHaveBeenLastCalledWith('/(auth)/login');

    await press(view, 'Explore as Guest');
    expect(router.replace)
      .toHaveBeenLastCalledWith('/(tabs)/home');
  });

  test('language selection saves the preference and continues', async () => {
    const view = await mount(Language);

    await fireEvent.press(view.getByText('Spanish'));
    expect(setLanguage).toHaveBeenCalledWith('es');

    await press(view, 'Continue');
    expect(router.replace)
      .toHaveBeenLastCalledWith('/welcome');

    await fireEvent.press(
      view.getByText(/Back/)
    );

    expect(router.back).toHaveBeenCalled();
  });

  test('language storage errors are reported', async () => {
    const alert = jest.spyOn(Alert, 'alert')
      .mockImplementation(() => {});

    setLanguage.mockRejectedValueOnce(
      new Error('Storage error')
    );

    const view = await mount(Language);

    await fireEvent.press(view.getByText('Spanish'));

    await waitFor(() => {
      expect(alert).toHaveBeenCalledWith(
        'Error',
        'Could not save language preference.'
      );
    });
  });

  test('profile language preferences are synchronized', async () => {
    const view = await mount(LanguageSettings);

    await fireEvent.press(view.getByText('Spanish'));

    await waitFor(() => {
      expect(setLanguage).toHaveBeenCalledWith('es');
    });
  });

  test('profile language sync failures are reported', async () => {
    const alert = jest.spyOn(Alert, 'alert')
      .mockImplementation(() => {});

    setLanguage.mockRejectedValueOnce(
      new Error('Sync failed')
    );

    const view = await mount(LanguageSettings);

    await fireEvent.press(view.getByText('Spanish'));

    await waitFor(() => {
      expect(alert).toHaveBeenCalledWith(
        'Error',
        'Could not sync language to your account.'
      );
    });
  });
});

describe('Setup shell', () => {
  test('supports continue, back and skip actions', async () => {
    const onContinue = jest.fn();
    const onBack = jest.fn();
    const onSkip = jest.fn();

    const view = await mount(SetupShell, {
      step: 2,
      title: 'Setup title',
      subtitle: 'Setup subtitle',
      children: React.createElement(Text, null, 'Content'),
      onContinue,
      onBack,
      onSkip,
    });

    expect(view.getByText('Step 2 of 3')).toBeTruthy();
    expect(view.getByText('Content')).toBeTruthy();

    await press(view, 'Continue');
    await press(view, 'Back');
    await press(view, 'Skip for now');

    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onSkip).toHaveBeenCalledTimes(1);
  });

  test('busy setup prevents duplicate submission', async () => {
    const onContinue = jest.fn();

    const view = await mount(SetupShell, {
      step: 3,
      title: 'Setup title',
      subtitle: 'Setup subtitle',
      children: null,
      busy: true,
      onContinue,
    });

    expect(view.queryByText('Back')).toBeNull();
    expect(view.queryByText('Skip for now')).toBeNull();

    await fireEvent.press(view.getByText('...'));

    expect(onContinue).not.toHaveBeenCalled();
  });

  test('supports a custom final action', async () => {
    const onContinue = jest.fn();

    const view = await mount(SetupShell, {
      step: 3,
      title: 'Setup title',
      subtitle: 'Setup subtitle',
      children: null,
      action: 'Finish',
      onContinue,
    });

    await press(view, 'Finish');

    expect(onContinue).toHaveBeenCalledTimes(1);
  });
});

describe('Basic route contracts', () => {
  test.each([
    require('../src/app/_layout').default,
    require('../src/app/(auth)/_layout').default,
    require('../src/app/(onboarding)/_layout').default,
    require('../src/app/(setup)/_layout').default,
  ])('layout provides the navigation stack', async Component => {
    const view = await mount(Component);

    expect(view.getByTestId('mock-stack')).toBeTruthy();
  });

  test('legacy reset route redirects to password recovery', async () => {
    const Component =
      require('../src/app/(auth)/reset-password').default;

    const view = await mount(Component);

    expect(view.getByText('/(auth)/forgot-password'))
      .toBeTruthy();
  });

  test.each([
    [require('../src/app/share').default, 'share'],
    [require('../src/app/(tabs)/track').default, 'Track'],
  ])('basic route displays its expected content', async (
    Component,
    text
  ) => {
    const view = await mount(Component);

    expect(view.getByText(text)).toBeTruthy();
  });
});


describe('Medical Records route contracts', () => {
  test('guest cannot access local health records', async () => {
    const Records = require('../src/app/health/records').default;

    require('expo-router').Slot.mockImplementation(
      () => React.createElement(Records)
    );

    const view = await mount(HealthLayout);

    expect(
      view.getByText('Sign in to access health records.')
    ).toBeTruthy();

    expect(
      view.queryByText('Local health records')
    ).toBeNull();
  });

  test('authenticated records route displays account-scoped empty data and navigation', async () => {
    const Records = require('../src/app/health/records').default;

    require('expo-router').Slot.mockImplementation(
      () => React.createElement(Records)
    );

    useSession.mockReturnValue({
      user: { id: 'synthetic-user' },
      loading: false,
      getToken: async () => 'synthetic-token',
    });

    const view = await mount(HealthLayout);

    expect(
      await view.findByText('Local health records')
    ).toBeTruthy();

    expect(view.getByText('Lab reports: 0')).toBeTruthy();
    expect(view.getByText('Imaging records: 0')).toBeTruthy();
    expect(view.getByText('Medications: 0; dose logs: 0')).toBeTruthy();
    expect(view.getByText('Treatments: 0; notes: 0')).toBeTruthy();

    const routes = [
      ['View lab records', '/health/labs'],
      ['View imaging records', '/health/imaging'],
      ['View medications', '/health/medications'],
      ['View treatments', '/health/treatments'],
    ];

    for (const [name, route] of routes) {
      await press(view, name);
      expect(router.replace).toHaveBeenLastCalledWith(route);
    }
  });
});

describe('Service contracts', () => {
  test('health service requests the correct endpoint', async () => {
    const response = {
      status: 'ok',
      service: 'TED',
      timestamp: '2026-01-01T00:00:00Z',
    };

    apiRequest.mockResolvedValueOnce(response);

    await expect(getHealth()).resolves.toEqual(response);

    expect(apiRequest).toHaveBeenCalledWith('/health');
  });
});

// TED BATCH 03 ADDITIONAL TESTS

const SetupName =
  require('../src/app/(setup)/your-name').default;

const SetupPreferences =
  require('../src/app/(setup)/preferences').default;

const SetupSecurity =
  require('../src/app/(setup)/security').default;

const ForgotPassword =
  require('../src/app/(auth)/forgot-password').default;

const VerifyEmail =
  require('../src/app/(auth)/verify-email').default;

const Privacy =
  require('../src/app/(tabs)/profile/privacy').default;

const Support =
  require('../src/app/(tabs)/profile/support').default;

const About =
  require('../src/app/(tabs)/profile/about').default;

const { authApi } =
  require('../src/services/authApi');

const { ApiError } =
  require('../src/services/apiClient');

const updateAccountProfile = jest.fn();
const setFontScale = jest.fn();
const setHighContrast = jest.fn();

function signedIn(fullName = 'Test User') {
  useSession.mockReturnValue({
    user: {
      id: 'test-user',
      fullName,
    },
    loading: false,
    updateAccountProfile,
  });
}

async function change(view, label, value) {
  await fireEvent.changeText(
    view.getByLabelText(label),
    value
  );
}

describe('Account setup', () => {
  beforeEach(() => {
    updateAccountProfile.mockReset()
      .mockResolvedValue(undefined);

    setFontScale.mockReset();
    setHighContrast.mockReset();

    useAccessibility.mockReturnValue({
      fontScale: 1,
      highContrast: false,
      setFontScale,
      setHighContrast,
      reduceMotion: false,
    });

    signedIn();
  });

  test.each([
    SetupName,
    SetupPreferences,
    SetupSecurity,
  ])('requires authentication', async Component => {
    useSession.mockReturnValue({
      user: null,
      loading: false,
    });

    const view = await mount(Component);

    expect(
      view.getByText('/(auth)/login')
    ).toBeTruthy();

    expect(updateAccountProfile)
      .not.toHaveBeenCalled();
  });

  test('requires a valid profile name', async () => {
    signedIn('Google User');

    const view = await mount(SetupName);

    expect(
      view.getByLabelText('Full name').props.value
    ).toBe('');

    await press(view, 'Continue');

    expect(
      view.getByText(
        'Name must contain at least 2 characters.'
      )
    ).toBeTruthy();

    expect(updateAccountProfile)
      .not.toHaveBeenCalled();

    await change(view, 'Full name', '  Alice Chen  ');

    await press(view, 'Continue');

    await waitFor(() => {
      expect(updateAccountProfile)
        .toHaveBeenCalledWith({
          fullName: 'Alice Chen',
          onboardingStep: 2,
        });

      expect(router.replace)
        .toHaveBeenCalledWith('/(setup)/preferences');
    });
  });

  test('name setup supports returning to welcome', async () => {
    const view = await mount(SetupName);

    await press(view, 'Back');

    expect(router.replace)
      .toHaveBeenCalledWith('/welcome');
  });

  test.each([
    [new Error('Save rejected'), 'Save rejected'],
    ['unexpected', 'Unable to save'],
  ])('reports failed name updates', async (error, message) => {
    updateAccountProfile.mockRejectedValueOnce(error);

    const view = await mount(SetupName);

    await press(view, 'Continue');

    await waitFor(() => {
      expect(view.getByText(message)).toBeTruthy();
    });

    expect(router.replace).not.toHaveBeenCalled();
  });

  test('preferences update language and accessibility', async () => {
    const view = await mount(SetupPreferences);

    await fireEvent.press(view.getByText('Spanish'));

    expect(setLanguage).toHaveBeenCalledWith('es');

    await fireEvent.press(view.getByText('125%'));

    expect(setFontScale).toHaveBeenCalledWith(1.25);

    await fireEvent(
      view.getByRole('switch'),
      'valueChange',
      true
    );

    expect(setHighContrast).toHaveBeenCalledWith(true);

    await press(view, 'Continue');

    await waitFor(() => {
      expect(updateAccountProfile)
        .toHaveBeenCalledWith({
          preferredLanguage: 'en',
          fontScale: 1,
          highContrast: false,
          onboardingStep: 3,
        });

      expect(router.replace)
        .toHaveBeenCalledWith('/(setup)/security');
    });
  });

  test('preferences support back and skip', async () => {
    const view = await mount(SetupPreferences);

    await press(view, 'Back');

    expect(router.replace)
      .toHaveBeenLastCalledWith('/(setup)/your-name');

    await press(view, 'Skip for now');

    await waitFor(() => {
      expect(router.replace)
        .toHaveBeenLastCalledWith('/(setup)/security');
    });
  });

  test('reports language preference failures', async () => {
    const alert = jest.spyOn(Alert, 'alert')
      .mockImplementation(() => {});

    setLanguage.mockRejectedValueOnce(
      new Error('Storage failed')
    );

    const view = await mount(SetupPreferences);

    await fireEvent.press(view.getByText('Spanish'));

    await waitFor(() => {
      expect(alert).toHaveBeenCalledWith(
        'Error',
        'Could not save language preference.'
      );
    });
  });

  test.each([
    [new Error('Preferences rejected'), 'Preferences rejected'],
    ['unexpected', 'Unable to save'],
  ])('reports preference update failures',
    async (error, message) => {

    updateAccountProfile.mockRejectedValueOnce(error);

    const view = await mount(SetupPreferences);

    await press(view, 'Continue');

    await waitFor(() => {
      expect(view.getByText(message)).toBeTruthy();
    });
  });

  test.each(['Finish', 'Skip for now'])(
    'security setup completes onboarding using %s',
    async action => {

    const view = await mount(SetupSecurity);

    await press(view, action);

    await waitFor(() => {
      expect(updateAccountProfile)
        .toHaveBeenCalledWith({
          completeOnboarding: true,
        });

      expect(router.replace)
        .toHaveBeenCalledWith('/(tabs)/home');
    });
  });

  test('security setup supports MFA and back navigation', async () => {
    const view = await mount(SetupSecurity);

    await press(view, 'Set up Authenticator');

    expect(router.push)
      .toHaveBeenCalledWith('/profile/security');

    await press(view, 'Back');

    expect(router.replace)
      .toHaveBeenCalledWith('/(setup)/preferences');
  });

  test.each([
    [new Error('Completion rejected'), 'Completion rejected'],
    ['unexpected', 'Unable to finish'],
  ])('reports onboarding completion errors',
    async (error, message) => {

    updateAccountProfile.mockRejectedValueOnce(error);

    const view = await mount(SetupSecurity);

    await press(view, 'Finish');

    await waitFor(() => {
      expect(view.getByText(message)).toBeTruthy();
    });

    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe('Password recovery', () => {
  let alert;

  beforeEach(() => {
    authApi.forgotPassword.mockReset()
      .mockResolvedValue(undefined);

    authApi.resetPassword.mockReset()
      .mockResolvedValue(undefined);

    alert = jest.spyOn(Alert, 'alert')
      .mockImplementation(() => {});
  });

  async function enterRecoveryCodeScreen() {
    const view = await mount(ForgotPassword);

    await change(
      view,
      'Email address',
      '  TEST@example.invalid  '
    );

    await press(view, 'Email me a code');

    await waitFor(() => {
      expect(authApi.forgotPassword)
        .toHaveBeenCalledWith('test@example.invalid');

      expect(
        view.getByLabelText('8-digit verification code')
      ).toBeTruthy();
    });

    return view;
  }

  test('rejects invalid email addresses', async () => {
    const view = await mount(ForgotPassword);

    await change(view, 'Email address', 'invalid');

    await press(view, 'Email me a code');

    expect(
      view.getByText('Enter a valid email.')
    ).toBeTruthy();

    expect(authApi.forgotPassword)
      .not.toHaveBeenCalled();
  });

  test('rejects invalid codes and passwords', async () => {
    const view = await enterRecoveryCodeScreen();

    await press(view, 'Reset password');

    expect(
      view.getByText('Enter the 8-digit code.')
    ).toBeTruthy();

    await change(
      view,
      '8-digit verification code',
      '12345678'
    );

    await change(view, 'New password', 'short');

    await press(view, 'Reset password');

    expect(
      view.getByText('Password must be 12-72 characters.')
    ).toBeTruthy();

    await change(view, 'New password', 'a'.repeat(73));

    await press(view, 'Reset password');

    expect(
      view.getByText('Password must be 12-72 characters.')
    ).toBeTruthy();

    await change(
      view,
      'New password',
      'SyntheticPassword123!'
    );

    await change(
      view,
      'Confirm password',
      'DifferentPassword123!'
    );

    await press(view, 'Reset password');

    expect(
      view.getByText('Passwords do not match.')
    ).toBeTruthy();

    expect(authApi.resetPassword)
      .not.toHaveBeenCalled();
  });

  test('malformed Unicode passwords are rejected', async () => {
    const view = await enterRecoveryCodeScreen();

    await change(
      view,
      '8-digit verification code',
      '12345678'
    );

    const password = 'LongPassword123' +
      String.fromCharCode(0xD800);

    await change(view, 'New password', password);
    await change(view, 'Confirm password', password);

    await press(view, 'Reset password');

    expect(
      view.getByText('Password must be 12-72 characters.')
    ).toBeTruthy();

    expect(authApi.resetPassword)
      .not.toHaveBeenCalled();
  });

  test('resets the password and navigates to login', async () => {
    const view = await enterRecoveryCodeScreen();

    const password = 'SyntheticPassword123!';

    await change(
      view,
      '8-digit verification code',
      '12345678'
    );

    await change(view, 'New password', password);
    await change(view, 'Confirm password', password);

    await press(view, 'Reset password');

    await waitFor(() => {
      expect(authApi.resetPassword)
        .toHaveBeenCalledWith(
          'test@example.invalid',
          '12345678',
          password
        );

      expect(alert).toHaveBeenCalledWith(
        'Password updated',
        'Sign in with your new password.',
        expect.any(Array)
      );
    });

    const lastAlert =
      alert.mock.calls[alert.mock.calls.length - 1];

    lastAlert[2][0].onPress();

    expect(router.replace)
      .toHaveBeenCalledWith('/(auth)/login');
  });

  test.each([
    [new Error('Request rejected'), 'Request rejected'],
    ['unexpected', 'Request failed.'],
  ])('reports recovery request errors',
    async (error, message) => {

    authApi.forgotPassword.mockRejectedValueOnce(error);

    const view = await mount(ForgotPassword);

    await change(
      view,
      'Email address',
      'test@example.invalid'
    );

    await press(view, 'Email me a code');

    await waitFor(() => {
      expect(view.getByText(message)).toBeTruthy();
    });
  });

  test('allows requesting a new code and returning to login', async () => {
    const view = await enterRecoveryCodeScreen();

    await press(view, 'Request new code');

    expect(
      view.queryByLabelText('8-digit verification code')
    ).toBeNull();

    await press(view, 'Back to sign in');

    expect(router.replace)
      .toHaveBeenCalledWith('/(auth)/login');
  });
});

describe('Email verification', () => {
  beforeEach(() => {
    authApi.confirmEmailVerification.mockReset()
      .mockResolvedValue(undefined);

    authApi.requestEmailVerification.mockReset()
      .mockResolvedValue(undefined);
  });

  async function enterEmailCode(view) {
    await change(
      view,
      'Email address',
      '  TEST@example.invalid  '
    );

    await change(
      view,
      '8-digit verification code',
      '12345678'
    );
  }

  test('rejects invalid email or verification codes', async () => {
    const view = await mount(VerifyEmail);

    await press(view, 'Verify Email');

    expect(
      view.getByText(
        'Enter a valid email and 8-digit code.'
      )
    ).toBeTruthy();

    await press(view, 'Resend Code');

    expect(
      view.getByText('Enter a valid email address.')
    ).toBeTruthy();

    await change(
      view,
      'Email address',
      'test@example.invalid'
    );

    await change(
      view,
      '8-digit verification code',
      'a12b'
    );

    expect(
      view.getByLabelText(
        '8-digit verification code'
      ).props.value
    ).toBe('12');

    await press(view, 'Verify Email');

    expect(authApi.confirmEmailVerification)
      .not.toHaveBeenCalled();

    expect(authApi.requestEmailVerification)
      .not.toHaveBeenCalled();
  });

  test('verifies the email and returns to login', async () => {
    const view = await mount(VerifyEmail);

    await enterEmailCode(view);

    await press(view, 'Verify Email');

    await waitFor(() => {
      expect(authApi.confirmEmailVerification)
        .toHaveBeenCalledWith(
          'test@example.invalid',
          '12345678'
        );

      expect(router.replace)
        .toHaveBeenCalledWith('/(auth)/login');
    });
  });

  test.each([
    [new ApiError(400, 'Invalid'), 'Invalid or expired code.'],
    [new Error('Network failed'), 'Network failed'],
    ['unexpected', 'Verification failed.'],
  ])('reports verification failures',
    async (error, message) => {

    authApi.confirmEmailVerification
      .mockRejectedValueOnce(error);

    const view = await mount(VerifyEmail);

    await enterEmailCode(view);

    await press(view, 'Verify Email');

    await waitFor(() => {
      expect(view.getByText(message)).toBeTruthy();
    });

    expect(router.replace).not.toHaveBeenCalled();
  });

  test('resends verification code after an initial failure', async () => {
    require('expo-router')
      .useLocalSearchParams.mockReturnValue({
        email: 'test@example.invalid',
        requestFailed: '1',
      });

    const view = await mount(VerifyEmail);

    expect(
      view.getByText(
        'The email request failed. Please use Resend Code.'
      )
    ).toBeTruthy();

    await press(view, 'Resend Code');

    await waitFor(() => {
      expect(authApi.requestEmailVerification)
        .toHaveBeenCalledWith('test@example.invalid');

      expect(
        view.getByText(/Wait at least 60 seconds/)
      ).toBeTruthy();
    });
  });

  test.each([
    [new Error('Rate limited'), 'Rate limited'],
    ['unexpected', 'Could not request a code.'],
  ])('reports resend failures',
    async (error, message) => {

    authApi.requestEmailVerification
      .mockRejectedValueOnce(error);

    const view = await mount(VerifyEmail);

    await enterEmailCode(view);

    await press(view, 'Resend Code');

    await waitFor(() => {
      expect(view.getByText(message)).toBeTruthy();
    });
  });

  test('supports returning to sign in', async () => {
    const view = await mount(VerifyEmail);

    await press(view, 'Back to Sign In');

    expect(router.replace)
      .toHaveBeenCalledWith('/(auth)/login');
  });
});

describe('Profile information and support', () => {
  test('about page displays the application and medical disclaimer', async () => {
    const view = await mount(About);

    expect(
      view.getByText('TED Education App')
    ).toBeTruthy();

    expect(
      view.getByText(/MEDICAL DISCLAIMER/)
    ).toBeTruthy();
  });

  test('privacy page explains data handling and opens account data', async () => {
    const view = await mount(Privacy);

    expect(
      view.getByText('Information We Collect')
    ).toBeTruthy();

    expect(
      view.getByText('Data Retention')
    ).toBeTruthy();

    expect(
      view.getByText(/Development Privacy Notice/)
    ).toBeTruthy();

    await fireEvent.press(
      view.getByText(/Manage My Account Data/)
    );

    expect(router.push)
      .toHaveBeenCalledWith('/(tabs)/profile/data');
  });

  test('support sends guests to authentication', async () => {
    const view = await mount(Support);

    for (const action of [
      'Open sign-in',
      'Review security activity',
      'Manage two-factor authentication',
      'Manage connected accounts',
      'Open Data Management',
    ]) {
      await press(view, action);

      expect(router.push)
        .toHaveBeenLastCalledWith('/(auth)/login');
    }
  });

  test('support opens account settings for authenticated users', async () => {
    signedIn();

    const view = await mount(Support);

    const routes = [
      ['Open sign-in', '/(auth)/login'],
      ['Review security activity', '/profile/security-activity'],
      ['Manage two-factor authentication', '/profile/security'],
      ['Manage connected accounts', '/profile/connected-accounts'],
      ['Open Data Management', '/profile/data'],
    ];

    for (const [action, route] of routes) {
      await press(view, action);

      expect(router.push)
        .toHaveBeenLastCalledWith(route);
    }
  });

  test('support navigation is disabled while loading', async () => {
    useSession.mockReturnValue({
      user: null,
      loading: true,
    });

    const view = await mount(Support);

    const button = view.getByRole('button', {
      name: 'Review security activity',
    });

    expect(button).toBeDisabled();

    await fireEvent.press(button);

    expect(router.push).not.toHaveBeenCalled();
  });
});