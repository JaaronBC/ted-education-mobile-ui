/* global jest, test, expect, beforeEach, afterEach */

// ==================================================
// MOCK EXTERNAL DEPENDENCIES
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

jest.mock('../src/services/sessionTokens', () => ({
  sessionGeneration: jest.fn(),
}));

jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
  useFocusEffect: jest.fn(),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.fn(),
}));

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(),
    signOut: jest.fn(),
    signIn: jest.fn(),
  },

  isSuccessResponse: response =>
    response?.type === 'success',

  isErrorWithCode: error =>
    Boolean(error && typeof error.code === 'string'),

  statusCodes: {
    SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
  },
}));

jest.mock('../src/services/authApi', () => ({
  authApi: {
    mfaStatus: jest.fn(),
    register: jest.fn(),
    requestEmailVerification: jest.fn(),
  },
}));

jest.mock('../src/features/profile/api/googleActionApi', () => ({
  googleActionApi: {
    request: jest.fn(),
    setPassword: jest.fn(),
  },
}));

jest.mock('../src/features/profile/api/connectedAccountsApi', () => ({
  connectedAccountsApi: {
    list: jest.fn(),
    linkGoogle: jest.fn(),
    unlinkGoogle: jest.fn(),
  },
}));

jest.mock('../src/features/profile/api/emailChangeApi', () => ({
  emailChangeApi: {
    request: jest.fn(),
    confirm: jest.fn(),
  },
}));

// ==================================================
// IMPORT REAL APPLICATION MODULES
// ==================================================

const React = require('react');

const {
  View,
  Platform,
  AppState,
  Alert,
} = require('react-native');

const {
  render,
  renderHook,
  fireEvent,
  waitFor,
  act,
} = require('@testing-library/react-native');

const {
  SafeAreaView,
} = require('react-native-safe-area-context');

const {
  GoogleSignin,
} = require('@react-native-google-signin/google-signin');

const {
  useRouter,
  useFocusEffect,
} = require('expo-router');

const {
  useSession,
} = require('../src/contexts/SessionContext');

const {
  sessionGeneration,
} = require('../src/services/sessionTokens');

const {
  authApi,
} = require('../src/services/authApi');

const {
  ApiError,
} = require('../src/services/apiClient');

const {
  googleActionApi,
} = require('../src/features/profile/api/googleActionApi');

const {
  connectedAccountsApi,
} = require('../src/features/profile/api/connectedAccountsApi');

const {
  emailChangeApi,
} = require('../src/features/profile/api/emailChangeApi');

const {
  useGoogleActionChallenge,
} = require('../src/features/profile/hooks/useGoogleActionChallenge');

const GoogleActionVerification = require(
  '../src/features/profile/components/GoogleActionVerification'
).default;

const ConnectedAccounts = require(
  '../src/features/profile/components/ConnectedAccounts'
).default;

const EmailChange = require(
  '../src/features/profile/components/EmailChange'
).default;

const SocialLoginButtons = require(
  '../src/features/auth/components/SocialLoginButtons'
).default;

const RegisterScreen = require(
  '../src/app/(auth)/register'
).default;

// ==================================================
// TEST FIXTURES
// ==================================================

const token = 'synthetic-access-token';

const googleToken = 'synthetic-google-id-token';

const user = {
  id: 'synthetic-account',
  email: 'old@example.invalid',
  role: 'PATIENT',
};

const originalPlatform = Platform.OS;
const originalAppState = AppState.currentState;

let context;
let epoch;
let router;
let listeners;

function challenge(overrides = {}) {
  return {
    requestId: 'synthetic-request-id',
    expiresAt: new Date(
      Date.now() + 300000
    ).toISOString(),
    ...overrides,
  };
}

function accounts(overrides = {}) {
  return {
    hasPassword: true,
    canManageConnections: true,
    canSetPassword: false,
    providers: [],
    ...overrides,
  };
}

function googleSuccess(idToken = googleToken) {
  return {
    type: 'success',
    data: { idToken },
  };
}

function deferred() {
  let resolve;
  let reject;

  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });

  return { promise, resolve, reject };
}

