jest.mock('../src/features/health/storage/deviceHealth', () => ({deviceHealth:{erase:jest.fn(async()=>undefined)}}));
/* global jest, test, expect, beforeEach, afterEach */

// ==================================================
// MOCK EXTERNAL DEPENDENCIES ONLY
// ==================================================

jest.mock('../src/contexts/SessionContext', () => ({
  useSession: jest.fn(),
}));

jest.mock('../src/contexts/AccessibilityContext', () => ({
  useAccessibility: () => ({
    fontScale: 1,
    highContrast: false,
    reduceMotion: false,
  }),
}));

jest.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({
    language: 'en',
    t: value => value,
    tr: value => value,
  }),
}));

jest.mock('../src/features/track/resultstorage', () => ({ ResultStorage: { clearAll: jest.fn(async () => {}) } }));

jest.mock('../src/services/sessionTokens', () => ({
  sessionGeneration: jest.fn(),
}));

jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
  useFocusEffect: jest.fn(),
  Redirect: jest.fn(),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.fn(),
}));

jest.mock('react-native-qrcode-svg', () => ({
  __esModule: true,
  default: jest.fn(() => null),
}));

jest.mock('../src/features/auth/components/SocialLoginButtons', () => ({
  __esModule: true,
  default: jest.fn(() => null),
}));

jest.mock('../src/features/profile/components/ConnectedAccounts', () => ({
  __esModule: true,
  default: jest.fn(() => null),
}));

jest.mock('../src/features/profile/components/GoogleActionVerification', () => ({
  __esModule: true,
  default: jest.fn(() => null),
}));

jest.mock('../src/features/profile/hooks/useGoogleActionChallenge', () => ({
  useGoogleActionChallenge: jest.fn(),
}));

jest.mock('../src/services/authApi', () => ({
  authApi: {
    mfaStatus: jest.fn(),
    mfaSetup: jest.fn(),
    mfaEnable: jest.fn(),
    mfaDisable: jest.fn(),
    mfaRegenerateRecoveryCodes: jest.fn(),
    changePassword: jest.fn(),
  },
}));

jest.mock('../src/features/profile/api/sessionApi', () => ({
  sessionApi: {
    list: jest.fn(),
    revoke: jest.fn(),
  },
}));

jest.mock('../src/features/profile/api/securityActivityApi', () => ({
  securityActivityApi: {
    list: jest.fn(),
  },
}));

jest.mock('../src/features/profile/api/connectedAccountsApi', () => ({
  connectedAccountsApi: {
    list: jest.fn(),
  },
}));

jest.mock('../src/features/profile/api/accountDataApi', () => ({
  accountDataApi: {
    exportAccount: jest.fn(),
    deleteAccount: jest.fn(),
  },
}));

jest.mock('../src/features/profile/api/googleActionApi', () => ({
  googleActionApi: {
    exportAccount: jest.fn(),
    deleteAccount: jest.fn(),
  },
}));

jest.mock('../src/features/profile/utils/accountDataExport', () => ({
  saveAccountData: jest.fn(),
}));

// ==================================================
// REAL COMPONENTS
// ==================================================

const React = require('react');

const {
  View,
  Text,
  Alert,
  AppState,
  Platform,
} = require('react-native');

const {
  render,
  fireEvent,
  waitFor,
  act,
} = require('@testing-library/react-native');

const {
  SafeAreaView,
} = require('react-native-safe-area-context');

const {
  useRouter,
  useFocusEffect,
  Redirect,
} = require('expo-router');

const {
  useSession,
} = require('../src/contexts/SessionContext');

const {
  sessionGeneration,
} = require('../src/services/sessionTokens');

const { authApi } = require('../src/services/authApi');
const { ApiError } = require('../src/services/apiClient');

const {
  sessionApi,
} = require('../src/features/profile/api/sessionApi');

const {
  securityActivityApi,
} = require('../src/features/profile/api/securityActivityApi');

const {
  connectedAccountsApi,
} = require('../src/features/profile/api/connectedAccountsApi');

const {
  accountDataApi,
} = require('../src/features/profile/api/accountDataApi');

const {
  googleActionApi,
} = require('../src/features/profile/api/googleActionApi');

const {
  saveAccountData,
} = require('../src/features/profile/utils/accountDataExport');

const {
  useGoogleActionChallenge,
} = require('../src/features/profile/hooks/useGoogleActionChallenge');

const SecurityScreen = require(
  '../src/features/profile/screens/SecurityScreen'
).default;

const ChangePasswordScreen = require(
  '../src/features/profile/screens/ChangePasswordScreen'
).default;

const AccountDataScreen = require(
  '../src/features/profile/screens/AccountDataScreen'
).default;

const SessionManager = require(
  '../src/features/profile/components/SessionManager'
).default;

const SecurityActivity = require(
  '../src/features/profile/components/SecurityActivity'
).default;

const LoginScreen = require(
  '../src/app/(auth)/login'
).default;

const Verify2FA = require(
  '../src/app/(auth)/verify-2fa'
).default;

const AccountSettingsPage = require(
  '../src/features/profile/components/AccountSettingsPage'
).default;

const ScreenContainer = require(
  '../src/components/ui/screen-container'
).default;

const SettingsRow = require(
  '../src/features/profile/components/SettingsRow'
).default;

const ConnectedAccounts = require(
  '../src/features/profile/components/ConnectedAccounts'
).default;

const originalPlatform = Platform.OS;
const originalAppState = AppState.currentState;

const token = 'synthetic-access-token';

const user = {
  id: 'synthetic-user',
  role: 'PATIENT',
  email: 'test@example.invalid',
};

const replacement = {
  accessToken: 'new-synthetic-access',
  refreshToken: 'new-synthetic-refresh',
  expiresIn: 3600,
};

const date = '2026-12-01T00:00:00Z';

let epoch;
let context;
let router;
let enabled;
let remaining;
let verification;
let appListeners;

beforeEach(() => {
  epoch = 1;
  enabled = false;
  remaining = 8;

  Platform.OS = 'android';
  AppState.currentState = 'active';

  appListeners = new Set();

  jest.spyOn(AppState, 'addEventListener')
    .mockImplementation((_event, fn) => {
      appListeners.add(fn);

      return {
        remove: () => appListeners.delete(fn),
      };
    });

  jest.spyOn(Alert, 'alert')
    .mockImplementation(() => {});

  router = {
    back: jest.fn(),
    push: jest.fn(),
    replace: jest.fn(),
  };

  useRouter.mockReturnValue(router);

  useFocusEffect.mockImplementation(callback =>
    React.useEffect(callback, [callback])
  );

  Redirect.mockImplementation(({ href }) =>
    React.createElement(Text, null, href)
  );

  SafeAreaView.mockImplementation(
    ({ children, edges, ...props }) =>
      React.createElement(View, props, children)
  );

  context = {
    user,
    loading: false,
    pendingMfa: true,

    getToken: jest.fn().mockResolvedValue(token),

    login: jest.fn().mockResolvedValue('authenticated'),

    completeMfa: jest.fn()
      .mockResolvedValue('authenticated'),

    cancelMfa: jest.fn(),

    replaceSession: jest.fn(async () => ++epoch),

    clearLocalSession: jest.fn(async () => {
      ++epoch;
    }),

    signOutAll: jest.fn(async () => ++epoch),
  };

  useSession.mockReturnValue(context);

  sessionGeneration.mockImplementation(() => epoch);

  authApi.mfaStatus.mockReset()
    .mockImplementation(async () => ({
      enabled,
      recoveryCodesRemaining: remaining,
    }));

  authApi.mfaSetup.mockReset()
    .mockResolvedValue({
      secret: 'SYNTHETIC-TEST-SECRET',
      uri: 'otpauth://totp/TED:test?secret=TEST',
    });

  authApi.mfaEnable.mockReset()
    .mockImplementation(async () => {
      enabled = true;

      return {
        ...replacement,
        recoveryCodes: ['aaaaaaaa-bbbbbbbb'],
      };
    });

  authApi.mfaDisable.mockReset()
    .mockImplementation(async () => {
      enabled = false;
      remaining = 0;
      return replacement;
    });

  authApi.mfaRegenerateRecoveryCodes.mockReset()
    .mockResolvedValue({
      recoveryCodes: ['cccccccc-dddddddd'],
      recoveryCodesRemaining: 1,
    });

  authApi.changePassword.mockReset()
    .mockResolvedValue({});

  connectedAccountsApi.list.mockReset()
    .mockResolvedValue({
      hasPassword: true,
      canManageConnections: true,
      canSetPassword: false,
      providers: [],
    });

  sessionApi.list.mockReset()
    .mockResolvedValue({
      sessions: [],
      hasMore: false,
    });

  sessionApi.revoke.mockReset()
    .mockResolvedValue({});

  securityActivityApi.list.mockReset()
    .mockResolvedValue({
      events: [],
      hasMore: false,
      nextCursor: null,
    });

  accountDataApi.exportAccount.mockReset()
    .mockResolvedValue({
      completeness: {
        sessionsTruncated: false,
        eventsTruncated: false,
      },
    });

  accountDataApi.deleteAccount.mockReset()
    .mockResolvedValue({
      accountDeleted: true,
      avatarCleanupQueued: false,
    });

  googleActionApi.exportAccount.mockReset();
  googleActionApi.deleteAccount.mockReset();

  saveAccountData.mockReset()
    .mockResolvedValue(true);

  verification = {
    busy: false,
    ready: true,
    foreground: true,
    reset: jest.fn(),
    clearCode: jest.fn(),
    getProof: jest.fn(),
  };

  useGoogleActionChallenge.mockReturnValue(verification);
});

afterEach(() => {
  Platform.OS = originalPlatform;
  AppState.currentState = originalAppState;
  jest.useRealTimers();
});

async function mount(Component, props = {}) {
  return await render(
    React.createElement(Component, props)
  );
}

async function button(view, name) {
  return await view.findByRole('button', { name });
}

async function press(view, name) {
  await fireEvent.press(await button(view, name));
}

async function fill(view, label, value) {
  await fireEvent.changeText(
    await view.findByLabelText(label),
    value
  );
}

async function confirmAlert(label) {
  const calls = Alert.alert.mock.calls;

  expect(calls.length).toBeGreaterThan(0);

  const actions = calls[calls.length - 1][2];

  expect(Array.isArray(actions)).toBe(true);

  const action = actions.find(item => item.text === label);

  expect(action).toBeDefined();

  await act(async () => {
    action.onPress?.();
  });
}

async function background(state) {
  await act(async () => {
    AppState.currentState = state;

    for (const listener of appListeners) {
      listener(state);
    }
  });
}

// ==================================================
// LOGIN SCREEN
// ==================================================

async function fillLogin(view) {
  await fill(view, 'Email address', ' Test@Example.invalid ');
  await fill(view, 'Password', 'test-password');
}

test('login rejects an empty form without a network request',
  async () => {
    const view = await mount(LoginScreen);

    await press(view, 'Sign in');

    expect(view.getByText(
      'Enter a valid email address and password.'
    )).toBeTruthy();

    expect(context.login).not.toHaveBeenCalled();
  }
);

test('login rejects malformed email addresses', async () => {
  const view = await mount(LoginScreen);

  await fill(view, 'Email address', 'invalid-email');
  await fill(view, 'Password', 'test-password');

  await press(view, 'Sign in');

  expect(context.login).not.toHaveBeenCalled();

  expect(view.getByRole('alert')).toBeTruthy();
});

test.each([
  ['authenticated', '/(tabs)/home'],
  ['mfa', '/(auth)/verify-2fa'],
  ['onboarding', '/(setup)/your-name'],
])('successful login follows the %s route',
  async (status, destination) => {
    context.login.mockResolvedValue(status);

    const view = await mount(LoginScreen);

    await fillLogin(view);
    await press(view, 'Sign in');

    await waitFor(() => {
      expect(router.replace)
        .toHaveBeenCalledWith(destination);
    });

    expect(context.login).toHaveBeenCalledWith(
      'Test@Example.invalid',
      'test-password'
    );
  }
);

test('unverified email redirects to email verification',
  async () => {
    context.login.mockRejectedValue(
      new ApiError(403, 'Verification required')
    );

    const view = await mount(LoginScreen);

    await fillLogin(view);
    await press(view, 'Sign in');

    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith({
        pathname: '/(auth)/verify-email',
        params: {
          email: 'test@example.invalid',
        },
      });
    });
  }
);

test.each([
  [new Error('Invalid credentials'), 'Invalid credentials'],
  ['unknown failure', 'Unable to sign in.'],
])('login displays the appropriate authentication error',
  async (failure, message) => {
    context.login.mockRejectedValue(failure);

    const view = await mount(LoginScreen);

    await fillLogin(view);
    await press(view, 'Sign in');

    expect(await view.findByText(message)).toBeTruthy();

    expect(router.replace).not.toHaveBeenCalled();
  }
);

test('password visibility can be toggled without changing its value',
  async () => {
    const view = await mount(LoginScreen);

    await fill(view, 'Password', 'test-password');

    expect(view.getByLabelText('Password')
      .props.secureTextEntry).toBe(true);

    await press(view, 'Show password');

    expect(view.getByLabelText('Password')
      .props.secureTextEntry).toBe(false);

    expect(view.getByLabelText('Password')
      .props.value).toBe('test-password');

    await press(view, 'Hide password');

    expect(view.getByLabelText('Password')
      .props.secureTextEntry).toBe(true);
  }
);

test('login navigation provides recovery and registration paths',
  async () => {
    const view = await mount(LoginScreen);

    await fireEvent.press(
      view.getByRole('link', {
        name: 'Forgot password?',
      })
    );

    expect(router.push)
      .toHaveBeenCalledWith('/(auth)/forgot-password');

    await fireEvent.press(
      view.getByRole('link', {
        name: 'Create account',
      })
    );

    expect(router.push)
      .toHaveBeenCalledWith('/(auth)/register');

    await press(view, 'Back');

    expect(router.back).toHaveBeenCalledTimes(1);

    await press(view, 'Continue without signing in');

    expect(router.replace)
      .toHaveBeenCalledWith('/(tabs)/profile');
  }
);

// ==================================================
// LOGIN MFA VERIFICATION
// ==================================================

test.each([
  ['authenticated', '/(tabs)/home'],
  ['onboarding', '/(setup)/your-name'],
])('MFA verification follows the %s destination',
  async (status, destination) => {
    context.completeMfa.mockResolvedValue(status);

    const view = await mount(Verify2FA);

    await fill(
      view,
      'Authenticator or recovery code',
      ' 123456 '
    );

    await press(view, 'Verify and sign in');

    await waitFor(() => {
      expect(router.replace)
        .toHaveBeenCalledWith(destination);
    });

    expect(context.completeMfa)
      .toHaveBeenCalledWith('123456');
  }
);

