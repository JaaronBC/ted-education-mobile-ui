/* global jest, describe, test, expect, beforeEach */

jest.mock('../src/services/apiClient', () => ({
  apiRequest: jest.fn(),
}));

const { apiRequest } = require('../src/services/apiClient');

const { authApi } = require('../src/services/authApi');

const {
  connectedAccountsApi,
} = require('../src/features/profile/api/connectedAccountsApi');

const {
  emailChangeApi,
} = require('../src/features/profile/api/emailChangeApi');

const {
  sessionApi,
} = require('../src/features/profile/api/sessionApi');

const {
  securityActivityApi,
} = require('../src/features/profile/api/securityActivityApi');

const {
  accountDataApi,
} = require('../src/features/profile/api/accountDataApi');

const {
  googleActionApi,
} = require('../src/features/profile/api/googleActionApi');

const token = 'test-access-token';
const email = 'test@example.invalid';
const password = 'test-password';
const newPassword = 'new-test-password';
const code = '123456';

const response = { message: 'success' };

beforeEach(() => {
  apiRequest.mockReset();
  apiRequest.mockResolvedValue(response);
});

async function verify(call, endpoint, options) {
  await expect(call()).resolves.toEqual(response);

  expect(apiRequest).toHaveBeenCalledTimes(1);

  expect(apiRequest).toHaveBeenCalledWith(
    endpoint,
    options
  );
}

describe('Authentication API contracts', () => {
  const profile = { fullName: 'Test User' };

  const registration = {
    fullName: 'Test User',
    email,
    password,
  };

  test.each([
    ['login', [email, password], '/auth/login',
      { method: 'POST', body: { email, password } }],

    ['register', [registration], '/auth/register',
      { method: 'POST', body: registration }],

    ['googleLogin', ['id-token'], '/auth/google',
      { method: 'POST', body: { idToken: 'id-token' } }],

    ['me', [token], '/auth/me', { token }],

    ['refresh', ['refresh-token'], '/auth/refresh',
      { method: 'POST', body: { refreshToken: 'refresh-token' } }],

    ['logout', [token], '/auth/logout',
      { method: 'POST', token }],

    ['logoutAll', [token], '/auth/logout-all',
      { method: 'POST', token }],

    ['updateProfile', [token, profile], '/auth/profile',
      { method: 'PATCH', token, body: profile }],

    ['mfaStatus', [token], '/auth/mfa/status', { token }],

    ['mfaSetup', [token], '/auth/mfa/setup',
      { method: 'POST', token }],

    ['mfaEnable', [token, code], '/auth/mfa/enable',
      { method: 'POST', token, body: { code } }],

    ['mfaDisable', [token, code], '/auth/mfa/disable',
      { method: 'POST', token, body: { code } }],

    ['mfaRegenerateRecoveryCodes', [token, code],
      '/auth/mfa/recovery/regenerate',
      { method: 'POST', token, body: { code } }],

    ['mfaVerify', ['challenge', code], '/auth/mfa/verify',
      { method: 'POST', body: { challengeToken: 'challenge', code } }],

    ['requestEmailVerification', [email],
      '/auth/verify-email/request',
      { method: 'POST', body: { email } }],

    ['confirmEmailVerification', [email, code],
      '/auth/verify-email/confirm',
      { method: 'POST', body: { email, code } }],

    ['forgotPassword', [email], '/auth/forgot-password',
      { method: 'POST', body: { email } }],

    ['resetPassword', [email, code, newPassword],
      '/auth/reset-password',
      { method: 'POST', body: { email, code, newPassword } }],
  ])('%s sends the expected request',
    async (name, args, endpoint, options) => {
      await verify(
        () => authApi[name](...args),
        endpoint,
        options
      );
    });

  test.each([undefined, code])(
    'change password supports optional MFA: %s',
    async (mfaCode) => {
      await verify(
        () => authApi.changePassword(
          token, password, newPassword, mfaCode
        ),
        '/auth/change-password',
        {
          method: 'POST',
          token,
          body: {
            currentPassword: password,
            newPassword,
            ...(mfaCode ? { mfaCode } : {}),
          },
        }
      );
    }
  );
});

describe('Connected accounts', () => {
  test('lists connected accounts', async () => {
    await verify(
      () => connectedAccountsApi.list(token),
      '/auth/connected-accounts',
      { token }
    );
  });

  test.each([undefined, code])(
    'links Google with optional MFA: %s',
    async (mfaCode) => {
      await verify(
        () => connectedAccountsApi.linkGoogle(
          token, 'google-id', password, mfaCode
        ),
        '/auth/connected-accounts/google/link',
        {
          method: 'POST',
          token,
          body: {
            idToken: 'google-id',
            currentPassword: password,
            ...(mfaCode ? { mfaCode } : {}),
          },
        }
      );
    }
  );

  test.each([undefined, code])(
    'unlinks Google with optional MFA: %s',
    async (mfaCode) => {
      await verify(
        () => connectedAccountsApi.unlinkGoogle(
          token, password, mfaCode
        ),
        '/auth/connected-accounts/google/unlink',
        {
          method: 'POST',
          token,
          body: {
            currentPassword: password,
            ...(mfaCode ? { mfaCode } : {}),
          },
        }
      );
    }
  );
});