beforeEach(() => {
  for (const dependency of [
    GoogleSignin,
    authApi,
    googleActionApi,
    connectedAccountsApi,
    emailChangeApi,
  ]) {
    for (const fn of Object.values(dependency)) {
      if (jest.isMockFunction(fn)) fn.mockReset();
    }
  }

  epoch = 1;
  listeners = new Set();

  Platform.OS = 'android';
  AppState.currentState = 'active';

  jest.spyOn(AppState, 'addEventListener')
    .mockImplementation((_event, callback) => {
      listeners.add(callback);

      return {
        remove: () => listeners.delete(callback),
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

  SafeAreaView.mockImplementation(
    ({ children, edges, ...props }) =>
      React.createElement(View, props, children)
  );

  context = {
    user,
    loading: false,

    getToken: jest.fn().mockResolvedValue(token),

    loginWithGoogleToken: jest.fn()
      .mockResolvedValue('authenticated'),

    clearLocalSession: jest.fn(async () => {
      ++epoch;
    }),
  };

  useSession.mockReturnValue(context);

  sessionGeneration.mockImplementation(() => epoch);

  GoogleSignin.hasPlayServices.mockResolvedValue(true);
  GoogleSignin.signOut.mockResolvedValue(undefined);
  GoogleSignin.signIn.mockResolvedValue(googleSuccess());

  authApi.mfaStatus.mockResolvedValue({
    enabled: false,
    recoveryCodesRemaining: 8,
  });

  authApi.register.mockResolvedValue({});
  authApi.requestEmailVerification.mockResolvedValue({});

  googleActionApi.request.mockImplementation(
    async () => challenge()
  );

  googleActionApi.setPassword.mockResolvedValue({});

  connectedAccountsApi.list.mockResolvedValue(accounts());
  connectedAccountsApi.linkGoogle.mockResolvedValue({});
  connectedAccountsApi.unlinkGoogle.mockResolvedValue({});

  emailChangeApi.request.mockResolvedValue({
    requestId: 'email-change-request',
  });

  emailChangeApi.confirm.mockResolvedValue({});
});

afterEach(() => {
  Platform.OS = originalPlatform;
  AppState.currentState = originalAppState;

  jest.restoreAllMocks();
  jest.useRealTimers();
});

async function mount(Component, props = {}) {
  return await render(
    React.createElement(Component, props)
  );
}

async function press(view, name, role = 'button') {
  const control = await view.findByRole(role, { name });

  await fireEvent.press(control);
}

async function fill(view, label, value) {
  const field = await view.findByLabelText(label);

  await fireEvent.changeText(field, value);
}

async function invoke(fn) {
  let result;

  await act(async () => {
    result = await fn();
  });

  return result;
}

async function changeAppState(state) {
  await act(async () => {
    AppState.currentState = state;

    for (const listener of listeners) {
      listener(state);
    }
  });
}

async function hook(action = 'SET_PASSWORD') {
  return await renderHook(
    props => useGoogleActionChallenge(
      props.action,
      props.epoch
    ),
    {
      initialProps: { action, epoch },
    }
  );
}

async function request(h) {
  await invoke(() => h.result.current.requestCode());
}

async function enterEmailCode(h, code = '12345678') {
  await invoke(() => h.result.current.setEmailCode(code));
}

async function startPending(fn) {
  let operation;

  await act(async () => {
    operation = fn();
  });

  return { operation };
}

// ==================================================
// 1. GOOGLE ACTION CHALLENGE HOOK
// ==================================================

test('Google verification initially requires a challenge', async () => {
  const h = await hook();

  expect(h.result.current).toMatchObject({
    challenge: null,
    emailCode: '',
    ready: false,
    busy: false,
    foreground: true,
    remainingSeconds: 0,
    resendSeconds: 0,
  });

  expect(() => h.result.current.getProof())
    .toThrow('Request a new verification code.');
});

test.each([
  'SET_PASSWORD',
  'EXPORT_DATA',
  'DELETE_ACCOUNT',
])('Google challenge is scoped to %s', async action => {
  const h = await hook(action);

  await request(h);

  expect(GoogleSignin.hasPlayServices)
    .toHaveBeenCalledWith({
      showPlayServicesUpdateDialog: true,
    });

  expect(GoogleSignin.signOut)
    .toHaveBeenCalledTimes(1);

  expect(GoogleSignin.signIn)
    .toHaveBeenCalledTimes(1);

  expect(googleActionApi.request)
    .toHaveBeenCalledWith(token, action, googleToken);

  expect(h.result.current.challenge)
    .toMatchObject({
      requestId: 'synthetic-request-id',
      action,
      epoch: 1,
    });

  expect(h.result.current.remainingSeconds)
    .toBeGreaterThan(0);

  expect(h.result.current.resendSeconds)
    .toBeGreaterThan(0);

  expect(h.result.current.ready).toBe(false);
});

test('iOS verification skips Android Play Services', async () => {
  Platform.OS = 'ios';

  const h = await hook();

  await request(h);

  expect(GoogleSignin.hasPlayServices)
    .not.toHaveBeenCalled();

  expect(googleActionApi.request)
    .toHaveBeenCalledTimes(1);
});

test('web cannot initiate native Google verification', async () => {
  Platform.OS = 'web';

  const h = await hook();

  await request(h);

  expect(h.result.current.error)
    .toBe('Google verification requires the mobile app.');

  expect(GoogleSignin.signIn).not.toHaveBeenCalled();
});

test('no selected sensitive action prevents verification', async () => {
  const h = await hook(null);

  await request(h);

  expect(GoogleSignin.signIn).not.toHaveBeenCalled();
  expect(googleActionApi.request).not.toHaveBeenCalled();
});

test('Google verification cannot begin in the background', async () => {
  AppState.currentState = 'background';

  const h = await hook();

  expect(h.result.current.foreground).toBe(false);

  await request(h);

  expect(GoogleSignin.signIn).not.toHaveBeenCalled();
});

test('Google account selection can be cancelled safely', async () => {
  GoogleSignin.signIn.mockResolvedValue({
    type: 'cancelled',
  });

  const h = await hook();

  await request(h);

  expect(h.result.current.challenge).toBeNull();
  expect(h.result.current.busy).toBe(false);
  expect(h.result.current.error).toBe('');

  expect(googleActionApi.request).not.toHaveBeenCalled();
});

test('missing Google ID token fails verification', async () => {
  GoogleSignin.signIn.mockResolvedValue(
    googleSuccess(null)
  );

  const h = await hook();

  await request(h);

  expect(h.result.current.error)
    .toBe('Google did not return an ID token.');

  expect(googleActionApi.request).not.toHaveBeenCalled();
});

test('missing TED session prevents verification request', async () => {
  context.getToken.mockResolvedValue(null);

  const h = await hook();

  await request(h);

  expect(h.result.current.error).toBe('Sign in again.');

  expect(googleActionApi.request).not.toHaveBeenCalled();
});

test.each([
  [{ requestId: null }],
  [{ requestId: '' }],
  [{ requestId: 123 }],
  [{ expiresAt: 'invalid-date' }],
  [{ expiresAt: '2000-01-01T00:00:00Z' }],
])('invalid challenge response is rejected: %j',
  async overrides => {
    googleActionApi.request.mockResolvedValue(
      challenge(overrides)
    );

    const h = await hook();

    await request(h);

    expect(h.result.current.challenge).toBeNull();

    expect(h.result.current.error)
      .toBe('Verification request is invalid or expired.');

    expect(h.result.current.ready).toBe(false);
  }
);

test.each([
  [Error('Google service unavailable'), 'Google service unavailable'],
  ['unknown error', 'Unable to request verification.'],
])('verification request failure is visible and unlocks the form',
  async (failure, message) => {
    GoogleSignin.signIn.mockRejectedValueOnce(failure);

    const h = await hook();

    await request(h);

    expect(h.result.current.error).toBe(message);
    expect(h.result.current.busy).toBe(false);

    await request(h);

    expect(h.result.current.challenge).not.toBeNull();
    expect(h.result.current.error).toBe('');
  }
);

test('email verification code strips non-digits and caps length',
  async () => {
    const h = await hook();

    await request(h);

    await enterEmailCode(h, 'ab12-34 567890');

    expect(h.result.current.emailCode).toBe('12345678');
    expect(h.result.current.ready).toBe(true);

    expect(h.result.current.getProof()).toEqual({
      requestId: 'synthetic-request-id',
      emailCode: '12345678',
    });
  }
);

test('email verification requires all eight digits', async () => {
  const h = await hook();

  await request(h);
  await enterEmailCode(h, '1234567');

  expect(h.result.current.ready).toBe(false);

  expect(() => h.result.current.getProof())
    .toThrow('Enter the 8-digit email verification code.');
});

test('proof includes a valid trimmed MFA code', async () => {
  const h = await hook();

  await request(h);
  await enterEmailCode(h);

  expect(h.result.current.getProof(' 123456 '))
    .toEqual({
      requestId: 'synthetic-request-id',
      emailCode: '12345678',
      mfaCode: '123456',
    });
});

test('proof rejects malformed MFA codes', async () => {
  const h = await hook();

  await request(h);
  await enterEmailCode(h);

  expect(() => h.result.current.getProof('123'))
    .toThrow('Enter a valid authenticator code.');
});

test('clearCode removes sensitive email verification input',
  async () => {
    const h = await hook();

    await request(h);
    await enterEmailCode(h);

    await invoke(() => h.result.current.clearCode());

    expect(h.result.current.emailCode).toBe('');
    expect(h.result.current.ready).toBe(false);
    expect(h.result.current.challenge).not.toBeNull();
  }
);

test('reset invalidates the entire verification challenge',
  async () => {
    const h = await hook();

    await request(h);
    await enterEmailCode(h);

    await invoke(() => h.result.current.reset());

    expect(h.result.current.challenge).toBeNull();
    expect(h.result.current.emailCode).toBe('');
    expect(h.result.current.ready).toBe(false);

    expect(() => h.result.current.getProof())
      .toThrow('Request a new verification code.');
  }
);

test('resend cooldown prevents duplicate Google verification requests',
  async () => {
    const h = await hook();

    await request(h);
    await request(h);

    expect(googleActionApi.request)
      .toHaveBeenCalledTimes(1);

    expect(GoogleSignin.signIn)
      .toHaveBeenCalledTimes(1);
  }
);

test('resend cooldown expires after sixty seconds', async () => {
  jest.useFakeTimers();

  const h = await hook();

  await request(h);

  expect(h.result.current.resendSeconds).toBe(60);

  await act(async () => {
    await jest.advanceTimersByTimeAsync(60000);
  });

  expect(h.result.current.resendSeconds).toBe(0);

  await request(h);

  expect(googleActionApi.request)
    .toHaveBeenCalledTimes(2);
});

test('expired verification challenge cannot produce proof',
  async () => {
    jest.useFakeTimers();

    googleActionApi.request.mockImplementation(
      async () => challenge({
        expiresAt: new Date(
          Date.now() + 2000
        ).toISOString(),
      })
    );

    const h = await hook();

    await request(h);
    await enterEmailCode(h);

    expect(h.result.current.ready).toBe(true);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(3000);
    });

    expect(h.result.current.remainingSeconds).toBe(0);
    expect(h.result.current.ready).toBe(false);

    expect(() => h.result.current.getProof())
      .toThrow('Request a new verification code.');
  }
);

test('backgrounding clears the verification code',
  async () => {
    const h = await hook();

    await request(h);
    await enterEmailCode(h);

    await changeAppState('background');

    expect(h.result.current.foreground).toBe(false);
    expect(h.result.current.emailCode).toBe('');
    expect(h.result.current.ready).toBe(false);

    await enterEmailCode(h, '87654321');

    expect(h.result.current.emailCode).toBe('');

    expect(() => h.result.current.getProof())
      .toThrow('Request a new verification code.');

    await changeAppState('active');

    expect(h.result.current.foreground).toBe(true);

    await enterEmailCode(h, '87654321');

    expect(h.result.current.ready).toBe(true);
  }
);

test('changing sensitive action invalidates the old challenge',
  async () => {
    const h = await hook('EXPORT_DATA');

    await request(h);
    await enterEmailCode(h);

    await h.rerender({
      action: 'DELETE_ACCOUNT',
      epoch: 1,
    });

    expect(h.result.current.challenge).toBeNull();
    expect(h.result.current.ready).toBe(false);

    expect(() => h.result.current.getProof())
      .toThrow('Request a new verification code.');

    await request(h);

    expect(googleActionApi.request)
      .toHaveBeenLastCalledWith(
        token, 'DELETE_ACCOUNT', googleToken
      );
  }
);

test('a challenge cannot be reused after account session replacement',
  async () => {
    const h = await hook();

    await request(h);
    await enterEmailCode(h);

    ++epoch;

    expect(() => h.result.current.getProof())
      .toThrow('Request a new verification code.');

    await h.rerender({
      action: 'SET_PASSWORD',
      epoch,
    });

    expect(h.result.current.challenge).toBeNull();
    expect(h.result.current.ready).toBe(false);
  }
);

test('late Google response is ignored after verification reset',
  async () => {
    const pending = deferred();

    GoogleSignin.signIn.mockReturnValue(
      pending.promise
    );

    const h = await hook();

    const { operation } = await startPending(
      () => h.result.current.requestCode()
    );

    expect(h.result.current.busy).toBe(true);

    await invoke(() => h.result.current.reset());

    await act(async () => {
      pending.resolve(googleSuccess());
      await operation;
    });

    expect(googleActionApi.request).not.toHaveBeenCalled();
    expect(h.result.current.challenge).toBeNull();
    expect(h.result.current.busy).toBe(false);
  }
);

test('late server challenge is ignored after session changes',
  async () => {
    const pending = deferred();

    googleActionApi.request.mockReturnValue(
      pending.promise
    );

    const h = await hook();

    const { operation } = await startPending(
      () => h.result.current.requestCode()
    );

    expect(googleActionApi.request)
      .toHaveBeenCalledTimes(1);

    ++epoch;

    await act(async () => {
      pending.resolve(challenge());
      await operation;
    });

    expect(h.result.current.challenge).toBeNull();
    expect(h.result.current.ready).toBe(false);
  }
);

test('unmounted Google challenge does not update busy state',
  async () => {
    const pending = deferred();

    GoogleSignin.signIn.mockReturnValue(pending.promise);

    const h = await hook();
    const { operation } = await startPending(
      () => h.result.current.requestCode()
    );

    expect(h.result.current.busy).toBe(true);

    await h.unmount();

    await act(async () => {
      pending.resolve(googleSuccess());
      await operation;
    });

    expect(googleActionApi.request).not.toHaveBeenCalled();
  }
);

test('concurrent Google challenges share a global request lock',
  async () => {
    const pending = deferred();

    GoogleSignin.signIn.mockReturnValue(
      pending.promise
    );

    const first = await hook('SET_PASSWORD');
    const second = await hook('EXPORT_DATA');

    const { operation } = await startPending(
      () => first.result.current.requestCode()
    );

    try {
      await request(first);
      await request(second);

      expect(GoogleSignin.signIn)
        .toHaveBeenCalledTimes(1);

      expect(second.result.current.error)
        .toBe('Another Google verification is in progress.');
    } finally {
      await act(async () => {
        pending.resolve(googleSuccess());
        await operation;
      });
    }

    expect(first.result.current.challenge)
      .not.toBeNull();
  }
);

// ==================================================
// 2. GOOGLE VERIFICATION COMPONENT
// ==================================================

function verification(overrides = {}) {
  return {
    challenge: null,
    emailCode: '',
    setEmailCode: jest.fn(),
    requestCode: jest.fn().mockResolvedValue(undefined),
    remainingSeconds: 0,
    resendSeconds: 0,
    foreground: true,
    busy: false,
    error: '',
    ...overrides,
  };
}

test('Google verification component requests a code through its callback',
  async () => {
    const state = verification();

    const view = await mount(
      GoogleActionVerification,
      { verification: state }
    );

    await press(view, 'Verify Google and send code');

    expect(state.requestCode).toHaveBeenCalledTimes(1);
  }
);

test('Google verification hides private input in the background',
  async () => {
    const view = await mount(
      GoogleActionVerification,
      {
        verification: verification({
          foreground: false,
          challenge: challenge(),
        }),
      }
    );

    expect(view.queryByText(
      'Identity verification'
    )).toBeNull();

    expect(view.queryByLabelText(
      'Email verification code'
    )).toBeNull();
  }
);

test('Google verification renders code input and countdown',
  async () => {
    const state = verification({
      challenge: challenge(),
      remainingSeconds: 65,
    });

    const view = await mount(
      GoogleActionVerification,
      { verification: state }
    );

    expect(view.getByText(
      'Code expires in 1:05'
    )).toBeTruthy();

    expect(view.getByText(
      'Request another code'
    )).toBeTruthy();

    await fill(
      view,
      'Email verification code',
      '12345678'
    );

    expect(state.setEmailCode)
      .toHaveBeenCalledWith('12345678');
  }
);

test('Google verification respects resend countdown',
  async () => {
    const state = verification({
      challenge: challenge(),
      remainingSeconds: 120,
      resendSeconds: 30,
    });

    const view = await mount(
      GoogleActionVerification,
      { verification: state }
    );

    expect(view.getByText(
      'Resend available in 30s'
    )).toBeTruthy();

    expect(view.getByRole('button', {
      name: 'Verify Google and send code',
    })).toBeDisabled();

    await press(view, 'Verify Google and send code');

    expect(state.requestCode).not.toHaveBeenCalled();
  }
);

test('expired verification hides its input and provides recovery guidance',
  async () => {
    const view = await mount(
      GoogleActionVerification,
      {
        verification: verification({
          challenge: challenge(),
          remainingSeconds: 0,
          error: 'Verification failed',
        }),
      }
    );

    expect(view.getByText(
      'Your code has expired. Request another code.'
    )).toBeTruthy();

    expect(view.getByText(
      'Verification failed'
    )).toBeTruthy();

    expect(view.queryByLabelText(
      'Email verification code'
    )).toBeNull();
  }
);

test.each([
  { busy: true, disabled: false },
  { busy: false, disabled: true },
])('verification respects busy and disabled controls: %j',
  async flags => {
    const state = verification({
      challenge: challenge(),
      remainingSeconds: 120,
      busy: flags.busy,
    });

    const view = await mount(
      GoogleActionVerification,
      {
        verification: state,
        disabled: flags.disabled,
      }
    );

    expect(view.getByRole('button', {
      name: 'Verify Google and send code',
    })).toBeDisabled();

    expect(view.getByLabelText(
      'Email verification code'
    ).props.editable).toBe(false);
  }
);

// ==================================================
// 3. GOOGLE SOCIAL LOGIN
// ==================================================

test.each([
  ['authenticated', '/(tabs)/home'],
  ['mfa', '/(auth)/verify-2fa'],
  ['onboarding', '/(setup)/your-name'],
])('Google login follows the %s destination',
  async (status, destination) => {
    context.loginWithGoogleToken.mockResolvedValue(status);

    const view = await mount(SocialLoginButtons);

    await press(view, 'Continue with Google');

    await waitFor(() => {
      expect(router.replace)
        .toHaveBeenCalledWith(destination);
    });

    expect(context.loginWithGoogleToken)
      .toHaveBeenCalledWith(googleToken);
  }
);

test('Google register mode displays registration guidance',
  async () => {
    const view = await mount(SocialLoginButtons, {
      mode: 'register',
    });

    expect(view.getByText(
      'Choose how you would like to create your account.'
    )).toBeTruthy();
  }
);

test('cancelled Google sign-in does not authenticate the user',
  async () => {
    GoogleSignin.signIn.mockResolvedValue({
      type: 'cancelled',
    });

    const view = await mount(SocialLoginButtons);

    await press(view, 'Continue with Google');

    expect(context.loginWithGoogleToken)
      .not.toHaveBeenCalled();

    expect(Alert.alert).not.toHaveBeenCalled();
  }
);

test('Google SDK cancellation exception is not displayed as an error',
  async () => {
    GoogleSignin.signIn.mockRejectedValue({
      code: 'SIGN_IN_CANCELLED',
    });

    const view = await mount(SocialLoginButtons);

    await press(view, 'Continue with Google');

    expect(Alert.alert).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  }
);

test('Google login rejects missing identity tokens',
  async () => {
    GoogleSignin.signIn.mockResolvedValue(
      googleSuccess(null)
    );

    const view = await mount(SocialLoginButtons);

    await press(view, 'Continue with Google');

    expect(Alert.alert).toHaveBeenCalledWith(
      'Google sign-in failed',
      'Google did not return an ID token.'
    );

    expect(context.loginWithGoogleToken)
      .not.toHaveBeenCalled();
  }
);

test.each([
  [Error('Google login unavailable'), 'Google login unavailable'],
  [{ code: 'NETWORK_ERROR' }, 'Please try again.'],
])('Google login displays unexpected errors',
  async (failure, message) => {
    GoogleSignin.signIn.mockRejectedValue(failure);

    const view = await mount(SocialLoginButtons);

    await press(view, 'Continue with Google');

    expect(Alert.alert).toHaveBeenCalledWith(
      'Google sign-in failed',
      message
    );

    expect(router.replace).not.toHaveBeenCalled();
  }
);

test('Google login disables duplicate submissions while pending',
  async () => {
    const pending = deferred();

    GoogleSignin.signIn.mockReturnValue(pending.promise);

    const view = await mount(SocialLoginButtons);

    await press(view, 'Continue with Google');

    try {
      expect(view.getByRole('button', {
        name: 'Continue with Google',
      })).toBeDisabled();

      expect(view.getByText('Signing in...')).toBeTruthy();

      await press(view, 'Continue with Google');

      expect(GoogleSignin.signIn)
        .toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => {
        pending.resolve(googleSuccess());
      });
    }

    expect(router.replace)
      .toHaveBeenCalledWith('/(tabs)/home');
  }
);

