/* global jest, test, expect, beforeEach */

jest.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({ language: 'en', t: value => value, tr: value => value }),
}));

jest.mock('../src/contexts/AccessibilityContext', () => ({
  useAccessibility: () => ({ fontScale: 1, highContrast: false }),
}));

jest.mock('../src/contexts/SessionContext', () => ({
  useSession: jest.fn(),
}));

jest.mock('../src/services/authApi', () => ({
  authApi: {
    forgotPassword: jest.fn(),
    resetPassword: jest.fn(),
    confirmEmailVerification: jest.fn(),
    requestEmailVerification: jest.fn(),
  },
}));

jest.mock('../src/services/apiClient', () => ({
  ApiError: class ApiError extends Error {
    constructor(status, message) {
      super(message);
      this.status = status;
    }
  },
}));

jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
  useLocalSearchParams: jest.fn(),
}));

jest.mock('../src/features/auth/components/SocialLoginButtons', () => ({
  __esModule: true,
  default: () => null,
}));

const React = require('react');
const { render, fireEvent, act, waitFor } = require('@testing-library/react-native');
const { useSession } = require('../src/contexts/SessionContext');
const { authApi } = require('../src/services/authApi');
const { useRouter, useLocalSearchParams } = require('expo-router');
const ForgotPassword = require('../src/app/(auth)/forgot-password').default;
const Login = require('../src/app/(auth)/login').default;
const Verify2FA = require('../src/app/(auth)/verify-2fa').default;
const VerifyEmail = require('../src/app/(auth)/verify-email').default;

let router;
let session;
let routeParams;

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

async function mount(Component) {
  return await render(React.createElement(Component));
}

async function press(view, label) {
  await fireEvent.press(view.getByRole('button', { name: label }));
}

beforeEach(() => {
  router = { push: jest.fn(), replace: jest.fn() };
  session = {
    login: jest.fn().mockResolvedValue('authenticated'),
    completeMfa: jest.fn().mockResolvedValue('authenticated'),
    cancelMfa: jest.fn(),
    pendingMfa: true,
  };
  routeParams = { email: 'synthetic@example.invalid' };
  useRouter.mockReturnValue(router);
  useLocalSearchParams.mockImplementation(() => routeParams);
  useSession.mockReturnValue(session);
  authApi.forgotPassword.mockReset().mockResolvedValue(undefined);
  authApi.resetPassword.mockReset().mockResolvedValue(undefined);
  authApi.confirmEmailVerification.mockReset().mockResolvedValue(undefined);
  authApi.requestEmailVerification.mockReset().mockResolvedValue(undefined);
});

test('forgot password shows its pending state while requesting a code', async () => {
  const request = deferred();
  authApi.forgotPassword.mockReturnValue(request.promise);
  const view = await mount(ForgotPassword);

  await fireEvent.changeText(view.getByLabelText('Email address'), 'synthetic@example.invalid');
  const submit = view.getByRole('button', { name: 'Email me a code' });
  await act(async () => {
    await fireEvent.press(submit);
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(view.getAllByRole('button').some(button => button.props.accessibilityState?.disabled)).toBe(true);
  });
  await act(async () => request.resolve());
  expect(await view.findByText('Enter the email code and choose a new TED password. If you only use Google sign-in, sign in with Google and set a password in Account Security.')).toBeTruthy();
});

test('login shows its pending copy while authentication is unresolved', async () => {
  const request = deferred();
  session.login.mockReturnValue(request.promise);
  const view = await mount(Login);

  await fireEvent.changeText(view.getByLabelText('Email address'), 'synthetic@example.invalid');
  await fireEvent.changeText(view.getByLabelText('Password'), 'synthetic-password');
  const submit = view.getByRole('button', { name: 'Sign in' });
  const pending = fireEvent.press(submit);
  expect(await view.findByText('Signing in...')).toBeTruthy();
  await act(async () => request.resolve('authenticated'));
  await pending;
});

test('MFA verification shows its pending state while the challenge is unresolved', async () => {
  const request = deferred();
  session.completeMfa.mockReturnValue(request.promise);
  const view = await mount(Verify2FA);

  await fireEvent.changeText(view.getByLabelText('Authenticator or recovery code'), '123456');
  await press(view, 'Verify and sign in');

  expect(view.queryByText('Verify and sign in')).toBeNull();
  await act(async () => request.resolve('authenticated'));
});

test('MFA submit remains disabled when there is no active challenge', async () => {
  session.pendingMfa = false;
  const view = await mount(Verify2FA);

  expect(view.getByRole('button', { name: 'Verify and sign in' })).toBeDisabled();
  expect(session.completeMfa).not.toHaveBeenCalled();
});

test.each([
  [{ email: 'synthetic@example.invalid' }, 'Check your inbox and spam folder for your code.'],
  [{ email: 'synthetic@example.invalid', requestFailed: '1' }, 'The email request failed. Please use Resend Code.'],
])('email verification keeps a non-empty initial message for %o', async (params, message) => {
  routeParams = params;
  const view = await mount(VerifyEmail);
  expect(await view.findByText(message)).toBeTruthy();
});

test('email verification shows its pending state during confirmation', async () => {
  const request = deferred();
  authApi.confirmEmailVerification.mockReturnValue(request.promise);
  const view = await mount(VerifyEmail);

  await fireEvent.changeText(view.getByLabelText('8-digit verification code'), '12345678');
  await press(view, 'Verify Email');

  expect(view.getByText('Please wait...')).toBeTruthy();
  await act(async () => request.resolve());
});

test('successful resend replaces the initial verification message', async () => {
  const view = await mount(VerifyEmail);
  await press(view, 'Resend Code');
  expect(await view.findByText(/Wait at least 60 seconds/)).toBeTruthy();
});