test('MFA recovery code is submitted unchanged',
  async () => {
    const view = await mount(Verify2FA);

    await fill(
      view,
      'Authenticator or recovery code',
      'aaaaaaaa-bbbbbbbb'
    );

    await press(view, 'Verify and sign in');

    expect(context.completeMfa)
      .toHaveBeenCalledWith('aaaaaaaa-bbbbbbbb');
  }
);

test.each([
  [Error('Invalid code'), 'Invalid code'],
  ['unknown', 'Verification failed'],
])('MFA displays verification failure',
  async (failure, message) => {
    context.completeMfa.mockRejectedValue(failure);

    const view = await mount(Verify2FA);

    await fill(
      view,
      'Authenticator or recovery code',
      '123456'
    );

    await press(view, 'Verify and sign in');

    expect(await view.findByText(message)).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  }
);

test('MFA cannot be submitted without an active challenge',
  async () => {
    context.pendingMfa = false;

    const view = await mount(Verify2FA);

    await press(view, 'Verify and sign in');

    expect(context.completeMfa).not.toHaveBeenCalled();
  }
);

test('MFA cancellation clears the challenge and returns to login',
  async () => {
    const view = await mount(Verify2FA);

    await press(view, 'Cancel and return to sign in');

    expect(context.cancelMfa).toHaveBeenCalledTimes(1);

    expect(router.replace)
      .toHaveBeenCalledWith('/(auth)/login');
  }
);

// ==================================================
// SECURITY SCREEN / MFA MANAGEMENT
// ==================================================

test('guest cannot manage account security', async () => {
  context.user = null;

  const view = await mount(SecurityScreen);

  expect(view.getByText(
    'Sign in to manage account security.'
  )).toBeTruthy();

  await press(view, 'Sign in');

  expect(router.replace)
    .toHaveBeenCalledWith('/(auth)/login');

  expect(authApi.mfaStatus).not.toHaveBeenCalled();
});

test('disabled MFA status exposes the setup operation',
  async () => {
    const view = await mount(SecurityScreen);

    expect(await button(
      view, 'Enable two-factor authentication'
    )).toBeTruthy();

    expect(authApi.mfaStatus).toHaveBeenCalledWith(token);
  }
);

test('MFA status failure blocks changes until retry',
  async () => {
    authApi.mfaStatus.mockRejectedValueOnce(
      Error('Security service unavailable')
    );

    const view = await mount(SecurityScreen);

    await button(view, 'Retry security status');

    expect(view.queryByRole('button', {
      name: 'Enable two-factor authentication',
    })).toBeNull();

    await press(view, 'Retry security status');

    expect(await button(
      view, 'Enable two-factor authentication'
    )).toBeTruthy();
  }
);

test('missing token prevents security status requests',
  async () => {
    context.getToken.mockResolvedValue(null);

    const view = await mount(SecurityScreen);

    await button(view, 'Retry security status');

    expect(authApi.mfaStatus).not.toHaveBeenCalled();
  }
);

test('MFA setup displays the server-provided setup secret',
  async () => {
    const view = await mount(SecurityScreen);

    await press(view, 'Enable two-factor authentication');

    expect(await view.findByText(
      'SYNTHETIC-TEST-SECRET'
    )).toBeTruthy();

    expect(authApi.mfaSetup)
      .toHaveBeenCalledWith(token);

    expect(authApi.mfaEnable)
      .not.toHaveBeenCalled();
  }
);

test('MFA setup can be cancelled before activation',
  async () => {
    const view = await mount(SecurityScreen);

    await press(view, 'Enable two-factor authentication');

    await press(view, 'Cancel setup');

    expect(view.queryByText(
      'SYNTHETIC-TEST-SECRET'
    )).toBeNull();

    expect(authApi.mfaEnable).not.toHaveBeenCalled();
  }
);

test('MFA setup rejects an invalid authenticator code',
  async () => {
    const view = await mount(SecurityScreen);

    await press(view, 'Enable two-factor authentication');

    await fill(view, '6-digit authenticator code', '12');

    await press(view, 'Confirm & enable');

    expect(await view.findByText(
      'Enter a valid 6-digit code.'
    )).toBeTruthy();

    expect(authApi.mfaEnable).not.toHaveBeenCalled();
  }
);

test('successful MFA activation replaces the session and displays recovery codes',
  async () => {
    const view = await mount(SecurityScreen);

    await press(view, 'Enable two-factor authentication');

    await fill(view, '6-digit authenticator code', '123456');

    await press(view, 'Confirm & enable');

    expect(await view.findByText(
      'aaaaaaaa-bbbbbbbb'
    )).toBeTruthy();

    expect(authApi.mfaEnable)
      .toHaveBeenCalledWith(token, '123456');

    expect(context.replaceSession)
      .toHaveBeenCalledTimes(1);

    await press(view, 'I saved these codes');

    expect(view.queryByText(
      'aaaaaaaa-bbbbbbbb'
    )).toBeNull();
  }
);

test('MFA activation discards recovery codes when the replacement session is stale',
  async () => {
    const view = await mount(SecurityScreen);
    await press(view, 'Enable two-factor authentication');
    await fill(view, '6-digit authenticator code', '123456');

    context.replaceSession.mockResolvedValueOnce(epoch + 1);
    await press(view, 'Confirm & enable');

    await waitFor(() => expect(context.replaceSession).toHaveBeenCalled());
    expect(view.queryByText('aaaaaaaa-bbbbbbbb')).toBeNull();
    expect(authApi.mfaEnable).toHaveBeenCalledWith(token, '123456');
  }
);

test('failed MFA setup displays the original error',
  async () => {
    authApi.mfaSetup.mockRejectedValue(
      Error('Cannot initialize authenticator')
    );

    const view = await mount(SecurityScreen);

    await press(view, 'Enable two-factor authentication');

    expect(await view.findByText(
      'Cannot initialize authenticator'
    )).toBeTruthy();
  }
);

test('failed MFA activation does not replace session credentials',
  async () => {
    authApi.mfaEnable.mockRejectedValue(
      Error('Invalid authenticator code')
    );

    const view = await mount(SecurityScreen);

    await press(view, 'Enable two-factor authentication');

    await fill(view, '6-digit authenticator code', '123456');

    await press(view, 'Confirm & enable');

    expect(await view.findByText(
      'Invalid authenticator code'
    )).toBeTruthy();

    expect(context.replaceSession)
      .not.toHaveBeenCalled();
  }
);

test('recovery code rotation requires explicit confirmation',
  async () => {
    enabled = true;

    const view = await mount(SecurityScreen);

    await fill(
      view,
      'Authenticator code for new recovery codes',
      '123456'
    );

    await press(view, 'Generate new recovery codes');

    expect(authApi.mfaRegenerateRecoveryCodes)
      .not.toHaveBeenCalled();

    await confirmAlert('Replace codes');

    expect(await view.findByText(
      'cccccccc-dddddddd'
    )).toBeTruthy();

    expect(authApi.mfaRegenerateRecoveryCodes)
      .toHaveBeenCalledWith(token, '123456');
  }
);

test('invalid recovery rotation code cannot trigger the API',
  async () => {
    enabled = true;

    const view = await mount(SecurityScreen);

    await fill(
      view,
      'Authenticator code for new recovery codes',
      '123'
    );

    await press(view, 'Generate new recovery codes');

    expect(authApi.mfaRegenerateRecoveryCodes)
      .not.toHaveBeenCalled();

    expect(Alert.alert).not.toHaveBeenCalled();
  }
);

test.each([
  '123456',
  'aaaaaaaa-bbbbbbbb',
])('disabling MFA supports valid verification code %s',
  async code => {
    enabled = true;

    const view = await mount(SecurityScreen);

    await fill(
      view,
      'Authenticator or recovery code',
      code
    );

    await press(view, 'Disable 2FA');

    expect(authApi.mfaDisable).not.toHaveBeenCalled();

    await confirmAlert('Disable');

    await waitFor(() => {
      expect(authApi.mfaDisable)
        .toHaveBeenCalledWith(token, code);
    });

    expect(context.replaceSession)
      .toHaveBeenCalledTimes(1);

    expect(await button(
      view, 'Enable two-factor authentication'
    )).toBeTruthy();
  }
);

test('MFA disable rejects invalid verification input',
  async () => {
    enabled = true;

    const view = await mount(SecurityScreen);

    await fill(
      view,
      'Authenticator or recovery code',
      'invalid'
    );

    await press(view, 'Disable 2FA');
    await confirmAlert('Disable');

    expect(await view.findByText(
      'Enter a valid verification code.'
    )).toBeTruthy();

    expect(authApi.mfaDisable).not.toHaveBeenCalled();
  }
);

test('MFA disable failure preserves the current session',
  async () => {
    enabled = true;

    authApi.mfaDisable.mockRejectedValue(
      Error('Verification rejected')
    );

    const view = await mount(SecurityScreen);

    await fill(
      view,
      'Authenticator or recovery code',
      '123456'
    );

    await press(view, 'Disable 2FA');
    await confirmAlert('Disable');

    expect(await view.findByText(
      'Verification rejected'
    )).toBeTruthy();

    expect(context.replaceSession)
      .not.toHaveBeenCalled();
  }
);

test.each([
  ['status', 'Cannot load security settings.'],
  ['setup', 'Cannot start 2FA.'],
  ['enable', 'Cannot enable 2FA.'],
  ['recovery', 'Could not confirm recovery code rotation.'],
  ['disable', 'Cannot disable 2FA.'],
])('shows a safe fallback for a non-Error %s failure', async (operation, message) => {
  const failure = { reason: 'synthetic failure' };

  if (operation === 'status') {
    authApi.mfaStatus.mockRejectedValue(failure);
  } else if (operation === 'setup') {
    authApi.mfaSetup.mockRejectedValue(failure);
  } else if (operation === 'enable') {
    authApi.mfaEnable.mockRejectedValue(failure);
  } else if (operation === 'recovery') {
    enabled = true;
    authApi.mfaRegenerateRecoveryCodes.mockRejectedValue(failure);
  } else {
    enabled = true;
    authApi.mfaDisable.mockRejectedValue(failure);
  }

  const view = await mount(SecurityScreen);

  if (operation === 'status') {
    await view.findByText(/Cannot load security settings\./);
  } else if (operation === 'setup') {
    await press(view, 'Enable two-factor authentication');
    await view.findByText(message);
  } else if (operation === 'enable') {
    await press(view, 'Enable two-factor authentication');
    await fill(view, '6-digit authenticator code', '123456');
    await press(view, 'Confirm & enable');
    await view.findByText(message);
  } else if (operation === 'recovery') {
    await fill(view, 'Authenticator code for new recovery codes', '123456');
    await press(view, 'Generate new recovery codes');
    await confirmAlert('Replace codes');
    await view.findByText(message);
  } else {
    await fill(view, 'Authenticator or recovery code', '123456');
    await press(view, 'Disable 2FA');
    await confirmAlert('Disable');
    await view.findByText(message);
  }
});

test('backgrounding the app hides authenticator information',
  async () => {
    const view = await mount(SecurityScreen);

    await press(view, 'Enable two-factor authentication');

    await fill(
      view,
      '6-digit authenticator code',
      '123456'
    );

    await background('background');

    expect(view.queryByText(
      'SYNTHETIC-TEST-SECRET'
    )).toBeNull();

    expect(view.getByText(
      'Authenticator information is temporarily hidden.'
    )).toBeTruthy();

    await background('active');

    const input = await view.findByLabelText(
      '6-digit authenticator code'
    );

    expect(input.props.value).toBe('');
  }
);

// ==================================================
// CHANGE PASSWORD
// ==================================================

async function passwordScreen() {
  const view = await mount(ChangePasswordScreen);

  await waitFor(() => {
    expect(view.getByRole('button', {
      name: 'Update Password',
    })).toBeEnabled();
  });

  return view;
}

async function fillPasswords(
  view,
  current = 'old-password',
  next = 'new-password-123',
  confirmation = next
) {
  await fill(view, 'Current password', current);
  await fill(view, 'New password', next);
  await fill(view, 'Confirm new password', confirmation);
}

test('password settings require authentication', async () => {
  context.user = null;

  const view = await mount(ChangePasswordScreen);

  expect(view.getByText('/(auth)/login')).toBeTruthy();

  expect(connectedAccountsApi.list)
    .not.toHaveBeenCalled();
});

test('Google-only account is directed to password creation',
  async () => {
    connectedAccountsApi.list.mockResolvedValue({
      hasPassword: false,
      canSetPassword: true,
    });

    const view = await mount(ChangePasswordScreen);

    expect(await view.findByText(
      'Set your TED password'
    )).toBeTruthy();

    expect(ConnectedAccounts).toHaveBeenCalled();

    expect(authApi.changePassword)
      .not.toHaveBeenCalled();
  }
);

test('unsupported accounts cannot change passwords',
  async () => {
    connectedAccountsApi.list.mockResolvedValue({
      hasPassword: false,
      canSetPassword: false,
    });

    const view = await mount(ChangePasswordScreen);

    expect(await view.findByText(
      'Password management is unavailable for this account.'
    )).toBeTruthy();
  }
);

test('account-type verification can be retried',
  async () => {
    connectedAccountsApi.list.mockRejectedValueOnce(
      Error('Account lookup failed')
    );

    const view = await mount(ChangePasswordScreen);

    expect(await view.findByText(
      'Account lookup failed'
    )).toBeTruthy();

    await press(view, 'Retry');

    await waitFor(() => {
      expect(view.getByRole('button', {
        name: 'Update Password',
      })).toBeEnabled();
    });

    expect(connectedAccountsApi.list)
      .toHaveBeenCalledTimes(2);
  }
);

test.each([
  ['', 'new-password-123', 'new-password-123',
    'Enter your current password.'],

  ['old-password', 'short', 'short',
    'Use at least 12 characters.'],

  ['old-password', 'new-password-123', 'different-password',
    'New passwords do not match.'],

  ['same-password-123', 'same-password-123', 'same-password-123',
    'Choose a different password.'],
])('password validation blocks an invalid form',
  async (current, next, confirmation, message) => {
    const view = await passwordScreen();

    await fillPasswords(
      view, current, next, confirmation
    );

    await press(view, 'Update Password');

    expect(await view.findByText(message)).toBeTruthy();

    expect(authApi.changePassword)
      .not.toHaveBeenCalled();
  }
);