// ==================================================
// 4. CONNECTED ACCOUNTS
// ==================================================

async function connectionScreen(action) {
  const view = await mount(ConnectedAccounts);

  await waitFor(() => {
    expect(view.getByRole('button', {
      name: action,
    })).toBeEnabled();
  });

  await press(view, action);

  return view;
}

test('guests cannot retrieve connected account information',
  async () => {
    context.user = null;

    await mount(ConnectedAccounts);

    expect(connectedAccountsApi.list)
      .not.toHaveBeenCalled();
  }
);

test('password accounts display available Google connection controls',
  async () => {
    const view = await mount(ConnectedAccounts);

    expect(await view.findByText(
      'Password sign-in configured'
    )).toBeTruthy();

    expect(view.getByRole('button', {
      name: 'Connect Google',
    })).toBeTruthy();
  }
);

test('linked Google accounts display disconnect controls',
  async () => {
    connectedAccountsApi.list.mockResolvedValue(
      accounts({
        providers: [{ provider: 'GOOGLE' }],
      })
    );

    const view = await mount(ConnectedAccounts);

    expect(await view.findByText(
      'Connected'
    )).toBeTruthy();

    expect(view.getByRole('button', {
      name: 'Disconnect Google',
    })).toBeTruthy();
  }
);

test('connection management errors can be retried',
  async () => {
    connectedAccountsApi.list.mockRejectedValueOnce(
      Error('Connected accounts unavailable')
    );

    const view = await mount(ConnectedAccounts);

    expect(await view.findByText(
      'Connected accounts unavailable'
    )).toBeTruthy();

    await press(view, 'Refresh connected accounts');

    expect(await view.findByText(
      'Password sign-in configured'
    )).toBeTruthy();

    expect(connectedAccountsApi.list)
      .toHaveBeenCalledTimes(2);
  }
);