describe('Email changes', () => {
  test.each([undefined, code])(
    'requests email change with optional MFA: %s',
    async (mfaCode) => {
      await verify(
        () => emailChangeApi.request(
          token, email, password, mfaCode
        ),
        '/auth/email-change/request',
        {
          method: 'POST',
          token,
          body: {
            newEmail: email,
            currentPassword: password,
            ...(mfaCode ? { mfaCode } : {}),
          },
        }
      );
    }
  );

  test('confirms both email verification codes', async () => {
    await verify(
      () => emailChangeApi.confirm(
        token, 'request-1', '111111', '222222'
      ),
      '/auth/email-change/confirm',
      {
        method: 'POST',
        token,
        body: {
          requestId: 'request-1',
          oldCode: '111111',
          newCode: '222222',
        },
      }
    );
  });
});

describe('Sessions and security activity', () => {
  test('lists sessions', async () => {
    await verify(
      () => sessionApi.list(token),
      '/auth/sessions',
      { token }
    );
  });

  test('encodes revoked session ID', async () => {
    await verify(
      () => sessionApi.revoke(token, 'a/b c'),
      '/auth/sessions/a%2Fb%20c',
      { method: 'DELETE', token }
    );
  });

  test.each([undefined, 'a/b c'])(
    'loads security activity cursor: %s',
    async (cursor) => {
      await verify(
        () => securityActivityApi.list(token, cursor),
        '/auth/security-activity' +
          (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''),
        { token }
      );
    }
  );
});

describe('Account data privacy operations', () => {
  test.each([undefined, code])(
    'exports account with optional MFA: %s',
    async (mfaCode) => {
      await verify(
        () => accountDataApi.exportAccount(
          token, password, mfaCode
        ),
        '/auth/account-data/export',
        {
          method: 'POST',
          token,
          body: {
            currentPassword: password,
            ...(mfaCode ? { mfaCode } : {}),
          },
        }
      );
    }
  );

  test.each([undefined, code])(
    'deletes account with optional MFA: %s',
    async (mfaCode) => {
      await verify(
        () => accountDataApi.deleteAccount(
          token, password, 'DELETE', mfaCode
        ),
        '/auth/account-data/delete',
        {
          method: 'POST',
          token,
          body: {
            currentPassword: password,
            confirmation: 'DELETE',
            ...(mfaCode ? { mfaCode } : {}),
          },
        }
      );
    }
  );
});

describe('Google-sensitive action verification', () => {
  test.each([
    'SET_PASSWORD',
    'EXPORT_DATA',
    'DELETE_ACCOUNT'
  ])('requests the correct challenge for %s', async action => {
    const passwordAction = action === 'SET_PASSWORD';

    await verify(
      () => googleActionApi.request(token, action, 'id-token'),
      passwordAction
        ? '/auth/connected-accounts/google/challenge'
        : '/auth/account-data/google/challenge',
      {
        method: 'POST',
        token,
        body: passwordAction
          ? { idToken: 'id-token' }
          : { idToken: 'id-token', action },
      }
    );
  });

  test.each([undefined, code])(
    'sets password with proof and optional MFA: %s',
    async mfaCode => {
      const proof = {
        requestId: 'r1',
        emailCode: '654321',
        mfaCode,
      };

      await verify(
        () => googleActionApi.setPassword(
          token, newPassword, proof
        ),
        '/auth/connected-accounts/google/set-password',
        {
          method: 'POST',
          token,
          body: {
            newPassword,
            requestId: 'r1',
            emailCode: '654321',
            ...(mfaCode ? { mfaCode } : {}),
          },
        }
      );
    }
  );

  test.each([undefined, code])(
    'exports Google account with proof: %s',
    async mfaCode => {
      await verify(
        () => googleActionApi.exportAccount(token, {
          requestId: 'r1',
          emailCode: '654321',
          mfaCode,
        }),
        '/auth/account-data/google/export',
        {
          method: 'POST',
          token,
          body: {
            requestId: 'r1',
            emailCode: '654321',
            ...(mfaCode ? { mfaCode } : {}),
          },
        }
      );
    }
  );

  test.each([undefined, code])(
    'deletes Google account with proof: %s',
    async mfaCode => {
      await verify(
        () => googleActionApi.deleteAccount(
          token, 'DELETE', {
            requestId: 'r1',
            emailCode: '654321',
            mfaCode,
          }
        ),
        '/auth/account-data/google/delete',
        {
          method: 'POST',
          token,
          body: {
            confirmation: 'DELETE',
            requestId: 'r1',
            emailCode: '654321',
            ...(mfaCode ? { mfaCode } : {}),
          },
        }
      );
    }
  );
});