test('MFA-enabled password change requires a valid code',
  async () => {
    enabled = true;

    const view = await passwordScreen();

    await fillPasswords(view);
    await press(view, 'Update Password');

    expect(await view.findByText(
      'Enter your current 6-digit authenticator code.'
    )).toBeTruthy();

    expect(authApi.changePassword)
      .not.toHaveBeenCalled();
  }
);

test.each([false, true])(
  'valid password change performs local credential cleanup with MFA=%s',
  async mfa => {
    enabled = mfa;

    const view = await passwordScreen();

    await fillPasswords(view);

    if (mfa) {
      await fill(view, 'Authenticator code', '123456');
    }

    await press(view, 'Update Password');

    await waitFor(() => {
      expect(context.clearLocalSession)
        .toHaveBeenCalledTimes(1);
    });

    expect(authApi.changePassword)
      .toHaveBeenCalledWith(
        token,
        'old-password',
        'new-password-123',
        mfa ? '123456' : undefined
      );

    expect(await view.findByText(
      'Password updated on the server. Please sign in again.'
    )).toBeTruthy();
  }
);

test('failed password change retains the session',
  async () => {
    authApi.changePassword.mockRejectedValue(
      Error('Incorrect current password')
    );

    const view = await passwordScreen();

    await fillPasswords(view);
    await press(view, 'Update Password');

    expect(await view.findByText(
      /Incorrect current password/
    )).toBeTruthy();

    expect(context.clearLocalSession)
      .not.toHaveBeenCalled();
  }
);

test('cleanup failure after password change reports uncertainty',
  async () => {
    context.clearLocalSession.mockRejectedValue(
      Error('Secure storage unavailable')
    );

    const view = await passwordScreen();

    await fillPasswords(view);
    await press(view, 'Update Password');

    expect(await view.findByText(
      'Password changed, but local cleanup could not be confirmed. Sign in again.'
    )).toBeTruthy();
  }
);

test('password visibility toggle applies to the form',
  async () => {
    const view = await passwordScreen();

    expect(view.getByLabelText('Current password')
      .props.secureTextEntry).toBe(true);

    await fireEvent.press(
      view.getByRole('checkbox', {
        name: 'Show passwords',
      })
    );

    expect(view.getByLabelText('Current password')
      .props.secureTextEntry).toBe(false);

    await fireEvent.press(
      view.getByRole('checkbox', {
        name: 'Hide passwords',
      })
    );

    expect(view.getByLabelText('Current password')
      .props.secureTextEntry).toBe(true);
  }
);

test('password information is hidden while backgrounded',
  async () => {
    const view = await passwordScreen();

    await fillPasswords(view);
    await background('background');

    expect(view.getByText(
      'Password information is temporarily hidden.'
    )).toBeTruthy();

    expect(view.queryByLabelText(
      'Current password'
    )).toBeNull();

    await background('active');

    expect(await view.findByLabelText(
      'Current password'
    )).toBeTruthy();
  }
);

// ==================================================
// DEVICE SESSION MANAGEMENT
// ==================================================

function device(id, platform, current = false) {
  return {
    id,
    devicePlatform: platform,
    current,
    createdAt: date,
    lastActiveAt: date,
    expiresAt: date,
  };
}

test('guest session manager does not retrieve account sessions',
  async () => {
    context.user = null;

    await mount(SessionManager);

    expect(sessionApi.list).not.toHaveBeenCalled();
  }
);

test('session manager displays current and other device types',
  async () => {
    sessionApi.list.mockResolvedValue({
      sessions: [
        device('a', 'android', true),
        device('b', 'ios'),
        device('c', 'web'),
        device('d', null),
      ],
      hasMore: true,
    });

    const view = await mount(SessionManager);

    for (const label of [
      'Android device',
      'iOS device',
      'Web browser',
      'Unknown device',
    ]) {
      expect(await view.findByText(label)).toBeTruthy();
    }

    expect(view.getByText('Current session')).toBeTruthy();

    expect(view.queryByLabelText(
      'Revoke Android device session'
    )).toBeNull();

    expect(view.getByText(
      /Only the first 100 other sessions/
    )).toBeTruthy();
  }
);

test('session manager displays an empty state',
  async () => {
    const view = await mount(SessionManager);

    expect(await view.findByText(
      'No active sessions found.'
    )).toBeTruthy();
  }
);

test('session manager refresh retrieves a new list',
  async () => {
    const view = await mount(SessionManager);

    await view.findByText('No active sessions found.');

    sessionApi.list.mockResolvedValue({
      sessions: [device('new', 'web')],
      hasMore: false,
    });

    await press(view, 'Refresh sessions');

    expect(await view.findByText(
      'Web browser'
    )).toBeTruthy();

    expect(sessionApi.list).toHaveBeenCalledTimes(2);
  }
);

test('session refresh requested while loading is replayed after completion',
  async () => {
    let resolveFirst;
    sessionApi.list
      .mockImplementationOnce(() => new Promise(resolve => {
        resolveFirst = resolve;
      }))
      .mockResolvedValueOnce({
        sessions: [device('reloaded', 'web')],
        hasMore: false,
      });

    const view = await mount(SessionManager);
    await waitFor(() => expect(sessionApi.list).toHaveBeenCalledTimes(1));

    await background('active');
    await act(async () => resolveFirst({ sessions: [], hasMore: false }));

    expect(await view.findByText('Web browser')).toBeTruthy();
    expect(sessionApi.list).toHaveBeenCalledTimes(2);
  }
);

test('session revocation requires confirmation',
  async () => {
    sessionApi.list.mockResolvedValue({
      sessions: [
        device('other-device', 'ios'),
      ],
      hasMore: false,
    });

    const view = await mount(SessionManager);

    await view.findByText('iOS device');

    await press(view, 'Revoke iOS device session');

    expect(sessionApi.revoke).not.toHaveBeenCalled();

    sessionApi.list.mockResolvedValue({
      sessions: [],
      hasMore: false,
    });

    await confirmAlert('Revoke');

    expect(sessionApi.revoke)
      .toHaveBeenCalledWith(token, 'other-device');

    expect(await view.findByText(
      'No active sessions found.'
    )).toBeTruthy();
  }
);

test('a stale confirmation cannot revoke a different session',
  async () => {
    sessionApi.list.mockResolvedValue({
      sessions: [device('other', 'web')],
      hasMore: false,
    });

    const view = await mount(SessionManager);

    await view.findByText('Web browser');

    await press(view, 'Revoke Web browser session');

    ++epoch;

    await confirmAlert('Revoke');

    expect(sessionApi.revoke).not.toHaveBeenCalled();
  }
);

test('session list failure can be recovered by refreshing',
  async () => {
    sessionApi.list.mockRejectedValueOnce(
      Error('Sessions unavailable')
    );

    const view = await mount(SessionManager);

    expect(await view.findByText(
      'Sessions unavailable'
    )).toBeTruthy();

    await press(view, 'Refresh sessions');

    expect(await view.findByText(
      'No active sessions found.'
    )).toBeTruthy();
  }
);

test('signing out all devices redirects after confirmed revocation',
  async () => {
    const view = await mount(SessionManager);

    await view.findByText('No active sessions found.');

    await press(view, 'Sign out of all devices');

    expect(context.signOutAll).not.toHaveBeenCalled();

    await confirmAlert('Sign out');

    expect(context.signOutAll).toHaveBeenCalledTimes(1);

    expect(router.replace)
      .toHaveBeenCalledWith('/welcome');
  }
);

test('sign-out-all failure is visible and does not redirect',
  async () => {
    context.signOutAll.mockRejectedValue(
      Error('Remote logout failed')
    );

    const view = await mount(SessionManager);

    await view.findByText('No active sessions found.');

    await press(view, 'Sign out of all devices');
    await confirmAlert('Sign out');

    expect(await view.findByText(
      'Remote logout failed'
    )).toBeTruthy();

    expect(router.replace).not.toHaveBeenCalled();
  }
);

// ==================================================
// SECURITY ACTIVITY
// ==================================================

function event(id, type) {
  return {
    id,
    type,
    createdAt: date,
  };
}

test('guest does not retrieve private security activity',
  async () => {
    context.user = null;

    await mount(SecurityActivity);

    expect(securityActivityApi.list)
      .not.toHaveBeenCalled();
  }
);

test('activity screen displays an empty state',
  async () => {
    const view = await mount(SecurityActivity);

    expect(await view.findByText(
      'No recent security activity.'
    )).toBeTruthy();
  }
);

test('activity refresh during an in-flight request is ignored',
  async () => {
    let finish;
    securityActivityApi.list.mockImplementationOnce(() =>
      new Promise(resolve => {
        finish = resolve;
      })
    );

    const view = await mount(SecurityActivity);

    await waitFor(() => {
      expect(securityActivityApi.list).toHaveBeenCalledTimes(1);
    });

    await background('active');

    expect(securityActivityApi.list).toHaveBeenCalledTimes(1);

    await act(async () => {
      finish({ events: [], hasMore: false, nextCursor: null });
    });

    expect(await view.findByText(
      'No recent security activity.'
    )).toBeTruthy();
  }
);

test.each([
  ['SESSION_CREATED', 'New session created'],
  ['SESSION_REVOKED', 'Other session revoked'],
  ['SIGNED_OUT', 'Signed out'],
  ['ALL_SESSIONS_REVOKED', 'All sessions revoked'],
  ['PASSWORD_CHANGED', 'Password set or changed'],
  ['PASSWORD_RESET', 'Password reset'],
  ['EMAIL_CHANGED', 'Email address changed'],
  ['GOOGLE_LINKED', 'Google account connected'],
  ['GOOGLE_UNLINKED', 'Google account disconnected'],
  ['MFA_ENABLED', 'Two-factor authentication enabled'],
  ['MFA_DISABLED', 'Two-factor authentication disabled'],
  ['RECOVERY_CODES_REGENERATED', 'Recovery codes replaced'],
  ['PASSWORD_LOGIN_FAILED', 'Unsuccessful password sign-in'],
  ['MFA_VERIFICATION_FAILED', 'Unsuccessful authenticator verification'],
  ['REFRESH_TOKEN_REPLAY', 'Refresh token reuse detected; session revoked'],
  ['UNKNOWN', 'Account security event'],
])('security event %s displays an appropriate label',
  async (type, label) => {
    securityActivityApi.list.mockResolvedValue({
      events: [event('event-1', type)],
      hasMore: false,
      nextCursor: null,
    });

    const view = await mount(SecurityActivity);

    expect(await view.findByText(label)).toBeTruthy();
  }
);

test('security activity pagination deduplicates overlapping events',
  async () => {
    const first = event('one', 'SESSION_CREATED');
    const second = event('two', 'MFA_ENABLED');

    securityActivityApi.list
      .mockResolvedValueOnce({
        events: [first],
        hasMore: true,
        nextCursor: 'cursor-1',
      })
      .mockResolvedValueOnce({
        events: [first, second],
        hasMore: false,
        nextCursor: null,
      });

    const view = await mount(SecurityActivity);

    await view.findByText('New session created');

    await press(view, 'Load older activity');

    expect(await view.findByText(
      'Two-factor authentication enabled'
    )).toBeTruthy();

    expect(view.getAllByText(
      'New session created'
    )).toHaveLength(1);

    expect(securityActivityApi.list)
      .toHaveBeenLastCalledWith(token, 'cursor-1');

    expect(view.queryByRole('button', {
      name: 'Load older activity',
    })).toBeNull();
  }
);

test.each([
  null,
  {},
  Array.from({ length: 51 }, (_, i) =>
    event(String(i), 'SESSION_CREATED')
  ),
])('invalid security activity payload is rejected',
  async events => {
    securityActivityApi.list.mockResolvedValue({
      events,
      hasMore: false,
    });

    const view = await mount(SecurityActivity);

    expect(await view.findByText(
      'Invalid activity response.'
    )).toBeTruthy();
  }
);

test('activity errors can be recovered by refreshing',
  async () => {
    securityActivityApi.list.mockRejectedValueOnce(
      Error('Activity unavailable')
    );

    const view = await mount(SecurityActivity);

    expect(await view.findByText(
      'Activity unavailable'
    )).toBeTruthy();

    await press(view, 'Refresh activity');

    expect(await view.findByText(
      'No recent security activity.'
    )).toBeTruthy();
  }
);

test('missing token prevents private activity access',
  async () => {
    context.getToken.mockResolvedValue(null);

    const view = await mount(SecurityActivity);

    expect(await view.findByText(
      'Sign in again.'
    )).toBeTruthy();

    expect(securityActivityApi.list)
      .not.toHaveBeenCalled();
  }
);

// ==================================================
// ACCOUNT DATA MANAGEMENT
// ==================================================

async function dataScreen(action = 'export') {
  const view = await mount(AccountDataScreen);

  const name = action === 'delete'
    ? 'Delete account'
    : 'Export account data';

  await waitFor(() => {
    expect(view.getByRole('button', { name }))
      .toBeEnabled();
  });

  await press(view, name);

  return view;
}

test('guest account data screen requires sign-in',
  async () => {
    context.user = null;

    const view = await mount(AccountDataScreen);

    await press(view, 'Sign in');

    expect(router.push)
      .toHaveBeenCalledWith('/(auth)/login');

    expect(accountDataApi.exportAccount)
      .not.toHaveBeenCalled();
  }
);

test('account data security verification failure can be retried',
  async () => {
    connectedAccountsApi.list.mockRejectedValueOnce(
      Error('Cannot verify account')
    );

    const view = await mount(AccountDataScreen);

    expect(await view.findByText(
      'Cannot verify account'
    )).toBeTruthy();

    await press(view, 'Retry account verification');

    await waitFor(() => {
      expect(view.getByRole('button', {
        name: 'Export account data',
      })).toBeEnabled();
    });
  }
);

test('non-patient accounts cannot initiate account deletion',
  async () => {
    context.user = {
      ...user,
      role: 'ADMIN',
    };

    const view = await mount(AccountDataScreen);

    await waitFor(() => {
      expect(view.getByRole('button', {
        name: 'Export account data',
      })).toBeEnabled();
    });

    await press(view, 'Delete account');

    expect(view.getByText(
      'Contact support to delete this account.'
    )).toBeTruthy();

    expect(view.queryByLabelText(
      'Type DELETE to confirm'
    )).toBeNull();

    expect(accountDataApi.deleteAccount)
      .not.toHaveBeenCalled();
  }
);