test('connected account loading reports a non-Error failure safely', async () => {
  connectedAccountsApi.list.mockRejectedValue({ reason: 'synthetic' });

  const view = await mount(ConnectedAccounts);

  expect(await view.findByText('Unable to load connected accounts.'))
    .toBeTruthy();
});

test('missing token prevents connection retrieval',
  async () => {
    context.getToken.mockResolvedValue(null);

    const view = await mount(ConnectedAccounts);

    expect(await view.findByText(
      'Sign in again.'
    )).toBeTruthy();

    expect(connectedAccountsApi.list)
      .not.toHaveBeenCalled();
  }
);

test('Google linking requires the current password',
  async () => {
    const view = await connectionScreen('Connect Google');

    await press(view, 'Verify and connect');

    expect(await view.findByText(
      'Enter your current password.'
    )).toBeTruthy();

    expect(GoogleSignin.signIn).not.toHaveBeenCalled();

    expect(connectedAccountsApi.linkGoogle)
      .not.toHaveBeenCalled();
  }
);

test('MFA-enabled connection changes require a valid code',
  async () => {
    authApi.mfaStatus.mockResolvedValue({
      enabled: true,
    });

    const view = await connectionScreen('Connect Google');

    await fill(view, 'Current password', 'test-password');
    await fill(view, 'Authenticator code', '12');

    await press(view, 'Verify and connect');

    expect(await view.findByText(
      'Enter a valid authenticator code.'
    )).toBeTruthy();

    expect(connectedAccountsApi.linkGoogle)
      .not.toHaveBeenCalled();
  }
);

test.each([false, true])(
  'Google connection verifies credentials with MFA=%s',
  async mfa => {
    authApi.mfaStatus.mockResolvedValue({
      enabled: mfa,
    });

    const view = await connectionScreen('Connect Google');

    await fill(view, 'Current password', 'test-password');

    if (mfa) {
      await fill(view, 'Authenticator code', '123456');
    }

    await press(view, 'Verify and connect');

    await waitFor(() => {
      expect(router.replace)
        .toHaveBeenCalledWith('/welcome');
    });

    expect(GoogleSignin.signOut)
      .toHaveBeenCalledTimes(1);

    expect(connectedAccountsApi.linkGoogle)
      .toHaveBeenCalledWith(
        token,
        googleToken,
        'test-password',
        mfa ? '123456' : undefined
      );

    expect(context.clearLocalSession)
      .toHaveBeenCalledTimes(1);
  }
);

test('Google linking is rejected on the web platform',
  async () => {
    Platform.OS = 'web';

    const view = await connectionScreen('Connect Google');

    await fill(view, 'Current password', 'test-password');

    await press(view, 'Verify and connect');

    expect(await view.findByText(
      'Google linking is available in the mobile app.'
    )).toBeTruthy();

    expect(connectedAccountsApi.linkGoogle)
      .not.toHaveBeenCalled();
  }
);

test('iOS Google linking does not require Play Services',
  async () => {
    Platform.OS = 'ios';

    const view = await connectionScreen('Connect Google');

    await fill(view, 'Current password', 'test-password');

    await press(view, 'Verify and connect');

    expect(connectedAccountsApi.linkGoogle)
      .toHaveBeenCalledTimes(1);

    expect(GoogleSignin.hasPlayServices)
      .not.toHaveBeenCalled();
  }
);

test('cancelled Google linking preserves the existing account',
  async () => {
    GoogleSignin.signIn.mockResolvedValue({
      type: 'cancelled',
    });

    const view = await connectionScreen('Connect Google');

    await fill(view, 'Current password', 'test-password');

    await press(view, 'Verify and connect');

    expect(connectedAccountsApi.linkGoogle)
      .not.toHaveBeenCalled();

    expect(context.clearLocalSession)
      .not.toHaveBeenCalled();
  }
);

test('missing Google identity token prevents linking',
  async () => {
    GoogleSignin.signIn.mockResolvedValue(
      googleSuccess(null)
    );

    const view = await connectionScreen('Connect Google');

    await fill(view, 'Current password', 'test-password');

    await press(view, 'Verify and connect');

    expect(await view.findByText(
      'Google did not return an ID token.'
    )).toBeTruthy();

    expect(connectedAccountsApi.linkGoogle)
      .not.toHaveBeenCalled();
  }
);

test('Google connection failure does not clear credentials',
  async () => {
    connectedAccountsApi.linkGoogle.mockRejectedValue(
      Error('Google account already linked')
    );

    const view = await connectionScreen('Connect Google');

    await fill(view, 'Current password', 'test-password');

    await press(view, 'Verify and connect');

    expect(await view.findByText(
      'Google account already linked'
    )).toBeTruthy();

    expect(context.clearLocalSession)
      .not.toHaveBeenCalled();
  }
);

test('Google connection submission reports a non-Error failure safely', async () => {
  connectedAccountsApi.linkGoogle.mockRejectedValue({ reason: 'synthetic' });

  const view = await connectionScreen('Connect Google');
  await fill(view, 'Current password', 'synthetic-password');
  await press(view, 'Verify and connect');

  expect(await view.findByText('Unable to update the connection.'))
    .toBeTruthy();
  expect(context.clearLocalSession).not.toHaveBeenCalled();
});

test('Google disconnection signs out after verified success',
  async () => {
    connectedAccountsApi.list.mockResolvedValue(
      accounts({
        providers: [{ provider: 'GOOGLE' }],
      })
    );

    const view = await connectionScreen(
      'Disconnect Google'
    );

    await fill(view, 'Current password', 'test-password');

    await press(view, 'Verify and disconnect');

    expect(connectedAccountsApi.unlinkGoogle)
      .toHaveBeenCalledWith(
        token, 'test-password', undefined
      );

    expect(context.clearLocalSession)
      .toHaveBeenCalledTimes(1);

    expect(router.replace)
      .toHaveBeenCalledWith('/welcome');

    expect(GoogleSignin.signIn)
      .not.toHaveBeenCalled();
  }
);

test('connection update reports failed local credential cleanup',
  async () => {
    context.clearLocalSession.mockRejectedValue(
      Error('Secure storage unavailable')
    );

    const view = await connectionScreen('Connect Google');

    await fill(view, 'Current password', 'test-password');

    await press(view, 'Verify and connect');

    expect(Alert.alert).toHaveBeenCalledWith(
      'Connection updated',
      'Local sign-out could not be confirmed. Close the app and sign in again.'
    );

    expect(router.replace).not.toHaveBeenCalled();
  }
);

test('cancel connection form removes sensitive password fields',
  async () => {
    const view = await connectionScreen('Connect Google');

    await fill(view, 'Current password', 'test-password');

    await press(view, 'Cancel');

    expect(view.queryByLabelText(
      'Current password'
    )).toBeNull();

    await press(view, 'Connect Google');

    expect(view.getByLabelText(
      'Current password'
    ).props.value).toBe('');
  }
);

test('backgrounding the app clears connected-account credentials', async () => {
  const view = await connectionScreen('Connect Google');
  await fill(view, 'Current password', 'synthetic-password');

  await changeAppState('background');

  expect(view.queryByLabelText('Current password')).toBeNull();
  expect(view.queryByLabelText('Authenticator code')).toBeNull();
});

function googleOnlyAccount() {
  connectedAccountsApi.list.mockResolvedValue(
    accounts({
      hasPassword: false,
      canManageConnections: false,
      canSetPassword: true,
      providers: [{ provider: 'GOOGLE' }],
    })
  );
}

async function verifiedPasswordScreen() {
  googleOnlyAccount();

  const view = await connectionScreen('Set password');

  await press(view, 'Verify Google and send code');

  await fill(
    view,
    'Email verification code',
    '12345678'
  );

  return view;
}

async function submitNewPassword(view) {
  const buttons = view.getAllByRole('button', {
    name: 'Set password',
  });

  expect(buttons).toHaveLength(2);

  await fireEvent.press(buttons[1]);
}

test('Google-only account cannot set password before email verification',
  async () => {
    googleOnlyAccount();

    const view = await connectionScreen('Set password');

    const buttons = view.getAllByRole('button', {
      name: 'Set password',
    });

    expect(buttons).toHaveLength(2);
    expect(buttons[1]).toBeDisabled();

    await fireEvent.press(buttons[1]);

    expect(googleActionApi.setPassword)
      .not.toHaveBeenCalled();
  }
);

test.each([
  ['short', 'short', 'Use at least 12 characters.'],

  [
    'new-password-123',
    'different-password',
    'Passwords do not match.',
  ],
])('Google password creation validates the new password',
  async (password, confirmation, message) => {
    const view = await verifiedPasswordScreen();

    await fill(view, 'New password', password);
    await fill(view, 'Confirm new password', confirmation);

    await submitNewPassword(view);

    expect(await view.findByText(message)).toBeTruthy();

    expect(googleActionApi.setPassword)
      .not.toHaveBeenCalled();
  }
);

test('Google-only password creation submits scoped verification proof',
  async () => {
    const view = await verifiedPasswordScreen();

    await fill(view, 'New password', 'new-password-123');

    await fill(
      view,
      'Confirm new password',
      'new-password-123'
    );

    await submitNewPassword(view);

    await waitFor(() => {
      expect(router.replace)
        .toHaveBeenCalledWith('/welcome');
    });

    expect(googleActionApi.request)
      .toHaveBeenCalledWith(
        token, 'SET_PASSWORD', googleToken
      );

    expect(googleActionApi.setPassword)
      .toHaveBeenCalledWith(
        token,
        'new-password-123',
        {
          requestId: 'synthetic-request-id',
          emailCode: '12345678',
        }
      );

    expect(context.clearLocalSession)
      .toHaveBeenCalledTimes(1);
  }
);

// ==================================================
// 5. EMAIL CHANGE
// ==================================================

async function emailScreen() {
  const view = await mount(EmailChange);

  await press(view, 'Change email');

  return view;
}

async function emailRequest(
  view,
  email = ' New@Example.invalid ',
  password = 'test-password',
  mfa = ''
) {
  await fill(view, 'New email address', email);
  await fill(view, 'Current password', password);

  if (mfa) {
    await fill(view, 'Authenticator code', mfa);
  }

  await press(view, 'Send verification codes');
}

async function emailConfirmationScreen() {
  const view = await emailScreen();

  await emailRequest(view);

  await view.findByLabelText('Current email code');

  return view;
}

async function confirmEmail(
  view,
  oldCode = '12345678',
  newCode = '87654321'
) {
  await fill(view, 'Current email code', oldCode);
  await fill(view, 'New email code', newCode);

  await press(view, 'Confirm email change');
}

test('guest cannot open email change form', async () => {
  context.user = null;

  const view = await mount(EmailChange);

  expect(view.queryByText(
    'Change email'
  )).toBeNull();

  expect(emailChangeApi.request).not.toHaveBeenCalled();
});

test.each([
  [
    'invalid-email',
    'password',
    '',
    'Enter a valid new email address.',
  ],
  [
    'OLD@example.invalid',
    'password',
    '',
    'Choose a different email address.',
  ],
  [
    'new@example.invalid',
    '',
    '',
    'Enter your current password.',
  ],
  [
    'new@example.invalid',
    'password',
    '123',
    'Enter a valid authenticator code.',
  ],
  [
    'a'.repeat(250) + '@example.invalid',
    'password',
    '',
    'Enter a valid new email address.',
  ],
])('email change rejects invalid identity information',
  async (email, password, mfa, message) => {
    const view = await emailScreen();

    await emailRequest(view, email, password, mfa);

    expect(await view.findByText(message)).toBeTruthy();

    expect(emailChangeApi.request)
      .not.toHaveBeenCalled();
  }
);

test.each(['', '123456'])(
  'email change sends normalized email and optional MFA=%s',
  async mfa => {
    const view = await emailScreen();

    await emailRequest(
      view,
      ' New@Example.invalid ',
      'test-password',
      mfa
    );

    expect(await view.findByLabelText(
      'Current email code'
    )).toBeTruthy();

    expect(emailChangeApi.request)
      .toHaveBeenCalledWith(
        token,
        'new@example.invalid',
        'test-password',
        mfa || undefined
      );

    expect(view.queryByLabelText(
      'Current password'
    )).toBeNull();
  }
);

test('email change request failure clears the password input',
  async () => {
    emailChangeApi.request.mockRejectedValue(
      Error('Identity verification failed')
    );

    const view = await emailScreen();

    await emailRequest(view);

    expect(await view.findByText(
      'Identity verification failed'
    )).toBeTruthy();

    expect(view.getByLabelText(
      'Current password'
    ).props.value).toBe('');

    expect(emailChangeApi.confirm)
      .not.toHaveBeenCalled();
  }
);

test('missing session prevents email change requests',
  async () => {
    context.getToken.mockResolvedValue(null);

    const view = await emailScreen();

    await emailRequest(view);

    expect(await view.findByText(
      'Sign in again.'
    )).toBeTruthy();

    expect(emailChangeApi.request)
      .not.toHaveBeenCalled();
  }
);

test('email change requests stop when the session changes during token lookup',
  async () => {
    const pending = deferred();
    context.getToken.mockReturnValue(pending.promise);

    const view = await emailScreen();
    await emailRequest(view);
    ++epoch;

    await act(async () => pending.resolve(token));

    expect(emailChangeApi.request).not.toHaveBeenCalled();
  }
);

test('email change requires both eight-digit verification codes',
  async () => {
    const view = await emailConfirmationScreen();

    await confirmEmail(view, '123', '87654321');

    expect(await view.findByText(
      'Enter both 8-digit verification codes.'
    )).toBeTruthy();

    expect(emailChangeApi.confirm)
      .not.toHaveBeenCalled();
  }
);

test('email change confirms both addresses and clears the session',
  async () => {
    const view = await emailConfirmationScreen();

    await confirmEmail(view);

    await waitFor(() => {
      expect(router.replace)
        .toHaveBeenCalledWith('/welcome');
    });

    expect(emailChangeApi.confirm)
      .toHaveBeenCalledWith(
        token,
        'email-change-request',
        '12345678',
        '87654321'
      );

    expect(context.clearLocalSession)
      .toHaveBeenCalledTimes(1);

    expect(Alert.alert).toHaveBeenCalledWith(
      'Email changed',
      'Sign in using your new email address.'
    );
  }
);

test('email change confirmation errors preserve the current session',
  async () => {
    emailChangeApi.confirm.mockRejectedValue(
      Error('Incorrect email code')
    );

    const view = await emailConfirmationScreen();

    await confirmEmail(view);

    expect(await view.findByText(
      'Incorrect email code'
    )).toBeTruthy();

    expect(context.clearLocalSession)
      .not.toHaveBeenCalled();
  }
);