test('non-Android platform cannot export files',
  async () => {
    Platform.OS = 'ios';

    const view = await mount(AccountDataScreen);

    const control = await button(
      view,
      'Export currently available on Android'
    );

    expect(control).toBeDisabled();

    await fireEvent.press(control);

    expect(accountDataApi.exportAccount)
      .not.toHaveBeenCalled();
  }
);

test('export submission stops if the platform changes away from Android',
  async () => {
    const view = await dataScreen();

    await fill(view, 'Current password', 'synthetic-password');

    Platform.OS = 'ios';

    await press(view, 'Verify and export');

    expect(accountDataApi.exportAccount).not.toHaveBeenCalled();
    expect(saveAccountData).not.toHaveBeenCalled();
  }
);

test('export requires the current password',
  async () => {
    const view = await dataScreen();

    await press(view, 'Verify and export');

    expect(accountDataApi.exportAccount)
      .not.toHaveBeenCalled();
  }
);

test.each([false, true])(
  'account export verifies password and MFA=%s',
  async mfa => {
    enabled = mfa;

    const view = await dataScreen();

    await fill(view, 'Current password', 'test-password');

    if (mfa) {
      await fill(view, 'Authenticator code', '123456');
    }

    await press(view, 'Verify and export');

    expect(await view.findByText(
      'Account data saved successfully.'
    )).toBeTruthy();

    expect(accountDataApi.exportAccount)
      .toHaveBeenCalledWith(
        token,
        'test-password',
        mfa ? '123456' : undefined
      );

    expect(saveAccountData)
      .toHaveBeenCalledWith(
        expect.any(Object),
        1,
        expect.any(Function),
        user.id
      );

    expect(view.queryByLabelText(
      'Current password'
    )).toBeNull();
  }
);

test('export warns when retained security records are truncated',
  async () => {
    accountDataApi.exportAccount.mockResolvedValue({
      completeness: {
        sessionsTruncated: true,
        eventsTruncated: false,
      },
    });

    const view = await dataScreen();

    await fill(view, 'Current password', 'test-password');
    await press(view, 'Verify and export');

    expect(await view.findByText(
      'Account data saved. Some older security records were omitted.'
    )).toBeTruthy();
  }
);

test('cancelled file export is not reported as successful',
  async () => {
    saveAccountData.mockResolvedValue(false);

    const view = await dataScreen();

    await fill(view, 'Current password', 'test-password');
    await press(view, 'Verify and export');

    expect(await view.findByText(
      'File export cancelled.'
    )).toBeTruthy();

    expect(view.queryByText(
      'Account data saved successfully.'
    )).toBeNull();
  }
);

test('failed export never writes a local file',
  async () => {
    accountDataApi.exportAccount.mockRejectedValue(
      Error('Identity verification failed')
    );

    const view = await dataScreen();

    await fill(view, 'Current password', 'test-password');
    await press(view, 'Verify and export');

    expect(await view.findByText(
      'Identity verification failed'
    )).toBeTruthy();

    expect(saveAccountData).not.toHaveBeenCalled();
  }
);

test('account deletion requires exact DELETE confirmation',
  async () => {
    const view = await dataScreen('delete');

    await fill(view, 'Current password', 'test-password');

    await fill(
      view,
      'Type DELETE to confirm',
      'delete'
    );

    await press(view, 'Permanently delete account');

    expect(accountDataApi.deleteAccount)
      .not.toHaveBeenCalled();
  }
);

test.each([false, true])(
  'confirmed account deletion clears credentials with queued avatar cleanup=%s',
  async queued => {
    accountDataApi.deleteAccount.mockResolvedValue({
      accountDeleted: true,
      avatarCleanupQueued: queued,
    });

    const view = await dataScreen('delete');

    await fill(view, 'Current password', 'test-password');
    await fill(view, 'Type DELETE to confirm', 'DELETE');

    await press(view, 'Permanently delete account');

    await waitFor(() => {
      expect(router.replace)
        .toHaveBeenCalledWith('/welcome');
    });

    expect(accountDataApi.deleteAccount)
      .toHaveBeenCalledWith(
        token,
        'test-password',
        'DELETE',
        undefined
      );

    expect(context.clearLocalSession)
      .toHaveBeenCalledTimes(1);
    expect(require('../src/features/track/resultstorage').ResultStorage.clearAll).toHaveBeenCalledWith(user.id);
    expect(require('../src/features/health/storage/deviceHealth').deviceHealth.erase).toHaveBeenCalledWith(user.id);

    expect(Alert.alert).toHaveBeenCalledWith(
      'Account deleted',
      queued
        ? 'Your account was deleted. Profile photo cleanup has been scheduled.'
        : 'Your account was deleted.'
    );
  }
);

test('unconfirmed deletion never clears local credentials',
  async () => {
    accountDataApi.deleteAccount.mockResolvedValue({
      accountDeleted: false,
    });

    const view = await dataScreen('delete');

    await fill(view, 'Current password', 'test-password');
    await fill(view, 'Type DELETE to confirm', 'DELETE');

    await press(view, 'Permanently delete account');

    expect(await view.findByText(
      'Account deletion could not be confirmed.'
    )).toBeTruthy();

    expect(context.clearLocalSession)
      .not.toHaveBeenCalled();
  }
);

test('cancel account verification removes sensitive inputs',
  async () => {
    const view = await dataScreen('delete');

    await fill(view, 'Current password', 'test-password');
    await fill(view, 'Type DELETE to confirm', 'DELETE');

    await press(view, 'Cancel');

    expect(view.queryByLabelText(
      'Current password'
    )).toBeNull();

    expect(accountDataApi.deleteAccount)
      .not.toHaveBeenCalled();

    await press(view, 'Delete account');

    expect(view.getByLabelText('Current password')
      .props.value).toBe('');

    expect(view.getByLabelText('Type DELETE to confirm')
      .props.value).toBe('');
  }
);

test('export asks the user to return to the foreground before saving',
  async () => {
    accountDataApi.exportAccount.mockImplementation(async () => {
      AppState.currentState = 'background';
      return { completeness: { sessionsTruncated: false, eventsTruncated: false } };
    });
    const view = await dataScreen();
    await fill(view, 'Current password', 'test-password');
    await press(view, 'Verify and export');

    expect(await view.findByText(
      'Return to the app and verify again to save your data.'
    )).toBeTruthy();
    expect(saveAccountData).not.toHaveBeenCalled();
  }
);

test('confirmed deletion reports local cleanup failure without redirecting',
  async () => {
    accountDataApi.deleteAccount.mockResolvedValue({
      accountDeleted: true,
      avatarCleanupQueued: false,
    });
    context.clearLocalSession.mockRejectedValueOnce(
      new Error('local cleanup failed')
    );
    const view = await dataScreen('delete');
    await fill(view, 'Current password', 'test-password');
    await fill(view, 'Type DELETE to confirm', 'DELETE');
    await press(view, 'Permanently delete account');

    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith(
      'Account deleted',
      'The server account was deleted, but local credential cleanup could not be confirmed.'
    ));
    expect(router.replace).not.toHaveBeenCalled();
  }
);

// ==================================================
// SHARED SETTINGS COMPONENTS
// ==================================================

test('account settings renders guest message rather than private content',
  async () => {
    context.user = null;

    const view = await mount(AccountSettingsPage, {
      guestDescription: 'Private account settings',
      children: React.createElement(
        Text, null, 'Private content'
      ),
    });

    expect(view.getByText(
      'Private account settings'
    )).toBeTruthy();

    expect(view.queryByText(
      'Private content'
    )).toBeNull();

    await press(view, 'Sign in');

    expect(router.push)
      .toHaveBeenCalledWith('/(auth)/login');
  }
);

test('account settings renders authenticated content',
  async () => {
    const view = await mount(AccountSettingsPage, {
      guestDescription: 'Sign in first',
      children: React.createElement(
        Text, null, 'Account controls'
      ),
    });

    expect(view.getByText('Account controls')).toBeTruthy();
    expect(view.queryByText('Sign in first')).toBeNull();
  }
);

test('loading account settings does not expose private content',
  async () => {
    context.loading = true;

    const view = await mount(AccountSettingsPage, {
      guestDescription: 'Sign in first',
      children: React.createElement(
        Text, null, 'Account controls'
      ),
    });

    expect(view.queryByText(
      'Account controls'
    )).toBeNull();
  }
);

test.each([false, true])(
  'screen container retains content with scrolling=%s',
  async scrollable => {
    const view = await mount(ScreenContainer, {
      scrollable,
      children: React.createElement(
        Text, null, 'Screen content'
      ),
    });

    expect(view.getByText('Screen content')).toBeTruthy();
  }
);

test.each([undefined, 'Manage account security'])(
  'settings row supports optional description',
  async description => {
    const onPress = jest.fn();
    const Icon = () => null;

    const view = await mount(SettingsRow, {
      title: 'Security',
      description,
      icon: Icon,
      onPress,
    });

    await press(view, 'Security');

    expect(onPress).toHaveBeenCalledTimes(1);

    if (description) {
      expect(view.getByText(description)).toBeTruthy();
    }
  }
);

test('Google-only account exports through a confirmed synthetic challenge', async () => {
  connectedAccountsApi.list.mockResolvedValue({
    hasPassword: false,
    canManageConnections: false,
    canSetPassword: true,
    providers: [{ provider: 'GOOGLE' }],
  });
  verification.ready = true;
  verification.getProof.mockReturnValue({ challengeId: 'synthetic-challenge', code: 'synthetic-proof' });
  googleActionApi.exportAccount.mockResolvedValue({ completeness: { sessionsTruncated: false, eventsTruncated: false } });
  saveAccountData.mockResolvedValue(true);
  const view = await mount(AccountDataScreen);
  await waitFor(() => expect(view.getByRole('button', { name: 'Export account data' })).toBeEnabled());
  await press(view, 'Export account data');
  await press(view, 'Verify and export');
  await waitFor(() => expect(googleActionApi.exportAccount).toHaveBeenCalledWith(token, { challengeId: 'synthetic-challenge', code: 'synthetic-proof' }));
  expect(verification.reset).toHaveBeenCalled();
  expect(saveAccountData).toHaveBeenCalledWith(expect.objectContaining({ completeness: expect.any(Object) }), 1, expect.any(Function), user.id);
  expect(await view.findByText('Account data saved successfully.')).toBeTruthy();
});

test('missing token reports sign-in requirement without requesting private data', async () => {
  const view = await dataScreen();
  context.getToken.mockResolvedValueOnce(null);
  await fill(view, 'Current password', 'synthetic-password');
  await press(view, 'Verify and export');
  expect(await view.findByText('Sign in again.')).toBeTruthy();
  expect(accountDataApi.exportAccount).not.toHaveBeenCalled();
});

test('MFA status failure blocks account actions until retry succeeds', async () => {
  authApi.mfaStatus.mockRejectedValueOnce(new Error('Synthetic status outage'));
  const view = await mount(AccountDataScreen);
  expect(await view.findByText('Synthetic status outage')).toBeTruthy();
  expect(view.getByRole('button', { name: 'Export account data' })).toBeDisabled();
  await press(view, 'Retry account verification');
  await waitFor(() => expect(view.getByRole('button', { name: 'Export account data' })).toBeEnabled());
});

test('Google-only account deletion uses a synthetic challenge and clears the session', async () => {
  connectedAccountsApi.list.mockResolvedValue({
    hasPassword: false,
    canManageConnections: false,
    canSetPassword: true,
    providers: [{ provider: 'GOOGLE' }],
  });
  verification.ready = true;
  verification.getProof.mockReturnValue({
    challengeId: 'synthetic-delete-challenge',
    code: 'synthetic-delete-proof',
  });
  googleActionApi.deleteAccount.mockResolvedValue({
    accountDeleted: true,
    avatarCleanupQueued: false,
  });

  const view = await mount(AccountDataScreen);
  await waitFor(() => expect(view.getByRole('button', { name: 'Delete account' })).toBeEnabled());
  await press(view, 'Delete account');
  await fill(view, 'Type DELETE to confirm', 'DELETE');
  await press(view, 'Permanently delete account');

  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/welcome'));
  expect(googleActionApi.deleteAccount).toHaveBeenCalledWith(
    token,
    'DELETE',
    { challengeId: 'synthetic-delete-challenge', code: 'synthetic-delete-proof' },
  );
  expect(accountDataApi.deleteAccount).not.toHaveBeenCalled();
  expect(context.clearLocalSession).toHaveBeenCalledTimes(1);
});

test('a deletion response from a replaced account cannot clear its session', async () => {
  let finishDeletion;
  accountDataApi.deleteAccount.mockImplementation(() => new Promise(resolve => {
    finishDeletion = resolve;
  }));

  const view = await dataScreen('delete');
  await fill(view, 'Current password', 'synthetic-password');
  await fill(view, 'Type DELETE to confirm', 'DELETE');
  await press(view, 'Permanently delete account');
  await waitFor(() => expect(accountDataApi.deleteAccount).toHaveBeenCalledTimes(1));

  epoch++;
  await act(async () => {
    finishDeletion({ accountDeleted: true, avatarCleanupQueued: false });
  });

  expect(context.clearLocalSession).not.toHaveBeenCalled();
  expect(router.replace).not.toHaveBeenCalled();
  expect(require('../src/features/track/resultstorage').ResultStorage.clearAll).toHaveBeenCalledWith(user.id);
  expect(require('../src/features/health/storage/deviceHealth').deviceHealth.erase).toHaveBeenCalledWith(user.id);
});

test('backgrounding account verification clears entered credentials', async () => {
  const view = await dataScreen('delete');
  await fill(view, 'Current password', 'synthetic-password');
  await fill(view, 'Type DELETE to confirm', 'DELETE');

  await background('background');

  expect(view.getByLabelText('Current password').props.value).toBe('');
  expect(view.getByLabelText('Type DELETE to confirm').props.value).toBe('');
  expect(accountDataApi.deleteAccount).not.toHaveBeenCalled();
});

test('account data screen keeps private controls hidden while session loads', async () => {
  context.loading = true;
  const view = await mount(AccountDataScreen);

  expect(view.toJSON()).not.toBeNull();
  expect(view.queryByText('Your data, your control.')).toBeNull();
  expect(view.queryByRole('button', { name: 'Export account data' })).toBeNull();
});