test('email change cleanup failure is reported accurately',
  async () => {
    context.clearLocalSession.mockRejectedValue(
      Error('Storage unavailable')
    );

    const view = await emailConfirmationScreen();

    await confirmEmail(view);

    expect(Alert.alert).toHaveBeenCalledWith(
      'Email changed',
      'Your email changed, but local cleanup could not be confirmed. Close the app and sign in again.'
    );

    expect(router.replace).not.toHaveBeenCalled();
  }
);

test('email change cancellation discards current credentials',
  async () => {
    const view = await emailScreen();

    await fill(view, 'Current password', 'test-password');

    await press(view, 'Cancel');

    expect(view.queryByLabelText(
      'Current password'
    )).toBeNull();

    await press(view, 'Change email');

    expect(view.getByLabelText(
      'Current password'
    ).props.value).toBe('');
  }
);

test('starting email change again discards old verification codes',
  async () => {
    const view = await emailConfirmationScreen();

    await fill(view, 'Current email code', '12345678');

    await press(view, 'Start again');

    await press(view, 'Change email');

    expect(view.queryByLabelText(
      'Current email code'
    )).toBeNull();

    expect(view.getByLabelText(
      'New email address'
    ).props.value).toBe('');

    expect(emailChangeApi.confirm)
      .not.toHaveBeenCalled();
  }
);

test('late email change confirmation cannot clear a replacement account',
  async () => {
    const pending = deferred();

    emailChangeApi.confirm.mockReturnValue(
      pending.promise
    );

    const view = await emailConfirmationScreen();

    await confirmEmail(view);

    expect(emailChangeApi.confirm)
      .toHaveBeenCalledTimes(1);

    ++epoch;

    await act(async () => {
      pending.resolve({});
    });

    expect(context.clearLocalSession)
      .not.toHaveBeenCalled();

    expect(router.replace).not.toHaveBeenCalled();
  }
);

// ==================================================
// 6. ACCOUNT REGISTRATION
// ==================================================

async function fillRegister(view, overrides = {}) {
  const values = {
    name: ' Test User ',
    email: ' Test@Example.invalid ',
    password: 'test-password-123',
    confirmation: 'test-password-123',
    ...overrides,
  };

  await fill(view, 'Full name, required', values.name);
  await fill(view, 'Email address, required', values.email);
  await fill(view, 'Password, required', values.password);

  await fill(
    view,
    'Confirm password, required',
    values.confirmation
  );
}

test.each([
  [
    { name: 'A' },
    'Full name is required (at least 2 characters).',
  ],
  [
    { email: 'invalid-email' },
    'Enter a valid email address.',
  ],
  [
    { password: 'short', confirmation: 'short' },
    'Use a password of at least 12 characters.',
  ],
  [
    { confirmation: 'different-password' },
    'Passwords do not match.',
  ],
])('registration rejects invalid form data',
  async (overrides, message) => {
    const view = await mount(RegisterScreen);

    await fillRegister(view, overrides);
    await press(view, 'Create account');

    expect(await view.findByText(message)).toBeTruthy();

    expect(authApi.register).not.toHaveBeenCalled();

    expect(authApi.requestEmailVerification)
      .not.toHaveBeenCalled();
  }
);

test.each([
  [null, undefined],
  ['Male', 'MALE'],
  ['Female', 'FEMALE'],
  ['Prefer not to say', 'PREFER_NOT_TO_SAY'],
])('registration preserves optional gender selection %s',
  async (gender, expected) => {
    const view = await mount(RegisterScreen);

    await fillRegister(view);

    if (gender) {
      await press(view, 'Gender: Not specified');

      await press(view, gender, 'radio');

      await press(view, 'Gender: ' + gender);

      expect(view.getByRole('radio', {
        name: gender,
      }).props.accessibilityState.checked).toBe(true);

      await press(view, 'Gender: ' + gender);
    }

    await press(view, 'Create account');

    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith({
        pathname: '/(auth)/verify-email',
        params: {
          email: 'test@example.invalid',
          requestFailed: '0',
        },
      });
    });

    const input = {
      fullName: 'Test User',
      email: 'Test@Example.invalid',
      password: 'test-password-123',
    };

    if (expected) {
      input.gender = expected;
    }

    expect(authApi.register)
      .toHaveBeenCalledWith(input);

    expect(authApi.requestEmailVerification)
      .toHaveBeenCalledWith('Test@Example.invalid');
  }
);

test('registration still opens verification if email sending fails',
  async () => {
    authApi.requestEmailVerification.mockRejectedValue(
      Error('Mail service unavailable')
    );

    const view = await mount(RegisterScreen);

    await fillRegister(view);
    await press(view, 'Create account');

    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/(auth)/verify-email',
      params: {
        email: 'test@example.invalid',
        requestFailed: '1',
      },
    });
  }
);

test('duplicate email offers sign-in and password recovery',
  async () => {
    authApi.register.mockRejectedValue(
      new ApiError(409, 'Duplicate email')
    );

    const view = await mount(RegisterScreen);

    await fillRegister(view);
    await press(view, 'Create account');

    expect(await view.findByText(
      'This email is already registered.'
    )).toBeTruthy();

    expect(Alert.alert).toHaveBeenCalledWith(
      'Account already exists',
      expect.any(String),
      expect.any(Array)
    );

    expect(authApi.requestEmailVerification)
      .not.toHaveBeenCalled();

    await press(view, 'Sign In', 'link');

    expect(router.replace)
      .toHaveBeenCalledWith('/(auth)/login');

    await press(view, 'Reset Password', 'link');

    expect(router.push)
      .toHaveBeenCalledWith('/(auth)/forgot-password');

    const options = Alert.alert.mock.calls[0][2];

    await invoke(
      () => options.find(
        option => option.text === 'Sign In'
      ).onPress()
    );

    await invoke(
      () => options.find(
        option => option.text === 'Reset Password'
      ).onPress()
    );

    await fill(
      view,
      'Email address, required',
      'another@example.invalid'
    );

    expect(view.queryByText(
      'This email is already registered.'
    )).toBeNull();

    expect(view.queryByRole('link', {
      name: 'Reset Password',
    })).toBeNull();
  }
);

test('registration rate limit reports retry guidance',
  async () => {
    authApi.register.mockRejectedValue(
      new ApiError(429, 'Too many requests')
    );

    const view = await mount(RegisterScreen);

    await fillRegister(view);
    await press(view, 'Create account');

    const message =
      'Too many registration attempts. Please wait about one minute and try again.';

    expect(await view.findByText(message)).toBeTruthy();

    expect(Alert.alert).toHaveBeenCalledWith(
      'Too many attempts',
      message,
      [{ text: 'OK' }]
    );
  }
);

test.each([
  [Error('Registration unavailable'), 'Registration unavailable'],
  ['unknown failure', 'Registration failed.'],
])('registration displays unexpected errors',
  async (failure, message) => {
    authApi.register.mockRejectedValue(failure);

    const view = await mount(RegisterScreen);

    await fillRegister(view);
    await press(view, 'Create account');

    expect(await view.findByText(message)).toBeTruthy();

    expect(router.replace).not.toHaveBeenCalled();
  }
);

test('registration navigation supports back, login and guest mode',
  async () => {
    const view = await mount(RegisterScreen);

    await press(view, 'Back');

    expect(router.back).toHaveBeenCalledTimes(1);

    await press(view, 'Sign in', 'link');

    expect(router.replace)
      .toHaveBeenCalledWith('/(auth)/login');

    await press(view, 'Continue as guest');

    expect(router.replace)
      .toHaveBeenCalledWith('/(tabs)/profile');
  }
);

test('registration prevents duplicate submissions while pending',
  async () => {
    const pending = deferred();

    authApi.register.mockReturnValue(pending.promise);

    const view = await mount(RegisterScreen);

    await fillRegister(view);
    await press(view, 'Create account');

    try {
      expect(view.getByRole('button', {
        name: 'Creating account...',
      })).toBeDisabled();

      await press(view, 'Creating account...');

      expect(authApi.register)
        .toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => {
        pending.resolve({});
      });
    }

    expect(authApi.requestEmailVerification)
      .toHaveBeenCalledTimes(1);
  }
);



// TED_BATCH07_GOOGLE

describe('TED Batch07 Google and email isolation', () => {

  test.each(['play-services', 'sign-out', 'token'])(
    'Google challenge stops after stale %s operation',
    async stage => {
      const h = await hook();

      if (stage === 'play-services') {
        GoogleSignin.hasPlayServices
          .mockImplementationOnce(async () => {
            ++epoch;
            return true;
          });
      } else if (stage === 'sign-out') {
        GoogleSignin.signOut
          .mockImplementationOnce(async () => {
            ++epoch;
          });
      } else {
        context.getToken
          .mockImplementationOnce(async () => {
            ++epoch;
            return token;
          });
      }

      await request(h);

      expect(googleActionApi.request)
        .not.toHaveBeenCalled();

      expect(h.result.current.challenge).toBeNull();

      if (stage === 'play-services') {
        expect(GoogleSignin.signOut)
          .not.toHaveBeenCalled();
      }

      if (stage === 'sign-out') {
        expect(GoogleSignin.signIn)
          .not.toHaveBeenCalled();
      }
    }
  );

  test('obsolete Google verification errors are not exposed', async () => {
    GoogleSignin.signIn
      .mockImplementationOnce(async () => {
        ++epoch;
        throw Error('STALE-GOOGLE-ERROR');
      });

    const h = await hook();

    await request(h);

    expect(h.result.current.challenge).toBeNull();

    expect(h.result.current.error)
      .not.toBe('STALE-GOOGLE-ERROR');

    expect(googleActionApi.request)
      .not.toHaveBeenCalled();
  });

  test('connected-account loading rejects an old access token', async () => {
    context.getToken.mockImplementationOnce(async () => {
      ++epoch;
      return token;
    });

    await mount(ConnectedAccounts);

    expect(connectedAccountsApi.list)
      .not.toHaveBeenCalled();
  });

  test.each(['response', 'error'])(
    'connected-account loading discards stale %s',
    async outcome => {
      connectedAccountsApi.list
        .mockImplementationOnce(async () => {
          ++epoch;

          if (outcome === 'error') {
            throw Error('STALE-CONNECTION-ERROR');
          }

          return accounts();
        });

      const view = await mount(ConnectedAccounts);

      expect(view.queryByText(
        'Password sign-in configured'
      )).toBeNull();

      expect(view.queryByText(
        'STALE-CONNECTION-ERROR'
      )).toBeNull();
    }
  );

  test.each([
    'play-services',
    'sign-out',
    'sign-in',
    'token',
  ])('Google linking stops after stale %s', async stage => {
    const view = await connectionScreen('Connect Google');

    await fill(view, 'Current password', 'test-password');

    if (stage === 'play-services') {
      GoogleSignin.hasPlayServices
        .mockImplementationOnce(async () => {
          ++epoch;
          return true;
        });
    } else if (stage === 'sign-out') {
      GoogleSignin.signOut
        .mockImplementationOnce(async () => {
          ++epoch;
        });
    } else if (stage === 'sign-in') {
      GoogleSignin.signIn
        .mockImplementationOnce(async () => {
          ++epoch;
          return googleSuccess();
        });
    } else {
      context.getToken
        .mockImplementationOnce(async () => {
          ++epoch;
          return token;
        });
    }

    await press(view, 'Verify and connect');

    expect(connectedAccountsApi.linkGoogle)
      .not.toHaveBeenCalled();

    expect(context.clearLocalSession)
      .not.toHaveBeenCalled();
  });

  test('Google linking cannot submit without an access token', async () => {
    const view = await connectionScreen('Connect Google');

    await fill(view, 'Current password', 'test-password');

    context.getToken.mockResolvedValueOnce(null);

    await press(view, 'Verify and connect');

    expect(await view.findByText(
      'Sign in again.'
    )).toBeTruthy();

    expect(connectedAccountsApi.linkGoogle)
      .not.toHaveBeenCalled();
  });

  test('Google linking response cannot clear a replacement session', async () => {
    const view = await connectionScreen('Connect Google');

    await fill(view, 'Current password', 'test-password');

    connectedAccountsApi.linkGoogle
      .mockImplementationOnce(async () => {
        ++epoch;
        return {};
      });

    await press(view, 'Verify and connect');

    expect(connectedAccountsApi.linkGoogle)
      .toHaveBeenCalled();

    expect(context.clearLocalSession)
      .not.toHaveBeenCalled();

    expect(router.replace).not.toHaveBeenCalled();
  });

  test('Google linking hides an error from an obsolete session', async () => {
    const view = await connectionScreen('Connect Google');

    await fill(view, 'Current password', 'test-password');

    connectedAccountsApi.linkGoogle
      .mockImplementationOnce(async () => {
        ++epoch;
        throw Error('STALE-LINK-ERROR');
      });

    await press(view, 'Verify and connect');

    expect(view.queryByText(
      'STALE-LINK-ERROR'
    )).toBeNull();

    expect(context.clearLocalSession)
      .not.toHaveBeenCalled();
  });

  test('Google password creation includes verified MFA proof', async () => {
    authApi.mfaStatus.mockResolvedValue({
      enabled: true,
      recoveryCodesRemaining: 8,
    });

    const view = await verifiedPasswordScreen();

    await fill(view, 'New password', 'new-password-123');

    await fill(
      view, 'Confirm new password', 'new-password-123'
    );

    await fill(view, 'Authenticator code', '123456');

    await submitNewPassword(view);

    expect(googleActionApi.setPassword)
      .toHaveBeenCalledWith(
        token,
        'new-password-123',
        expect.objectContaining({
          requestId: 'synthetic-request-id',
          emailCode: '12345678',
          mfaCode: '123456',
        })
      );
  });

  test.each([false, true])(
    'obsolete connection cleanup prevents navigation, rejection=%s',
    async reject => {
      const view = await connectionScreen('Connect Google');

      await fill(view, 'Current password', 'test-password');

      context.clearLocalSession
        .mockImplementationOnce(async () => {
          await Promise.resolve();
          ++epoch;

          if (reject) {
            throw Error('Obsolete cleanup');
          }
        });

      await press(view, 'Verify and connect');

      expect(connectedAccountsApi.linkGoogle)
        .toHaveBeenCalled();

      expect(context.clearLocalSession)
        .toHaveBeenCalled();

      expect(router.replace).not.toHaveBeenCalled();
    }
  );

  // Email verification lifecycle.

  test('email request handles unexpected rejection', async () => {
    emailChangeApi.request
      .mockRejectedValueOnce('unexpected');

    const view = await emailScreen();

    await emailRequest(view);

    expect(await view.findByText(
      'Unable to request verification codes.'
    )).toBeTruthy();

    expect(view.getByLabelText(
      'Current password'
    ).props.value).toBe('');
  });

  test('email request discards an obsolete verification ID', async () => {
    emailChangeApi.request
      .mockImplementationOnce(async () => {
        ++epoch;
        return { requestId: 'STALE-REQUEST' };
      });

    const view = await emailScreen();

    await emailRequest(view);

    expect(emailChangeApi.request).toHaveBeenCalled();

    expect(view.queryByLabelText(
      'Current email code'
    )).toBeNull();
  });

  test('late email request error is not shown to another session', async () => {
    emailChangeApi.request
      .mockImplementationOnce(async () => {
        ++epoch;
        throw Error('STALE-EMAIL-ERROR');
      });

    const view = await emailScreen();

    await emailRequest(view);

    expect(view.queryByText(
      'STALE-EMAIL-ERROR'
    )).toBeNull();
  });

  test('email confirmation requires fresh credentials', async () => {
    const view = await emailConfirmationScreen();

    context.getToken.mockResolvedValueOnce(null);

    await confirmEmail(view);

    expect(await view.findByText(
      'Sign in again.'
    )).toBeTruthy();

    expect(emailChangeApi.confirm)
      .not.toHaveBeenCalled();
  });

  test('email confirmation cannot use stale credentials', async () => {
    const view = await emailConfirmationScreen();

    context.getToken.mockImplementationOnce(async () => {
      ++epoch;
      return token;
    });

    await confirmEmail(view);

    expect(emailChangeApi.confirm)
      .not.toHaveBeenCalled();

    expect(context.clearLocalSession)
      .not.toHaveBeenCalled();
  });

  test('email confirmation handles unexpected rejection', async () => {
    const view = await emailConfirmationScreen();

    emailChangeApi.confirm
      .mockRejectedValueOnce('unexpected');

    await confirmEmail(view);

    expect(await view.findByText(
      'Unable to confirm email change.'
    )).toBeTruthy();

    expect(context.clearLocalSession)
      .not.toHaveBeenCalled();
  });

  test('email confirmation hides obsolete failure messages', async () => {
    const view = await emailConfirmationScreen();

    emailChangeApi.confirm
      .mockImplementationOnce(async () => {
        ++epoch;
        throw Error('STALE-CONFIRMATION');
      });

    await confirmEmail(view);

    expect(view.queryByText(
      'STALE-CONFIRMATION'
    )).toBeNull();

    expect(context.clearLocalSession)
      .not.toHaveBeenCalled();
  });

  test.each([false, true])(
    'obsolete email cleanup does not navigate, rejection=%s',
    async reject => {
      const view = await emailConfirmationScreen();

      context.clearLocalSession
        .mockImplementationOnce(async () => {
          await Promise.resolve();
          ++epoch;

          if (reject) {
            throw Error('Obsolete cleanup');
          }
        });

      await confirmEmail(view);

      expect(emailChangeApi.confirm)
        .toHaveBeenCalled();

      expect(context.clearLocalSession)
        .toHaveBeenCalled();

      expect(router.replace).not.toHaveBeenCalled();
    }
  );
});