test('unavailable account verification links to connected account settings', async () => {
  connectedAccountsApi.list.mockResolvedValue({
    hasPassword: false,
    canManageConnections: false,
    canSetPassword: false,
    providers: [],
  });
  const view = await mount(AccountDataScreen);

  await press(view, 'Open security settings');

  expect(router.push).toHaveBeenCalledWith('/profile/connected-accounts');
  expect(view.getByRole('button', { name: 'Export account data' })).toBeDisabled();
});



// TED_BATCH06_SECURITY

describe('Security failure and account isolation contracts', () => {
  test('non-Error status rejection displays safe fallback guidance', async () => {
    authApi.mfaStatus.mockRejectedValueOnce('unexpected');

    const view = await mount(SecurityScreen);

    expect(await view.findByText(
      /Cannot load security settings/
    )).toBeTruthy();

    expect(view.getByText(
      /Enable and disable controls are unavailable/
    )).toBeTruthy();

    expect(view.getByRole('button', {
      name: /Retry security status/,
    })).toBeEnabled();

    expect(view.queryByRole('button', {
      name: 'Enable two-factor authentication',
    })).toBeNull();

    expect(authApi.mfaSetup).not.toHaveBeenCalled();
  });

  test('non-Error MFA setup rejection displays safe fallback guidance', async () => {
    authApi.mfaSetup.mockRejectedValueOnce('unexpected');

    const view = await mount(SecurityScreen);

    await press(view, 'Enable two-factor authentication');

    expect(await view.findByText(
      'Cannot start 2FA.'
    )).toBeTruthy();

    expect(context.replaceSession).not.toHaveBeenCalled();
  });

  test('non-Error MFA activation rejection does not establish credentials', async () => {
    authApi.mfaEnable.mockRejectedValueOnce('unexpected');

    const view = await mount(SecurityScreen);

    await press(view, 'Enable two-factor authentication');
    await fill(view, '6-digit authenticator code', '123456');
    await press(view, 'Confirm & enable');

    expect(await view.findByText(
      'Cannot enable 2FA.'
    )).toBeTruthy();

    expect(context.replaceSession).not.toHaveBeenCalled();
  });

  test('non-Error recovery rotation rejection has safe fallback guidance', async () => {
    enabled = true;

    authApi.mfaRegenerateRecoveryCodes
      .mockRejectedValueOnce('unexpected');

    const view = await mount(SecurityScreen);

    await fill(
      view,
      'Authenticator code for new recovery codes',
      '123456'
    );

    await press(view, 'Generate new recovery codes');
    await confirmAlert('Replace codes');

    expect(await view.findByText(
      'Could not confirm recovery code rotation.'
    )).toBeTruthy();
  });

  test('non-Error MFA disable rejection does not replace credentials', async () => {
    enabled = true;

    authApi.mfaDisable.mockRejectedValueOnce('unexpected');

    const view = await mount(SecurityScreen);

    await fill(
      view,
      'Authenticator or recovery code',
      '123456'
    );

    await press(view, 'Disable 2FA');
    await confirmAlert('Disable');

    expect(await view.findByText(
      'Cannot disable 2FA.'
    )).toBeTruthy();

    expect(context.replaceSession).not.toHaveBeenCalled();
  });

  test('stale MFA setup response never reveals an old account secret', async () => {
    authApi.mfaSetup.mockImplementationOnce(async () => {
      ++epoch;

      return {
        secret: 'STALE-SYNTHETIC-SECRET',
        uri: 'otpauth://totp/test?secret=TEST',
      };
    });

    const view = await mount(SecurityScreen);

    await press(view, 'Enable two-factor authentication');

    expect(authApi.mfaSetup).toHaveBeenCalled();

    expect(view.queryByText(
      'STALE-SYNTHETIC-SECRET'
    )).toBeNull();

    expect(context.replaceSession).not.toHaveBeenCalled();
  });

  test('stale MFA activation cannot replace another account session', async () => {
    const view = await mount(SecurityScreen);

    await press(view, 'Enable two-factor authentication');
    await fill(view, '6-digit authenticator code', '123456');

    authApi.mfaEnable.mockImplementationOnce(async () => {
      ++epoch;

      return {
        ...replacement,
        recoveryCodes: ['stale-recovery-code'],
      };
    });

    await press(view, 'Confirm & enable');

    expect(authApi.mfaEnable).toHaveBeenCalled();
    expect(context.replaceSession).not.toHaveBeenCalled();

    expect(view.queryByText(
      'stale-recovery-code'
    )).toBeNull();
  });

  test('loading account data does not retrieve private settings', async () => {
    context.loading = true;

    const view = await mount(AccountDataScreen);

    expect(view.queryByRole('button', {
      name: 'Export account data',
    })).toBeNull();

    expect(connectedAccountsApi.list).not.toHaveBeenCalled();
    expect(accountDataApi.exportAccount).not.toHaveBeenCalled();
  });

  test('missing account-data token prevents private requests', async () => {
    context.getToken.mockResolvedValue(null);

    const view = await mount(AccountDataScreen);

    expect(await view.findByText('Sign in again.'))
      .toBeTruthy();

    expect(connectedAccountsApi.list).not.toHaveBeenCalled();
    expect(accountDataApi.exportAccount).not.toHaveBeenCalled();
  });

  test('non-Error account verification failure uses safe guidance', async () => {
    connectedAccountsApi.list.mockRejectedValueOnce('unexpected');

    const view = await mount(AccountDataScreen);

    expect(await view.findByText(
      'Unable to load account security settings.'
    )).toBeTruthy();
  });

  test('export reports truncated security events independently of sessions', async () => {
    accountDataApi.exportAccount.mockResolvedValue({
      completeness: {
        sessionsTruncated: false,
        eventsTruncated: true,
      },
    });

    const view = await dataScreen();

    await fill(view, 'Current password', 'test-password');
    await press(view, 'Verify and export');

    expect(await view.findByText(
      'Account data saved. Some older security records were omitted.'
    )).toBeTruthy();
  });

  test('non-Error export rejection does not save account data', async () => {
    accountDataApi.exportAccount.mockRejectedValueOnce('unexpected');

    const view = await dataScreen();

    await fill(view, 'Current password', 'test-password');
    await press(view, 'Verify and export');

    expect(await view.findByText(
      'Unable to complete this request.'
    )).toBeTruthy();

    expect(saveAccountData).not.toHaveBeenCalled();
  });

  test('expired token prevents account export submission', async () => {
    const view = await dataScreen();

    await fill(view, 'Current password', 'test-password');

    context.getToken.mockResolvedValue(null);

    await press(view, 'Verify and export');

    expect(await view.findByText('Sign in again.'))
      .toBeTruthy();

    expect(accountDataApi.exportAccount).not.toHaveBeenCalled();
    expect(saveAccountData).not.toHaveBeenCalled();
  });

  test('export result for stale account cannot reach file storage', async () => {
    accountDataApi.exportAccount.mockImplementationOnce(async () => {
      ++epoch;

      return {
        completeness: {
          sessionsTruncated: false,
          eventsTruncated: false,
        },
      };
    });

    const view = await dataScreen();

    await fill(view, 'Current password', 'test-password');
    await press(view, 'Verify and export');

    expect(accountDataApi.exportAccount).toHaveBeenCalled();
    expect(saveAccountData).not.toHaveBeenCalled();
  });

  test('confirmed deletion from stale account cannot clear replacement credentials', async () => {
    accountDataApi.deleteAccount.mockImplementationOnce(async () => {
      ++epoch;

      return {
        accountDeleted: true,
        avatarCleanupQueued: false,
      };
    });

    const view = await dataScreen('delete');

    await fill(view, 'Current password', 'test-password');
    await fill(view, 'Type DELETE to confirm', 'DELETE');
    await press(view, 'Permanently delete account');

    expect(accountDataApi.deleteAccount).toHaveBeenCalled();

    expect(context.clearLocalSession).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  test('confirmed deletion reports uncertain local cleanup', async () => {
    context.clearLocalSession.mockRejectedValueOnce(
      new Error('Storage unavailable')
    );

    const view = await dataScreen('delete');

    await fill(view, 'Current password', 'test-password');
    await fill(view, 'Type DELETE to confirm', 'DELETE');
    await press(view, 'Permanently delete account');

    await waitFor(() => {
      expect(Alert.alert).toHaveBeenCalledWith(
        'Account deleted',
        'The server account was deleted, but local credential cleanup could not be confirmed.'
      );
    });

    expect(router.replace).not.toHaveBeenCalled();
  });
});



// TED_BATCH07_SECURITY

describe('TED Batch07 security boundaries', () => {

  test('password gate hides private fields while session is loading', async () => {
    context.loading = true;

    const view = await mount(ChangePasswordScreen);

    expect(view.queryByLabelText(
      'Current password'
    )).toBeNull();

    expect(connectedAccountsApi.list)
      .not.toHaveBeenCalled();
  });

  test('password gate rejects missing credentials', async () => {
    context.getToken.mockResolvedValue(null);

    const view = await mount(ChangePasswordScreen);

    expect(await view.findByText(
      'Sign in again.'
    )).toBeTruthy();

    expect(connectedAccountsApi.list)
      .not.toHaveBeenCalled();
  });

  test('password gate handles non-Error account lookup failure', async () => {
    connectedAccountsApi.list
      .mockRejectedValueOnce('unexpected');

    const view = await mount(ChangePasswordScreen);

    expect(await view.findByText(
      'Unable to verify account type.'
    )).toBeTruthy();

    await press(view, 'Retry');

    expect(await button(
      view, 'Update Password'
    )).toBeEnabled();
  });

  test('password gate abandons stale credential lookup', async () => {
    context.getToken.mockImplementationOnce(async () => {
      ++epoch;
      return token;
    });

    const view = await mount(ChangePasswordScreen);

    expect(connectedAccountsApi.list)
      .not.toHaveBeenCalled();

    expect(view.queryByLabelText(
      'Current password'
    )).toBeNull();
  });

  test('password gate ignores stale account lookup result', async () => {
    connectedAccountsApi.list
      .mockImplementationOnce(async () => {
        ++epoch;

        return {
          hasPassword: true,
          canManageConnections: true,
          canSetPassword: false,
          providers: [],
        };
      });

    const view = await mount(ChangePasswordScreen);

    expect(authApi.mfaStatus).not.toHaveBeenCalled();

    expect(view.queryByLabelText(
      'Current password'
    )).toBeNull();
  });

  test('password form retries failed MFA status lookup', async () => {
    authApi.mfaStatus
      .mockRejectedValueOnce(Error('Unavailable'));

    const view = await mount(ChangePasswordScreen);

    const retry = await view.findByRole('button', {
      name: /Security status unavailable/,
    });

    expect(view.getByRole('button', {
      name: 'Update Password',
    })).toBeDisabled();

    await fireEvent.press(retry);

    await waitFor(() => {
      expect(view.getByRole('button', {
        name: 'Update Password',
      })).toBeEnabled();
    });

    expect(authApi.mfaStatus)
      .toHaveBeenCalledTimes(2);
  });

  test('password MFA lookup fails safely when its token disappears', async () => {
    context.getToken
      .mockResolvedValueOnce(token)
      .mockResolvedValueOnce(null);

    const view = await mount(ChangePasswordScreen);

    expect(await view.findByText(
      /Security status unavailable/
    )).toBeTruthy();

    expect(authApi.mfaStatus).not.toHaveBeenCalled();
    expect(authApi.changePassword).not.toHaveBeenCalled();

    await press(view, /Security status unavailable/);

    await waitFor(() => {
      expect(view.getByRole('button', {
        name: 'Update Password',
      })).toBeEnabled();
    });
  });

  test('password submission rejects a missing access token', async () => {
    const view = await passwordScreen();

    await fillPasswords(view);

    context.getToken.mockResolvedValueOnce(null);

    await press(view, 'Update Password');

    expect(await view.findByText(
      /Sign in again\./
    )).toBeTruthy();

    expect(authApi.changePassword)
      .not.toHaveBeenCalled();

    expect(context.clearLocalSession)
      .not.toHaveBeenCalled();
  });

  test('password update handles a non-Error rejection', async () => {
    authApi.changePassword
      .mockRejectedValueOnce('unexpected');

    const view = await passwordScreen();

    await fillPasswords(view);
    await press(view, 'Update Password');

    expect(await view.findByText(
      /Password update could not be confirmed/
    )).toBeTruthy();

    expect(context.clearLocalSession)
      .not.toHaveBeenCalled();
  });

  test('password submission ignores credentials from an obsolete session', async () => {
    const view = await passwordScreen();

    await fillPasswords(view);

    context.getToken.mockImplementationOnce(async () => {
      ++epoch;
      return token;
    });

    await press(view, 'Update Password');

    expect(authApi.changePassword)
      .not.toHaveBeenCalled();

    expect(context.clearLocalSession)
      .not.toHaveBeenCalled();
  });

  test.each([false, true])(
    'stale password result cannot change another account, rejection=%s',
    async reject => {
      const view = await passwordScreen();

      await fillPasswords(view);

      authApi.changePassword
        .mockImplementationOnce(async () => {
          ++epoch;

          if (reject) {
            throw new Error('STALE-PASSWORD-ERROR');
          }

          return {};
        });

      await press(view, 'Update Password');

      expect(authApi.changePassword)
        .toHaveBeenCalledTimes(1);

      expect(context.clearLocalSession)
        .not.toHaveBeenCalled();

      expect(view.queryByText(
        /STALE-PASSWORD-ERROR/
      )).toBeNull();
    }
  );

  test.each(['response', 'error'])(
    'stale password MFA status %s cannot enable password changes',
    async outcome => {
      authApi.mfaStatus
        .mockImplementationOnce(async () => {
          ++epoch;

          if (outcome === 'error') {
            throw Error('STALE-MFA-ERROR');
          }

          return {
            enabled: false,
            recoveryCodesRemaining: 8,
          };
        });

      const view = await mount(ChangePasswordScreen);

      expect(await view.findByRole('button', {
        name: 'Update Password',
      })).toBeDisabled();

      expect(view.queryByText(
        /STALE-MFA-ERROR/
      )).toBeNull();

      expect(authApi.changePassword)
        .not.toHaveBeenCalled();
    }
  );

  // MFA operations: missing and stale tokens.

  async function prepareMfa(operation) {
    enabled =
      operation === 'rotate' ||
      operation === 'disable';

    const view = await mount(SecurityScreen);

    if (operation === 'setup') {
      await button(
        view, 'Enable two-factor authentication'
      );

      return {
        view,
        api: authApi.mfaSetup,
        submit: () => press(
          view, 'Enable two-factor authentication'
        ),
      };
    }

    if (operation === 'enable') {
      await press(
        view, 'Enable two-factor authentication'
      );

      await view.findByText(
        'SYNTHETIC-TEST-SECRET'
      );

      await fill(
        view, '6-digit authenticator code', '123456'
      );

      return {
        view,
        api: authApi.mfaEnable,
        submit: () => press(view, 'Confirm & enable'),
      };
    }

    if (operation === 'rotate') {
      await fill(
        view,
        'Authenticator code for new recovery codes',
        '123456'
      );

      await press(view, 'Generate new recovery codes');

      return {
        view,
        api: authApi.mfaRegenerateRecoveryCodes,
        submit: () => confirmAlert('Replace codes'),
      };
    }

    await fill(
      view, 'Authenticator or recovery code', '123456'
    );

    await press(view, 'Disable 2FA');

    return {
      view,
      api: authApi.mfaDisable,
      submit: () => confirmAlert('Disable'),
    };
  }

  test.each([
    'setup',
    'enable',
    'rotate',
    'disable',
  ])('MFA %s requires fresh access credentials', async operation => {
    const prepared = await prepareMfa(operation);

    prepared.api.mockClear();

    context.getToken.mockResolvedValueOnce(null);

    await prepared.submit();

    expect(await prepared.view.findByText(
      'Sign in again.'
    )).toBeTruthy();

    expect(prepared.api).not.toHaveBeenCalled();

    expect(context.replaceSession)
      .not.toHaveBeenCalled();
  });

  test.each([
    'setup',
    'enable',
    'rotate',
    'disable',
  ])('MFA %s stops after a stale credential lookup', async operation => {
    const prepared = await prepareMfa(operation);

    prepared.api.mockClear();

    context.getToken.mockImplementationOnce(async () => {
      ++epoch;
      return token;
    });

    await prepared.submit();

    expect(prepared.api).not.toHaveBeenCalled();

    expect(context.replaceSession)
      .not.toHaveBeenCalled();
  });

  test.each([
    'rotate',
    'disable',
  ])('stale MFA %s confirmation cannot perform an account operation', async operation => {
    const prepared = await prepareMfa(operation);

    ++epoch;

    await prepared.submit();

    expect(prepared.api).not.toHaveBeenCalled();

    expect(context.replaceSession)
      .not.toHaveBeenCalled();
  });

  test('stale recovery rotation response never displays old recovery codes', async () => {
    const prepared = await prepareMfa('rotate');

    authApi.mfaRegenerateRecoveryCodes
      .mockImplementationOnce(async () => {
        ++epoch;

        return {
          recoveryCodes: ['STALE-RECOVERY-CODE'],
          recoveryCodesRemaining: 1,
        };
      });

    await prepared.submit();

    expect(authApi.mfaRegenerateRecoveryCodes)
      .toHaveBeenCalled();

    expect(prepared.view.queryByText(
      'STALE-RECOVERY-CODE'
    )).toBeNull();
  });

  test('stale MFA disable response cannot replace session credentials', async () => {
    const prepared = await prepareMfa('disable');

    authApi.mfaDisable.mockImplementationOnce(async () => {
      ++epoch;
      return replacement;
    });

    await prepared.submit();

    expect(authApi.mfaDisable).toHaveBeenCalled();

    expect(context.replaceSession)
      .not.toHaveBeenCalled();
  });

  test.each([
    'setup',
    'enable',
    'rotate',
    'disable',
  ])('late MFA %s failure does not expose obsolete errors', async operation => {
    const prepared = await prepareMfa(operation);

    prepared.api.mockImplementationOnce(async () => {
      ++epoch;
      throw new Error('STALE-SECURITY-ERROR');
    });

    await prepared.submit();

    expect(prepared.api).toHaveBeenCalled();

    expect(prepared.view.queryByText(
      'STALE-SECURITY-ERROR'
    )).toBeNull();

    expect(context.replaceSession)
      .not.toHaveBeenCalled();
  });

  test.each(['token', 'response', 'error'])(
    'MFA status ignores stale %s',
    async stage => {
      if (stage === 'token') {
        context.getToken
          .mockImplementationOnce(async () => {
            ++epoch;
            return token;
          });
      } else {
        authApi.mfaStatus
          .mockImplementationOnce(async () => {
            ++epoch;

            if (stage === 'error') {
              throw Error('STALE-STATUS-ERROR');
            }

            return {
              enabled: false,
              recoveryCodesRemaining: 8,
            };
          });
      }

      const view = await mount(SecurityScreen);

      if (stage === 'token') {
        expect(authApi.mfaStatus)
          .not.toHaveBeenCalled();
      }

      expect(view.queryByRole('button', {
        name: 'Enable two-factor authentication',
      })).toBeNull();

      expect(view.queryByText(
        /STALE-STATUS-ERROR/
      )).toBeNull();
    }
  );

  // Device session management.

  test('device session listing requires credentials', async () => {
    context.getToken.mockResolvedValue(null);

    const view = await mount(SessionManager);

    expect(await view.findByText(
      'Sign in again.'
    )).toBeTruthy();

    expect(sessionApi.list).not.toHaveBeenCalled();
  });

  test('session management reports unexpected errors safely', async () => {
    sessionApi.list.mockRejectedValueOnce('unexpected');

    const view = await mount(SessionManager);

    expect(await view.findByText(
      'Unable to manage sessions.'
    )).toBeTruthy();
  });

  test('device refresh ignores an obsolete token', async () => {
    context.getToken.mockImplementationOnce(async () => {
      ++epoch;
      return token;
    });

    await mount(SessionManager);

    expect(sessionApi.list).not.toHaveBeenCalled();
  });

  test('device refresh discards another account session list', async () => {
    sessionApi.list.mockImplementationOnce(async () => {
      ++epoch;

      return {
        sessions: [device('stale-device', 'ios')],
        hasMore: false,
      };
    });

    const view = await mount(SessionManager);

    expect(sessionApi.list).toHaveBeenCalled();

    expect(view.queryByText('iOS device')).toBeNull();
  });

  test('session revocation does not run after credential lookup becomes stale', async () => {
    sessionApi.list.mockResolvedValue({
      sessions: [device('other', 'web')],
      hasMore: false,
    });

    const view = await mount(SessionManager);

    await view.findByText('Web browser');

    await press(view, 'Revoke Web browser session');

    context.getToken.mockImplementationOnce(async () => {
      ++epoch;
      return token;
    });

    await confirmAlert('Revoke');

    expect(sessionApi.revoke).not.toHaveBeenCalled();
  });

  test('late revocation result cannot reload another account sessions', async () => {
    sessionApi.list.mockResolvedValue({
      sessions: [device('other', 'web')],
      hasMore: false,
    });

    const view = await mount(SessionManager);

    await view.findByText('Web browser');

    await press(view, 'Revoke Web browser session');

    sessionApi.revoke.mockImplementationOnce(async () => {
      ++epoch;
      return {};
    });

    await confirmAlert('Revoke');

    expect(sessionApi.revoke)
      .toHaveBeenCalledWith(token, 'other');

    expect(sessionApi.list)
      .toHaveBeenCalledTimes(1);
  });

  test('stale sign-out-all confirmation cannot revoke sessions', async () => {
    const view = await mount(SessionManager);

    await view.findByText('No active sessions found.');

    await press(view, 'Sign out of all devices');

    ++epoch;

    await confirmAlert('Sign out');

    expect(context.signOutAll).not.toHaveBeenCalled();

    expect(router.replace).not.toHaveBeenCalled();
  });

  test('mismatched sign-out-all generation prevents navigation', async () => {
    const view = await mount(SessionManager);

    await view.findByText('No active sessions found.');

    context.signOutAll.mockResolvedValueOnce(epoch + 5);

    await press(view, 'Sign out of all devices');
    await confirmAlert('Sign out');

    expect(context.signOutAll).toHaveBeenCalled();

    expect(router.replace).not.toHaveBeenCalled();
  });

  // Security activity isolation.

  test('security activity handles a non-Error rejection', async () => {
    securityActivityApi.list
      .mockRejectedValueOnce('unexpected');

    const view = await mount(SecurityActivity);

    expect(await view.findByText(
      'Unable to load security activity.'
    )).toBeTruthy();
  });

  test('security activity stops at stale token retrieval', async () => {
    context.getToken.mockImplementationOnce(async () => {
      ++epoch;
      return token;
    });

    await mount(SecurityActivity);

    expect(securityActivityApi.list)
      .not.toHaveBeenCalled();
  });

  test.each(['response', 'error'])(
    'stale security activity %s is not displayed',
    async outcome => {
      securityActivityApi.list
        .mockImplementationOnce(async () => {
          ++epoch;

          if (outcome === 'error') {
            throw Error('STALE-ACTIVITY-ERROR');
          }

          return {
            events: [event('old', 'MFA_ENABLED')],
            hasMore: false,
            nextCursor: null,
          };
        });

      const view = await mount(SecurityActivity);

      expect(view.queryByText(
        'Two-factor authentication enabled'
      )).toBeNull();

      expect(view.queryByText(
        'STALE-ACTIVITY-ERROR'
      )).toBeNull();
    }
  );

  // Account data export and deletion.

  test('account data loading stops when credential lookup becomes stale', async () => {
    context.getToken.mockImplementationOnce(async () => {
      ++epoch;
      return token;
    });

    const view = await mount(AccountDataScreen);

    expect(connectedAccountsApi.list)
      .not.toHaveBeenCalled();

    const exportButton = view.getByRole('button', {
      name: 'Export account data',
    });

    expect(exportButton).toBeDisabled();

    await fireEvent.press(exportButton);

    expect(accountDataApi.exportAccount)
      .not.toHaveBeenCalled();

    expect(saveAccountData)
      .not.toHaveBeenCalled();
  });

  test('late account data capability response cannot unlock another account', async () => {
    connectedAccountsApi.list
      .mockImplementationOnce(async () => {
        ++epoch;

        return {
          hasPassword: true,
          canManageConnections: true,
          canSetPassword: false,
          providers: [],
        };
      });

    const view = await mount(AccountDataScreen);

    expect(accountDataApi.exportAccount)
      .not.toHaveBeenCalled();

    const exportButton = view.getByRole('button', {
      name: 'Export account data',
    });

    expect(exportButton).toBeDisabled();

    await fireEvent.press(exportButton);

    expect(accountDataApi.exportAccount)
      .not.toHaveBeenCalled();

    expect(saveAccountData)
      .not.toHaveBeenCalled();
  });

  test('account export stops after stale token retrieval', async () => {
    const view = await dataScreen();

    await fill(view, 'Current password', 'test-password');

    context.getToken.mockImplementationOnce(async () => {
      ++epoch;
      return token;
    });

    await press(view, 'Verify and export');

    expect(accountDataApi.exportAccount)
      .not.toHaveBeenCalled();

    expect(saveAccountData).not.toHaveBeenCalled();
  });

  test('stale file save result is not reported to a replacement account', async () => {
    saveAccountData.mockImplementationOnce(async () => {
      ++epoch;
      return true;
    });

    const view = await dataScreen();

    await fill(view, 'Current password', 'test-password');

    await press(view, 'Verify and export');

    expect(saveAccountData).toHaveBeenCalled();

    expect(view.queryByText(
      'Account data saved successfully.'
    )).toBeNull();
  });

  test.each([false, true])(
    'obsolete deletion cleanup cannot redirect replacement account, rejection=%s',
    async reject => {
      context.clearLocalSession
        .mockImplementationOnce(async () => {
          await Promise.resolve();
          ++epoch;

          if (reject) {
            throw Error('Obsolete cleanup');
          }
        });

      const view = await dataScreen('delete');

      await fill(view, 'Current password', 'test-password');
      await fill(view, 'Type DELETE to confirm', 'DELETE');
      await press(view, 'Permanently delete account');

      expect(accountDataApi.deleteAccount)
        .toHaveBeenCalled();

      expect(context.clearLocalSession)
        .toHaveBeenCalled();

      expect(router.replace).not.toHaveBeenCalled();

      expect(Alert.alert).not.toHaveBeenCalledWith(
        'Account deleted',
        expect.any(String)
      );
    }
  );
});



// TED_BATCH10_SECURITY

describe('TED Batch10 asynchronous security contracts', () => {

  function pending() {
    let resolve;
    let reject;

    const promise = new Promise((yes, no) => {
      resolve = yes;
      reject = no;
    });

    return { promise, resolve, reject };
  }

  test('pending activity pagination disables duplicate requests', async () => {
    const page = pending();

    securityActivityApi.list
      .mockResolvedValueOnce({
        events: [event('first', 'SESSION_CREATED')],
        hasMore: true,
        nextCursor: 'cursor-1',
      })
      .mockReturnValueOnce(page.promise);

    const view = await mount(SecurityActivity);

    await view.findByText('New session created');

    await press(view, 'Load older activity');

    expect(view.getByRole('button', {
      name: 'Load older activity',
    })).toBeDisabled();

    expect(view.getByRole('button', {
      name: 'Refresh activity',
    })).toBeDisabled();

    await fireEvent.press(
      view.getByRole('button', {
        name: 'Load older activity',
      })
    );

    expect(securityActivityApi.list)
      .toHaveBeenCalledTimes(2);

    await act(async () => {
      page.resolve({
        events: [event('second', 'MFA_ENABLED')],
        hasMore: false,
        nextCursor: null,
      });
    });

    expect(await view.findByText(
      'Two-factor authentication enabled'
    )).toBeTruthy();

    expect(view.queryByRole('button', {
      name: 'Load older activity',
    })).toBeNull();

    expect(view.getByRole('button', {
      name: 'Refresh activity',
    })).toBeEnabled();
  });

  test('device refresh queues exactly one new request after foreground restoration', async () => {
    const old = pending();

    sessionApi.list
      .mockReturnValueOnce(old.promise)
      .mockResolvedValueOnce({
        sessions: [device('current-list', 'web')],
        hasMore: false,
      });

    const view = await mount(SessionManager);

    expect(sessionApi.list)
      .toHaveBeenCalledTimes(1);

    await background('background');
    await background('active');
    await background('active');

    expect(sessionApi.list)
      .toHaveBeenCalledTimes(1);

    await act(async () => {
      old.resolve({
        sessions: [device('obsolete-list', 'ios')],
        hasMore: false,
      });
    });

    expect(await view.findByText(
      'Web browser'
    )).toBeTruthy();

    expect(view.queryByText(
      'iOS device'
    )).toBeNull();

    expect(sessionApi.list)
      .toHaveBeenCalledTimes(2);
  });

  test('device revocation stops when app becomes inactive during token retrieval', async () => {
    sessionApi.list.mockResolvedValue({
      sessions: [device('other', 'web')],
      hasMore: false,
    });

    const view = await mount(SessionManager);

    await view.findByText('Web browser');

    await press(view, 'Revoke Web browser session');

    context.getToken.mockImplementationOnce(async () => {
      AppState.currentState = 'background';
      return token;
    });

    await confirmAlert('Revoke');

    expect(sessionApi.revoke)
      .not.toHaveBeenCalled();

    expect(context.signOutAll)
      .not.toHaveBeenCalled();
  });

  test('device refresh rejection from an unmounted screen is discarded', async () => {
    const response = pending();

    sessionApi.list.mockReturnValueOnce(
      response.promise
    );

    const view = await mount(SessionManager);

    expect(sessionApi.list)
      .toHaveBeenCalledTimes(1);

    await view.unmount();

    await act(async () => {
      response.reject(
        Error('Obsolete device list error')
      );
    });

    expect(sessionApi.list)
      .toHaveBeenCalledTimes(1);

    expect(router.replace)
      .not.toHaveBeenCalled();

    expect(context.signOutAll)
      .not.toHaveBeenCalled();
  });

  test('account data export refuses to save a response while app is backgrounded', async () => {
    const response = pending();

    accountDataApi.exportAccount
      .mockReturnValueOnce(response.promise);

    const view = await dataScreen();

    await fill(
      view, 'Current password', 'test-password'
    );

    await press(view, 'Verify and export');

    expect(accountDataApi.exportAccount)
      .toHaveBeenCalledTimes(1);

    await background('background');

    await act(async () => {
      response.resolve({
        completeness: {
          sessionsTruncated: false,
          eventsTruncated: false,
        },
      });
    });

    expect(saveAccountData)
      .not.toHaveBeenCalled();

    await background('active');

    expect(await view.findByText(
      'Return to the app and verify again to save your data.'
    )).toBeTruthy();
  });

  test('backgrounding during export token retrieval clears credentials and prevents submission', async () => {
    const view = await dataScreen();

    await fill(
      view, 'Current password', 'test-password'
    );

    context.getToken.mockImplementationOnce(async () => {
      AppState.currentState = 'background';

      for (const listener of appListeners) {
        listener('background');
      }

      return token;
    });

    await press(view, 'Verify and export');

    expect(accountDataApi.exportAccount)
      .not.toHaveBeenCalled();

    expect(saveAccountData)
      .not.toHaveBeenCalled();

    await background('active');

    expect(view.getByLabelText(
      'Current password'
    ).props.value).toBe('');
  });

  test('account data export rejection after leaving screen does not save a file', async () => {
    const response = pending();

    accountDataApi.exportAccount
      .mockReturnValueOnce(response.promise);

    const view = await dataScreen();

    await fill(
      view, 'Current password', 'test-password'
    );

    await press(view, 'Verify and export');

    expect(accountDataApi.exportAccount)
      .toHaveBeenCalledTimes(1);

    await view.unmount();

    await act(async () => {
      response.reject(
        Error('Obsolete export error')
      );
    });

    expect(saveAccountData)
      .not.toHaveBeenCalled();

    expect(router.replace)
      .not.toHaveBeenCalled();
  });

  test('confirmed server deletion clears credentials even after leaving the screen', async () => {
    const response = pending();

    accountDataApi.deleteAccount
      .mockReturnValueOnce(response.promise);

    const view = await dataScreen('delete');

    await fill(
      view, 'Current password', 'test-password'
    );

    await fill(
      view, 'Type DELETE to confirm', 'DELETE'
    );

    await press(
      view, 'Permanently delete account'
    );

    expect(accountDataApi.deleteAccount)
      .toHaveBeenCalledTimes(1);

    await view.unmount();

    await act(async () => {
      response.resolve({
        accountDeleted: true,
        avatarCleanupQueued: false,
      });
    });

    expect(context.clearLocalSession)
      .toHaveBeenCalledTimes(1);

    expect(router.replace)
      .toHaveBeenCalledWith('/welcome');
  });

  test('Google account cannot use native export verification on web', async () => {
    Platform.OS = 'web';

    connectedAccountsApi.list.mockResolvedValue({
      hasPassword: false,
      canManageConnections: false,
      canSetPassword: true,
      providers: [{ provider: 'GOOGLE' }],
    });

    const view = await mount(AccountDataScreen);

    const control = view.queryByRole('button', {
      name: 'Export account data',
    });

    if (control) {
      expect(control).toBeDisabled();

      await fireEvent.press(control);
    }

    expect(googleActionApi.exportAccount)
      .not.toHaveBeenCalled();

    expect(accountDataApi.exportAccount)
      .not.toHaveBeenCalled();
  });

  test('MFA setup completion after unmount does not refresh obsolete settings', async () => {
    const response = pending();

    authApi.mfaSetup.mockReturnValueOnce(
      response.promise
    );

    const view = await mount(SecurityScreen);

    await press(
      view, 'Enable two-factor authentication'
    );

    expect(authApi.mfaSetup)
      .toHaveBeenCalledTimes(1);

    const previousStatusCalls =
      authApi.mfaStatus.mock.calls.length;

    await view.unmount();

    await act(async () => {
      response.resolve({
        secret: 'OBSOLETE-SYNTHETIC-SECRET',
        uri: 'otpauth://totp/test?secret=TEST',
      });
    });

    expect(authApi.mfaStatus)
      .toHaveBeenCalledTimes(previousStatusCalls);

    expect(context.replaceSession)
      .not.toHaveBeenCalled();

    expect(authApi.mfaEnable)
      .not.toHaveBeenCalled();
  });

  test('MFA activation does not display recovery codes for mismatched replacement generation', async () => {
    context.replaceSession
      .mockResolvedValueOnce(epoch + 10);

    const view = await mount(SecurityScreen);

    await press(
      view, 'Enable two-factor authentication'
    );

    await fill(
      view, '6-digit authenticator code', '123456'
    );

    await press(view, 'Confirm & enable');

    expect(authApi.mfaEnable)
      .toHaveBeenCalledTimes(1);

    expect(context.replaceSession)
      .toHaveBeenCalledTimes(1);

    expect(view.queryByText(
      'aaaaaaaa-bbbbbbbb'
    )).toBeNull();
  });

  test('MFA disable does not display success for mismatched replacement generation', async () => {
    enabled = true;

    context.replaceSession
      .mockResolvedValueOnce(epoch + 10);

    const view = await mount(SecurityScreen);

    await fill(
      view, 'Authenticator or recovery code', '123456'
    );

    await press(view, 'Disable 2FA');

    await confirmAlert('Disable');

    expect(authApi.mfaDisable)
      .toHaveBeenCalledTimes(1);

    expect(context.replaceSession)
      .toHaveBeenCalledTimes(1);

    expect(Alert.alert)
      .not.toHaveBeenCalledWith(
        'Two-factor authentication disabled',
        expect.any(String)
      );
  });

  test('successful MFA disable while backgrounded suppresses sensitive success alert', async () => {
    enabled = true;

    const response = pending();

    authApi.mfaDisable
      .mockReturnValueOnce(response.promise);

    const view = await mount(SecurityScreen);

    await fill(
      view, 'Authenticator or recovery code', '123456'
    );

    await press(view, 'Disable 2FA');

    await confirmAlert('Disable');

    expect(authApi.mfaDisable)
      .toHaveBeenCalledTimes(1);

    await background('background');

    await act(async () => {
      enabled = false;

      response.resolve(replacement);
    });

    expect(context.replaceSession)
      .toHaveBeenCalledTimes(1);

    expect(Alert.alert)
      .not.toHaveBeenCalledWith(
        'Two-factor authentication disabled',
        expect.any(String)
      );
  });

});



// TED_BATCH11_SECURITY

describe('TED Batch11 stale sensitive actions', () => {

  test('old MFA setup button cannot initialize another session', async () => {
    const view = await mount(SecurityScreen);

    await button(
      view, 'Enable two-factor authentication'
    );

    ++epoch;

    await press(
      view, 'Enable two-factor authentication'
    );

    expect(authApi.mfaSetup)
      .not.toHaveBeenCalled();

    expect(context.replaceSession)
      .not.toHaveBeenCalled();
  });

  test('old MFA enable form cannot activate another account', async () => {
    const view = await mount(SecurityScreen);

    await press(
      view, 'Enable two-factor authentication'
    );

    await fill(
      view, '6-digit authenticator code', '123456'
    );

    ++epoch;

    await press(view, 'Confirm & enable');

    expect(authApi.mfaEnable)
      .not.toHaveBeenCalled();

    expect(context.replaceSession)
      .not.toHaveBeenCalled();
  });

  test('obsolete MFA input cannot update sensitive state', async () => {
    const view = await mount(SecurityScreen);

    await press(
      view, 'Enable two-factor authentication'
    );

    const input = view.getByLabelText(
      '6-digit authenticator code'
    );

    expect(input.props.value).toBe('');

    ++epoch;

    await fireEvent.changeText(
      input, '123456'
    );

    expect(view.queryByDisplayValue('123456'))
      .toBeNull();

    expect(authApi.mfaEnable)
      .not.toHaveBeenCalled();
  });

  test('old sign-out-all button cannot open a destructive confirmation', async () => {
    const view = await mount(SessionManager);

    await view.findByText(
      'No active sessions found.'
    );

    ++epoch;

    await press(view, 'Sign out of all devices');

    expect(Alert.alert).not.toHaveBeenCalled();

    expect(context.signOutAll)
      .not.toHaveBeenCalled();
  });

  test('stale session revocation button cannot open confirmation', async () => {
    sessionApi.list.mockResolvedValue({
      sessions: [device('other', 'web')],
      hasMore: false,
    });

    const view = await mount(SessionManager);

    await view.findByText('Web browser');

    ++epoch;

    await press(
      view, 'Revoke Web browser session'
    );

    expect(Alert.alert).not.toHaveBeenCalled();

    expect(sessionApi.revoke)
      .not.toHaveBeenCalled();
  });

  test('late account capability failure is discarded', async () => {
    connectedAccountsApi.list
      .mockImplementationOnce(async () => {
        ++epoch;

        throw Error('OBSOLETE-CAPABILITY-ERROR');
      });

    const view = await mount(AccountDataScreen);

    expect(view.queryByText(
      /OBSOLETE-CAPABILITY-ERROR/
    )).toBeNull();

    expect(view.getByRole('button', {
      name: 'Export account data',
    })).toBeDisabled();

    expect(accountDataApi.exportAccount)
      .not.toHaveBeenCalled();
  });

  test('old export action cannot open a new sensitive form', async () => {
    const view = await mount(AccountDataScreen);

    await waitFor(() => {
      expect(view.getByRole('button', {
        name: 'Export account data',
      })).toBeEnabled();
    });

    ++epoch;

    await press(view, 'Export account data');

    expect(view.queryByLabelText(
      'Current password'
    )).toBeNull();

    expect(accountDataApi.exportAccount)
      .not.toHaveBeenCalled();
  });

  test('stale export submission cannot retrieve account data', async () => {
    const view = await dataScreen();

    await fill(
      view, 'Current password', 'test-password'
    );

    ++epoch;

    await press(view, 'Verify and export');

    expect(accountDataApi.exportAccount)
      .not.toHaveBeenCalled();

    expect(saveAccountData)
      .not.toHaveBeenCalled();
  });

  test('stale password account lookup error cannot unlock the form', async () => {
    connectedAccountsApi.list
      .mockImplementationOnce(async () => {
        ++epoch;

        throw Error('OBSOLETE-PASSWORD-GATE');
      });

    const view = await mount(ChangePasswordScreen);

    expect(view.queryByLabelText(
      'Current password'
    )).toBeNull();

    expect(view.queryByText(
      /OBSOLETE-PASSWORD-GATE/
    )).toBeNull();

    expect(authApi.changePassword)
      .not.toHaveBeenCalled();
  });

  test('old password update form cannot submit after generation changes', async () => {
    const view = await passwordScreen();

    await fillPasswords(view);

    ++epoch;

    await press(view, 'Update Password');

    expect(authApi.changePassword)
      .not.toHaveBeenCalled();

    expect(context.clearLocalSession)
      .not.toHaveBeenCalled();
  });

  test('password MFA token lookup ignores an obsolete generation', async () => {
    context.getToken
      .mockResolvedValueOnce(token)
      .mockImplementationOnce(async () => {
        ++epoch;
        return token;
      });

    const view = await mount(ChangePasswordScreen);

    expect(authApi.mfaStatus)
      .not.toHaveBeenCalled();

    expect(view.getByRole('button', {
      name: 'Update Password',
    })).toBeDisabled();

    expect(authApi.changePassword)
      .not.toHaveBeenCalled();
  });

  test('old security activity refresh cannot retrieve replacement session events', async () => {
    const view = await mount(SecurityActivity);

    await view.findByText(
      'No recent security activity.'
    );

    const count =
      securityActivityApi.list.mock.calls.length;

    ++epoch;

    await press(view, 'Refresh activity');

    expect(securityActivityApi.list)
      .toHaveBeenCalledTimes(count);
  });

});


// TED_BATCH13_SECURITY

describe('TED Batch13 security state contracts', () => {

  const capture = require('./helpers/capture-pressable.cjs');

  test('obsolete sensitive-state update preserves the current owner', () => {

    const { mergeSensitiveState } = require(
      '../src/features/profile/screens/SecurityScreen'
    );

    const current = {
      owner: 'replacement',
      epoch: 2,
      setup: null,
      recoveryCodes: [],
      recoveryTotp: '',
      code: '',
    };

    expect(mergeSensitiveState(
      current,
      'obsolete',
      1,
      2,
      { code: '123456' }
    )).toBe(current);

    expect(mergeSensitiveState(
      current,
      'replacement',
      2,
      2,
      { code: '123456' }
    )).toEqual({
      ...current,
      code: '123456',
    });

    expect(mergeSensitiveState(
      null,
      'replacement',
      2,
      2,
      { code: '123456' }
    )).toEqual({
      ...current,
      code: '123456',
    });
  });

  test('background event without sensitive state leaves no sensitive data', async () => {

    const view = await mount(SecurityScreen);

    await button(view, 'Enable two-factor authentication');

    await background('background');

    expect(view.queryByText(
      'SYNTHETIC-TEST-SECRET'
    )).toBeNull();

    await background('active');

    expect(await button(
      view,
      'Enable two-factor authentication'
    )).toBeEnabled();

    expect(authApi.mfaSetup).not.toHaveBeenCalled();
  });

  test('old MFA setup callback cannot overwrite an existing challenge', async () => {

    const controls = capture();

    const view = await mount(SecurityScreen);

    await button(view, 'Enable two-factor authentication');

    const old = controls.get(
      'Enable two-factor authentication'
    ).onPress;

    await press(view, 'Enable two-factor authentication');

    await view.findByText('SYNTHETIC-TEST-SECRET');

    await act(async () => { old(); });

    expect(authApi.mfaSetup).toHaveBeenCalledTimes(1);
  });

  test('old setup callback refuses an account that now has MFA enabled', async () => {

    const controls = capture();

    const view = await mount(SecurityScreen);

    await button(view, 'Enable two-factor authentication');

    const old = controls.get(
      'Enable two-factor authentication'
    ).onPress;

    enabled = true;

    await background('background');
    await background('active');

    await button(view, 'Disable 2FA');

    await act(async () => { old(); });

    expect(authApi.mfaSetup).not.toHaveBeenCalled();
  });

  test('cancelled setup rejects delayed MFA activation', async () => {

    const controls = capture();

    const view = await mount(SecurityScreen);

    await press(view, 'Enable two-factor authentication');

    await fill(
      view,
      '6-digit authenticator code',
      '123456'
    );

    const old = controls.get('Confirm & enable').onPress;

    await press(view, 'Cancel setup');

    await act(async () => { old(); });

    expect(authApi.mfaEnable).not.toHaveBeenCalled();

    expect(context.replaceSession).not.toHaveBeenCalled();
  });

  test('old activation event refuses a changed MFA status', async () => {

    const controls = capture();

    const view = await mount(SecurityScreen);

    await press(view, 'Enable two-factor authentication');

    await fill(
      view,
      '6-digit authenticator code',
      '123456'
    );

    const old = controls.get('Confirm & enable').onPress;

    enabled = true;

    await background('background');
    await background('active');

    await button(view, 'Disable 2FA');

    await act(async () => { old(); });

    expect(authApi.mfaEnable).not.toHaveBeenCalled();
  });

  test('invalid recovery-code rotation callback cannot reach the API', async () => {

    enabled = true;

    const controls = capture();

    const view = await mount(SecurityScreen);

    expect(await button(
      view,
      'Generate new recovery codes'
    )).toBeDisabled();

    await act(async () => {
      controls.get('Generate new recovery codes').onPress();
    });

    await confirmAlert('Replace codes');

    expect(await view.findByText(
      'Enter the current 6-digit code.'
    )).toBeTruthy();

    expect(authApi.mfaRegenerateRecoveryCodes)
      .not.toHaveBeenCalled();
  });

  test('old rotation confirmation cannot replace newly generated codes', async () => {

    enabled = true;

    const view = await mount(SecurityScreen);

    await fill(
      view,
      'Authenticator code for new recovery codes',
      '123456'
    );

    await press(view, 'Generate new recovery codes');

    const old = Alert.alert.mock.calls.at(-1)[2]
      .find(item => item.text === 'Replace codes')
      .onPress;

    await confirmAlert('Replace codes');

    await view.findByText('cccccccc-dddddddd');

    await act(async () => { old(); });

    expect(authApi.mfaRegenerateRecoveryCodes)
      .toHaveBeenCalledTimes(1);
  });

  test('old disable confirmation cannot execute while recovery codes are displayed', async () => {

    enabled = true;

    const view = await mount(SecurityScreen);

    await fill(
      view,
      'Authenticator or recovery code',
      '123456'
    );

    await press(view, 'Disable 2FA');

    const old = Alert.alert.mock.calls.at(-1)[2]
      .find(item => item.text === 'Disable')
      .onPress;

    await fill(
      view,
      'Authenticator code for new recovery codes',
      '123456'
    );

    await press(view, 'Generate new recovery codes');

    await confirmAlert('Replace codes');

    await view.findByText('cccccccc-dddddddd');

    await act(async () => { old(); });

    expect(authApi.mfaDisable).not.toHaveBeenCalled();
  });

  test('old recovery confirmation rejects an account with MFA disabled', async () => {

    enabled = true;

    const view = await mount(SecurityScreen);

    await fill(
      view,
      'Authenticator code for new recovery codes',
      '123456'
    );

    await press(view, 'Generate new recovery codes');

    const old = Alert.alert.mock.calls.at(-1)[2]
      .find(item => item.text === 'Replace codes')
      .onPress;

    enabled = false;

    await background('background');
    await background('active');

    await button(view, 'Enable two-factor authentication');

    await act(async () => { old(); });

    expect(authApi.mfaRegenerateRecoveryCodes)
      .not.toHaveBeenCalled();
  });

  test('old disable confirmation rejects an account without MFA', async () => {

    enabled = true;

    const view = await mount(SecurityScreen);

    await fill(
      view,
      'Authenticator or recovery code',
      '123456'
    );

    await press(view, 'Disable 2FA');

    const old = Alert.alert.mock.calls.at(-1)[2]
      .find(item => item.text === 'Disable')
      .onPress;

    enabled = false;

    await background('background');
    await background('active');

    await button(view, 'Enable two-factor authentication');

    await act(async () => { old(); });

    expect(authApi.mfaDisable).not.toHaveBeenCalled();
  });

  test.each(['enable', 'disable'])(
    'successful MFA %s preserves session consistency after unmount',
    async operation => {

      enabled = operation === 'disable';

      let finish;

      const api = operation === 'enable'
        ? authApi.mfaEnable
        : authApi.mfaDisable;

      api.mockImplementationOnce(
        () => new Promise(resolve => { finish = resolve; })
      );

      const view = await mount(SecurityScreen);

      if (operation === 'enable') {

        await press(view, 'Enable two-factor authentication');

        await fill(
          view,
          '6-digit authenticator code',
          '123456'
        );

        await press(view, 'Confirm & enable');

      } else {

        await fill(
          view,
          'Authenticator or recovery code',
          '123456'
        );

        await press(view, 'Disable 2FA');

        await confirmAlert('Disable');
      }

      expect(api).toHaveBeenCalledTimes(1);

      await view.unmount();

      await act(async () => {
        finish({
          ...replacement,
          recoveryCodes: ['synthetic-recovery-code']
        });
      });

      expect(context.replaceSession)
        .toHaveBeenCalledTimes(1);
    }
  );

  test('password update callback cannot bypass an unavailable MFA status', async () => {

    const controls = capture();

    authApi.mfaStatus.mockRejectedValueOnce(
      Error('Synthetic security outage')
    );

    const view = await mount(ChangePasswordScreen);

    await view.findByText(
      'Security status unavailable. Tap to retry.'
    );

    expect(await button(
      view,
      'Update Password'
    )).toBeDisabled();

    await act(async () => {
      controls.get('Update Password').onPress();
    });

    expect(await view.findByText(
      'Verify your security settings first.'
    )).toBeTruthy();

    expect(authApi.changePassword).not.toHaveBeenCalled();
  });

  test('successful password update clears credentials after screen unmount', async () => {

    let finish;

    authApi.changePassword.mockImplementationOnce(
      () => new Promise(resolve => { finish = resolve; })
    );

    const view = await passwordScreen();

    await fillPasswords(view);

    await press(view, 'Update Password');

    expect(authApi.changePassword).toHaveBeenCalledTimes(1);

    await view.unmount();

    await act(async () => { finish({}); });

    expect(context.clearLocalSession)
      .toHaveBeenCalledTimes(1);
  });

  test('unsupported export rejects a queued button callback', async () => {

    const controls = capture();

    Platform.OS = 'ios';

    const view = await mount(AccountDataScreen);

    const control = await button(
      view,
      'Export currently available on Android'
    );

    expect(control).toBeDisabled();

    await waitFor(() => {
      expect(view.getByRole('button', {
        name: 'Delete account'
      })).toBeEnabled();
    });

    await act(async () => {
      controls.get(
        'Export currently available on Android'
      ).onPress();
    });

    expect(view.queryByLabelText(
      'Current password'
    )).toBeNull();

    expect(accountDataApi.exportAccount)
      .not.toHaveBeenCalled();
  });

  test('non-patient account rejects a queued deletion event', async () => {

    const controls = capture();

    context.user = {
      ...user,
      role: 'ADMIN',
    };

    const view = await mount(AccountDataScreen);

    await waitFor(() => {
      expect(view.getByRole('button', {
        name: 'Export account data'
      })).toBeEnabled();
    });

    await act(async () => {
      controls.get('Delete account').onPress();
    });

    expect(view.queryByLabelText(
      'Type DELETE to confirm'
    )).toBeNull();

    expect(accountDataApi.deleteAccount)
      .not.toHaveBeenCalled();
  });

  test('unmounted device confirmation cannot revoke sessions', async () => {

    sessionApi.list.mockResolvedValue({
      sessions: [device('other', 'web')],
      hasMore: false,
    });

    const view = await mount(SessionManager);

    await view.findByText('Web browser');

    await press(view, 'Revoke Web browser session');

    const old = Alert.alert.mock.calls.at(-1)[2]
      .find(item => item.text === 'Revoke')
      .onPress;

    await view.unmount();

    await act(async () => { old(); });

    expect(sessionApi.revoke).not.toHaveBeenCalled();
  });

  test('pending device revocation rejects duplicate confirmation', async () => {

    let finish;

    sessionApi.list.mockResolvedValue({
      sessions: [device('other', 'web')],
      hasMore: false,
    });

    sessionApi.revoke.mockImplementationOnce(
      () => new Promise(resolve => { finish = resolve; })
    );

    const view = await mount(SessionManager);

    await view.findByText('Web browser');

    await press(view, 'Revoke Web browser session');

    const old = Alert.alert.mock.calls.at(-1)[2]
      .find(item => item.text === 'Revoke')
      .onPress;

    await act(async () => {
      old();
      old();
    });

    expect(sessionApi.revoke).toHaveBeenCalledTimes(1);

    await act(async () => { finish({}); });
  });

  test('background device confirmation is rejected at execution', async () => {

    sessionApi.list.mockResolvedValue({
      sessions: [device('other', 'web')],
      hasMore: false,
    });

    const view = await mount(SessionManager);

    await view.findByText('Web browser');

    await press(view, 'Revoke Web browser session');

    await background('background');

    await confirmAlert('Revoke');

    expect(sessionApi.revoke).not.toHaveBeenCalled();
  });

  test('foreground restoration invalidates the previous confirmation revision', async () => {

    sessionApi.list.mockResolvedValue({
      sessions: [device('other', 'web')],
      hasMore: false,
    });

    const view = await mount(SessionManager);

    await view.findByText('Web browser');

    await press(view, 'Revoke Web browser session');

    const old = Alert.alert.mock.calls.at(-1)[2]
      .find(item => item.text === 'Revoke')
      .onPress;

    await background('background');
    await background('active');

    await waitFor(() => {
      expect(view.getByRole('button', {
        name: 'Revoke Web browser session'
      })).toBeEnabled();
    });

    await act(async () => { old(); });

    expect(sessionApi.revoke).not.toHaveBeenCalled();
  });
});

test('account deletion reports unsuccessful local assessment cleanup', async () => {
  accountDataApi.deleteAccount.mockResolvedValue({accountDeleted:true,avatarCleanupQueued:false});
  const storage=require('../src/features/track/resultstorage').ResultStorage;
  storage.clearAll.mockRejectedValueOnce(new Error('local storage unavailable'));
  const view=await dataScreen('delete');
  await fill(view,'Current password','test-password');
  await fill(view,'Type DELETE to confirm','DELETE');
  await press(view,'Permanently delete account');
  await waitFor(()=>expect(Alert.alert).toHaveBeenCalledWith('Account deleted','Your account was deleted. Local assessment cleanup could not be confirmed.'));
  expect(storage.clearAll).toHaveBeenCalledWith(user.id);
  expect(context.clearLocalSession).toHaveBeenCalledTimes(1);
  expect(router.replace).toHaveBeenCalledWith('/welcome');
});

// MY_HEALTH_ROUND2_ACCOUNT
test.each([false,true])('account deletion accurately reports protected health erase failure; credential cleanup fails=%s',async credentialFailure=>{
  const {deviceHealth}=require('../src/features/health/storage/deviceHealth');
  deviceHealth.erase.mockRejectedValueOnce(Error('synthetic erase failure'));
  accountDataApi.deleteAccount.mockResolvedValue({accountDeleted:true,avatarCleanupQueued:false});
  if(credentialFailure)context.clearLocalSession.mockRejectedValueOnce(Error('synthetic credentials failure'));
  const view=await dataScreen('delete');
  await fill(view,'Current password','test-password');
  await fill(view,'Type DELETE to confirm','DELETE');
  await press(view,'Permanently delete account');
  const prefix=credentialFailure?'The server account was deleted, but local credential cleanup could not be confirmed.':'Your account was deleted.';
  await waitFor(()=>expect(Alert.alert).toHaveBeenCalledWith('Account deleted',prefix+' Local My Health cleanup could not be confirmed.'));
  expect(deviceHealth.erase).toHaveBeenCalledWith(user.id);
  if(credentialFailure)expect(router.replace).not.toHaveBeenCalled();
  else expect(router.replace).toHaveBeenCalledWith('/welcome');
});

// Integration-specific contract: neither local erase failure masks the other.
test('confirmed account deletion reports both local failures even if credential cleanup also fails', async () => {
  const {deviceHealth}=require('../src/features/health/storage/deviceHealth');
  const {ResultStorage}=require('../src/features/track/resultstorage');
  deviceHealth.erase.mockRejectedValueOnce(Error('synthetic health erase failure'));
  ResultStorage.clearAll.mockRejectedValueOnce(Error('synthetic track erase failure'));
  accountDataApi.deleteAccount.mockResolvedValue({accountDeleted:true,avatarCleanupQueued:false});
  context.clearLocalSession.mockRejectedValueOnce(Error('synthetic credential cleanup failure'));
  const view=await dataScreen('delete');
  await fill(view,'Current password','test-password');
  await fill(view,'Type DELETE to confirm','DELETE');
  await press(view,'Permanently delete account');
  await waitFor(()=>expect(Alert.alert).toHaveBeenCalledWith('Account deleted','The server account was deleted, but local credential cleanup could not be confirmed. Local My Health cleanup could not be confirmed. Local assessment cleanup could not be confirmed.'));
  expect(deviceHealth.erase).toHaveBeenCalledWith(user.id);
  expect(ResultStorage.clearAll).toHaveBeenCalledWith(user.id);
  expect(router.replace).not.toHaveBeenCalled();
});