// TED_BATCH10_GOOGLE

describe('TED Batch10 Google and email lifecycle', () => {

  test('Google challenge response after unmount cannot create usable verification proof', async () => {
    const h = await hook();

    let finish;

    googleActionApi.request
      .mockImplementationOnce(() =>
        new Promise(resolve => {
          finish = resolve;
        })
      );

    const { operation } = await startPending(
      () => h.result.current.requestCode()
    );

    expect(typeof finish)
      .toBe('function');

    await h.unmount();

    await act(async () => {
      finish({
        requestId: 'obsolete-request',
        expiresAt: new Date(
          Date.now() + 60000
        ).toISOString(),
      });

      await operation;
    });

    expect(googleActionApi.request)
      .toHaveBeenCalledTimes(1);

    // A newly mounted verifier must not inherit the old proof.
    const next = await hook();

    expect(next.result.current.challenge)
      .toBeNull();

    expect(next.result.current.ready)
      .toBe(false);
  });

  test('Google linking stops if app becomes inactive during token retrieval', async () => {
    const view = await connectionScreen(
      'Connect Google'
    );

    await fill(
      view, 'Current password', 'test-password'
    );

    context.getToken.mockImplementationOnce(async () => {
      AppState.currentState = 'background';
      return token;
    });

    await press(view, 'Verify and connect');

    expect(connectedAccountsApi.linkGoogle)
      .not.toHaveBeenCalled();

    expect(context.clearLocalSession)
      .not.toHaveBeenCalled();

    expect(router.replace)
      .not.toHaveBeenCalled();
  });

  test('foreground notification preserves an entered current password', async () => {
    const view = await connectionScreen(
      'Connect Google'
    );

    await fill(
      view, 'Current password', 'synthetic-password'
    );

    await changeAppState('active');

    expect(view.getByLabelText(
      'Current password'
    ).props.value).toBe('synthetic-password');


    await changeAppState('background');

    expect(view.queryByLabelText(
      'Current password'
    )).toBeNull();

    expect(connectedAccountsApi.linkGoogle)
      .not.toHaveBeenCalled();

    await changeAppState('active');

    await press(view, 'Connect Google');

    const reopened = await view.findByLabelText(
      'Current password'
    );

    expect(reopened.props.value).toBe('');

    expect(context.clearLocalSession)
      .not.toHaveBeenCalled();


    expect(connectedAccountsApi.linkGoogle)
      .not.toHaveBeenCalled();
  });

  test('confirmed email change clears local session after screen unmount', async () => {
    const view = await emailConfirmationScreen();

    let finish;

    emailChangeApi.confirm
      .mockImplementationOnce(() =>
        new Promise(resolve => {
          finish = resolve;
        })
      );

    await confirmEmail(view);

    expect(emailChangeApi.confirm)
      .toHaveBeenCalledTimes(1);

    expect(typeof finish)
      .toBe('function');

    await view.unmount();

    await act(async () => {
      finish({});
    });

    expect(context.clearLocalSession)
      .toHaveBeenCalledTimes(1);

    expect(router.replace)
      .toHaveBeenCalledWith('/welcome');
  });

  test('email confirmation in progress prevents duplicate requests', async () => {
    const view = await emailConfirmationScreen();

    let finish;

    emailChangeApi.confirm
      .mockImplementationOnce(() =>
        new Promise(resolve => {
          finish = resolve;
        })
      );

    await confirmEmail(view);

    expect(emailChangeApi.confirm)
      .toHaveBeenCalledTimes(1);

    const control = view.queryByRole('button', {
      name: 'Confirm email change',
    });

    if (control) {
      expect(control).toBeDisabled();

      await fireEvent.press(control);
    }

    expect(emailChangeApi.confirm)
      .toHaveBeenCalledTimes(1);

    await act(async () => {
      finish({});
    });

    expect(context.clearLocalSession)
      .toHaveBeenCalledTimes(1);
  });

});



// TED_BATCH11_GOOGLE

describe('TED Batch11 obsolete Google and email forms', () => {

  test('obsolete connection form cannot begin Google account linking', async () => {
    const view = await connectionScreen(
      'Connect Google'
    );

    await fill(
      view, 'Current password', 'test-password'
    );

    ++epoch;

    await press(view, 'Verify and connect');

    expect(GoogleSignin.signIn)
      .not.toHaveBeenCalled();

    expect(connectedAccountsApi.linkGoogle)
      .not.toHaveBeenCalled();

    expect(context.clearLocalSession)
      .not.toHaveBeenCalled();
  });

  test('obsolete email verification form cannot confirm an account change', async () => {
    const view = await emailConfirmationScreen();

    ++epoch;

    await confirmEmail(view);

    expect(emailChangeApi.confirm)
      .not.toHaveBeenCalled();

    expect(context.clearLocalSession)
      .not.toHaveBeenCalled();

    expect(router.replace)
      .not.toHaveBeenCalled();
  });

  test('obsolete email request cannot send verification codes', async () => {
    const view = await emailScreen();

    ++epoch;

    await emailRequest(view);

    expect(emailChangeApi.request)
      .not.toHaveBeenCalled();

    expect(context.clearLocalSession)
      .not.toHaveBeenCalled();
  });

});


// TED_BATCH13_GOOGLE

describe('TED Batch13 sensitive form guards', () => {

  const capture = require('./helpers/capture-pressable.cjs');

  test('unverified Google password callback cannot bypass verification', async () => {
    const controls = capture();

    googleOnlyAccount();

    const view = await connectionScreen('Set password');

    await act(async () => {
      controls.get('Set password').onPress();
    });

    expect(await view.findByText(
      'Complete email verification first.'
    )).toBeTruthy();

    expect(googleActionApi.setPassword)
      .not.toHaveBeenCalled();
  });

  test('password configuration cleanup failure uses the correct action label', async () => {
    context.clearLocalSession.mockRejectedValueOnce(
      Error('Synthetic cleanup failure')
    );

    const view = await verifiedPasswordScreen();

    await fill(
      view,
      'New password',
      'new-password-123'
    );

    await fill(
      view,
      'Confirm new password',
      'new-password-123'
    );

    await submitNewPassword(view);

    expect(googleActionApi.setPassword)
      .toHaveBeenCalledTimes(1);

    expect(Alert.alert).toHaveBeenCalledWith(
      'Password configured',
      expect.stringContaining(
        'Local sign-out could not be confirmed'
      )
    );
  });

  test('connection cancellation is rejected during an active update', async () => {
    const controls = capture();

    let finish;

    connectedAccountsApi.linkGoogle.mockImplementationOnce(
      () => new Promise(resolve => { finish = resolve; })
    );

    const view = await connectionScreen('Connect Google');

    await fill(
      view,
      'Current password',
      'test-password'
    );

    await press(view, 'Verify and connect');

    expect(connectedAccountsApi.linkGoogle)
      .toHaveBeenCalledTimes(1);

    await act(async () => {
      controls.get('Cancel').onPress();
    });

    expect(view.getByLabelText(
      'Current password'
    )).toBeTruthy();

    await act(async () => { finish({}); });

    expect(context.clearLocalSession)
      .toHaveBeenCalledTimes(1);
  });

  test('active email confirmation rejects a queued reset event', async () => {
    const controls = capture();

    let finish;

    emailChangeApi.confirm.mockImplementationOnce(
      () => new Promise(resolve => { finish = resolve; })
    );

    const view = await emailConfirmationScreen();

    await confirmEmail(view);

    expect(emailChangeApi.confirm)
      .toHaveBeenCalledTimes(1);

    await act(async () => {
      controls.get('Start again').onPress();
    });

    expect(view.getByLabelText(
      'Current email code'
    )).toBeTruthy();

    await act(async () => { finish({}); });

    expect(context.clearLocalSession)
      .toHaveBeenCalledTimes(1);
  });
});
