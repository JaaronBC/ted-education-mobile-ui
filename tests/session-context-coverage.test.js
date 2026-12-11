/* global jest, test, expect, beforeEach */

jest.mock('../src/services/sessionTokens', () => ({
  beginSessionTermination: jest.fn(),
  clearSessionTokens: jest.fn(),
  getValidAccessToken: jest.fn(),
  sessionGeneration: jest.fn(),
  subscribeSessionInvalidation: jest.fn(),
  establishSession: jest.fn(),
  storedAccessExpiry: jest.fn(),
  storedAccessToken: jest.fn(),
}));

jest.mock('../src/services/authApi', () => ({
  authApi: {
    login: jest.fn(),
    googleLogin: jest.fn(),
    me: jest.fn(),
    mfaVerify: jest.fn(),
    updateProfile: jest.fn(),
    logout: jest.fn(),
    logoutAll: jest.fn(),
  },
}));

const React = require('react');
const { AppState } = require('react-native');
const {
  renderHook,
  act,
  waitFor,
} = require('@testing-library/react-native');

const tokens = require('../src/services/sessionTokens');
const { authApi } = require('../src/services/authApi');
const { ApiError } = require('../src/services/apiClient');

const {
  SessionProvider,
  useSession,
} = require('../src/contexts/SessionContext');

let epoch;
let listener;

const account = {
  id: 'test-owner',
  email: 'test@example.invalid',
  fullName: 'Test User',
  role: 'PATIENT',
  onboardingCompletedAt: '2026-12-01',
};

const credentials = {
  accessToken: 'test-access',
  refreshToken: 'test-refresh',
  expiresIn: 3600,
  mfaRequired: false,
};

beforeEach(() => {
  // Reset application dependencies without resetting native mocks.
  for (const mock of Object.values(tokens)) {
    if (jest.isMockFunction(mock)) mock.mockReset();
  }

  for (const mock of Object.values(authApi)) {
    if (jest.isMockFunction(mock)) mock.mockReset();
  }

  jest.spyOn(AppState, "addEventListener")
    .mockImplementation(() => ({
      remove: jest.fn(),
    }));

  epoch = 1;
  listener = undefined;

  tokens.sessionGeneration.mockImplementation(() => epoch);

  tokens.getValidAccessToken.mockResolvedValue(null);

  tokens.storedAccessToken.mockResolvedValue('test-access');

  tokens.storedAccessExpiry.mockImplementation(
    async () => Date.now() + 3600000
  );

  tokens.subscribeSessionInvalidation.mockImplementation(fn => {
    listener = fn;
    return () => {
      listener = undefined;
    };
  });

  tokens.beginSessionTermination.mockImplementation(() => ++epoch);

  tokens.clearSessionTokens.mockImplementation(async () => {
    ++epoch;
    listener?.(epoch);
  });

  tokens.establishSession.mockImplementation(
    async (_value, expected, guard) => {
      guard();

      if (epoch !== expected) {
        throw Error('Session changed.');
      }

      ++epoch;

      return {
        epoch,
        expiry: Date.now() + 3600000,
      };
    }
  );

  authApi.me.mockResolvedValue(account);
  authApi.login.mockResolvedValue(credentials);
  authApi.googleLogin.mockResolvedValue(credentials);
  authApi.mfaVerify.mockResolvedValue(credentials);
  authApi.logout.mockResolvedValue({});
  authApi.logoutAll.mockResolvedValue({});
  authApi.updateProfile.mockResolvedValue(account);
});

async function mount(user = null) {
  if (user) {
    tokens.getValidAccessToken.mockResolvedValue('test-access');
    authApi.me.mockResolvedValue(user);
  }

  const hook = await renderHook(
    () => useSession(),
    { wrapper: SessionProvider }
  );

  await waitFor(() => {
    expect(hook.result.current.loading).toBe(false);
  });

  return hook;
}

async function invoke(fn) {
  let result;
  let error;

  await act(async () => {
    try {
      result = await fn();
    } catch (caught) {
      error = caught;
    }
  });

  if (error) throw error;

  return result;
}

test('guest state contains no authenticated account', async () => {
  const { result } = await mount();

  expect(result.current.user).toBeNull();
  expect(result.current.role).toBe('anonymous');
  expect(result.current.isAuthenticated).toBe(false);
  expect(result.current.pendingMfa).toBe(false);

  await expect(result.current.getToken()).resolves.toBeNull();

  await expect(
    result.current.updateAccountProfile({ fullName: 'Guest' })
  ).rejects.toThrow('Sign in');

  await expect(
    result.current.completeMfa('123456')
  ).rejects.toThrow('Sign in again');

  await expect(
    result.current.replaceSession(credentials)
  ).rejects.toThrow('Session changed');

  expect(authApi.updateProfile).not.toHaveBeenCalled();
});

test.each([
  ['PATIENT', 'patient'],
  ['DOCTOR', 'doctor'],
  ['ADMIN', 'admin'],
])('restores a %s account', async (role, expectedRole) => {
  const user = { ...account, role };

  const { result } = await mount(user);

  expect(result.current.user).toEqual(user);
  expect(result.current.role).toBe(expectedRole);
  expect(result.current.isAuthenticated).toBe(true);

  await expect(result.current.getToken())
    .resolves.toBe('test-access');
});

test('restoration rejects unauthorized credentials', async () => {
  tokens.getValidAccessToken.mockResolvedValue('expired');

  authApi.me.mockRejectedValue(
    new ApiError(401, 'Unauthorized')
  );

  const { result } = await mount();

  expect(result.current.user).toBeNull();
  expect(tokens.clearSessionTokens).toHaveBeenCalledTimes(1);
});

test('temporary restoration error is not treated as invalid credentials',
  async () => {
    tokens.getValidAccessToken.mockResolvedValue('access');

    authApi.me.mockRejectedValue(
      new ApiError(503, 'Unavailable')
    );

    const { result } = await mount();

    expect(result.current.loading).toBe(false);
    expect(result.current.user).toBeNull();
    expect(tokens.clearSessionTokens).not.toHaveBeenCalled();
  }
);

test('login normalizes email and establishes a full session',
  async () => {
    const { result } = await mount();

    const status = await invoke(
      () => result.current.login(' TEST@EXAMPLE.INVALID ', 'pw')
    );

    expect(status).toBe('authenticated');

    expect(authApi.login).toHaveBeenCalledWith(
      'test@example.invalid', 'pw'
    );

    expect(result.current.user).toEqual(account);
    expect(result.current.isAuthenticated).toBe(true);

    expect(tokens.establishSession).toHaveBeenCalledWith(
      credentials, 1, expect.any(Function)
    );
  }
);

test('incomplete onboarding returns the onboarding destination',
  async () => {
    const { result } = await mount();

    authApi.me.mockResolvedValue({
      ...account,
      onboardingCompletedAt: null,
    });

    const status = await invoke(
      () => result.current.login('test@example.invalid', 'pw')
    );

    expect(status).toBe('onboarding');
    expect(result.current.isAuthenticated).toBe(true);
  }
);

test('Google login uses the supplied identity token', async () => {
  const { result } = await mount();

  await expect(invoke(
    () => result.current.loginWithGoogleToken('synthetic-google-token')
  )).resolves.toBe('authenticated');

  expect(authApi.googleLogin)
    .toHaveBeenCalledWith('synthetic-google-token');

  expect(result.current.user).toEqual(account);
});

test.each(['login', 'googleLogin'])(
  '%s requires MFA before establishing credentials',
  async method => {
    const { result } = await mount();

    authApi[method].mockResolvedValue({
      mfaRequired: true,
      challengeToken: 'test-challenge',
    });

    const status = await invoke(() =>
      method === 'login'
        ? result.current.login('test@example.invalid', 'pw')
        : result.current.loginWithGoogleToken('google-token')
    );

    expect(status).toBe('mfa');
    expect(result.current.pendingMfa).toBe(true);
    expect(result.current.isAuthenticated).toBe(false);
    expect(tokens.establishSession).not.toHaveBeenCalled();

    await expect(invoke(
      () => result.current.completeMfa('123456')
    )).resolves.toBe('authenticated');

    expect(authApi.mfaVerify).toHaveBeenCalledWith(
      'test-challenge', '123456'
    );

    expect(result.current.pendingMfa).toBe(false);
    expect(result.current.user).toEqual(account);
  }
);

test('cancelling MFA prevents challenge reuse', async () => {
  const { result } = await mount();

  authApi.login.mockResolvedValue({
    mfaRequired: true,
    challengeToken: 'test-challenge',
  });

  await invoke(
    () => result.current.login('test@example.invalid', 'pw')
  );

  await invoke(() => result.current.cancelMfa());

  expect(result.current.pendingMfa).toBe(false);

  await expect(
    result.current.completeMfa('123456')
  ).rejects.toThrow('Sign in again');

  expect(authApi.mfaVerify).not.toHaveBeenCalled();
});

test('late login response cannot restore a cancelled session',
  async () => {
    const { result } = await mount();

    let finish;
    let outcome;

    authApi.login.mockImplementation(
      () => new Promise(resolve => {
        finish = resolve;
      })
    );

    await act(async () => {
      outcome = result.current
        .login('test@example.invalid', 'pw')
        .catch(error => error);
    });

    await invoke(() => result.current.cancelMfa());

    await act(async () => {
      finish(credentials);
    });

    expect(await outcome).toMatchObject({
      message: 'Login attempt is no longer active.',
    });

    expect(result.current.user).toBeNull();
    expect(tokens.establishSession).not.toHaveBeenCalled();
  }
);

test('profile update commits only the current account', async () => {
  const { result } = await mount(account);

  const updated = {
    ...account,
    fullName: 'Updated User',
  };

  authApi.updateProfile.mockResolvedValue(updated);

  await expect(invoke(
    () => result.current.updateAccountProfile({
      fullName: 'Updated User',
    })
  )).resolves.toEqual(updated);

  expect(result.current.user).toEqual(updated);

  expect(authApi.updateProfile).toHaveBeenCalledWith(
    'test-access',
    { fullName: 'Updated User' }
  );
});

test('profile update rejects a foreign account response',
  async () => {
    const { result } = await mount(account);

    authApi.updateProfile.mockResolvedValue({
      ...account,
      id: 'another-account',
    });

    await expect(invoke(
      () => result.current.updateAccountProfile({
        fullName: 'Rejected',
      })
    )).rejects.toThrow('Account mismatch');

    expect(result.current.user).toEqual(account);
  }
);

test('failed profile update does not poison the update queue',
  async () => {
    const { result } = await mount(account);

    authApi.updateProfile
      .mockRejectedValueOnce(Error('temporary failure'))
      .mockResolvedValueOnce({
        ...account,
        fullName: 'Recovered',
      });

    await expect(invoke(
      () => result.current.updateAccountProfile({
        fullName: 'First',
      })
    )).rejects.toThrow('temporary failure');

    await invoke(
      () => result.current.updateAccountProfile({
        fullName: 'Recovered',
      })
    );

    expect(result.current.user.fullName).toBe('Recovered');
    expect(authApi.updateProfile).toHaveBeenCalledTimes(2);
  }
);

test('profile update fails when access token disappears',
  async () => {
    const { result } = await mount(account);

    tokens.getValidAccessToken.mockResolvedValue(null);

    await expect(invoke(
      () => result.current.updateAccountProfile({
        fullName: 'Rejected',
      })
    )).rejects.toThrow('Sign in to save');

    expect(authApi.updateProfile).not.toHaveBeenCalled();
  }
);

test('replacement credentials must belong to the same account',
  async () => {
    const { result } = await mount(account);

    authApi.me.mockResolvedValue({
      ...account,
      id: 'foreign-owner',
    });

    await expect(invoke(
      () => result.current.replaceSession(credentials)
    )).rejects.toThrow('another account');

    expect(result.current.user).toEqual(account);
    expect(tokens.establishSession).not.toHaveBeenCalled();
  }
);

test('valid replacement credentials preserve ownership',
  async () => {
    const { result } = await mount(account);

    const replacementEpoch = await invoke(
      () => result.current.replaceSession(credentials)
    );

    expect(replacementEpoch).toBe(2);
    expect(result.current.user.id).toBe(account.id);
  }
);

test.each([true, false])(
  'local sign-out succeeds with remote revocation=%s',
  async remoteSuccess => {
    const { result } = await mount(account);

    if (!remoteSuccess) {
      authApi.logout.mockRejectedValue(Error('offline'));
    }

    const status = await invoke(
      () => result.current.signOut()
    );

    expect(status.remoteRevoked).toBe(remoteSuccess);
    expect(result.current.user).toBeNull();

    expect(authApi.logout)
      .toHaveBeenCalledWith('test-access');

    expect(tokens.clearSessionTokens)
      .toHaveBeenCalledTimes(1);
  }
);

test('sign-out without stored credentials does not contact server',
  async () => {
    const { result } = await mount(account);

    tokens.storedAccessToken.mockRejectedValue(
      Error('storage unavailable')
    );

    await expect(invoke(
      () => result.current.signOut()
    )).resolves.toMatchObject({
      remoteRevoked: false,
    });

    expect(result.current.user).toBeNull();
    expect(authApi.logout).not.toHaveBeenCalled();
  }
);

test('sign-out-all revokes remote sessions before local cleanup',
  async () => {
    const { result } = await mount(account);

    await invoke(() => result.current.signOutAll());

    expect(authApi.logoutAll)
      .toHaveBeenCalledWith('test-access');

    expect(tokens.clearSessionTokens)
      .toHaveBeenCalledTimes(1);

    expect(result.current.user).toBeNull();
  }
);

test('sign-out-all requires a verified token', async () => {
  const { result } = await mount(account);

  tokens.getValidAccessToken.mockResolvedValue(null);

  await expect(invoke(
    () => result.current.signOutAll()
  )).rejects.toThrow('Cannot verify your session');

  expect(authApi.logoutAll).not.toHaveBeenCalled();
  expect(tokens.clearSessionTokens).not.toHaveBeenCalled();
});

test('local session cleanup requires no remote request',
  async () => {
    const { result } = await mount(account);

    await invoke(() => result.current.clearLocalSession());

    expect(result.current.user).toBeNull();
    expect(tokens.beginSessionTermination).toHaveBeenCalled();
    expect(tokens.clearSessionTokens).toHaveBeenCalled();
    expect(authApi.logout).not.toHaveBeenCalled();
  }
);

test('stale session invalidation is ignored', async () => {
  const { result } = await mount(account);

  await act(async () => listener(0));

  expect(result.current.user).toEqual(account);

  await act(async () => {
    ++epoch;
    listener(epoch);
  });

  expect(result.current.user).toBeNull();
});

test('foreground restoration refreshes the account and expiry', async () => {
  let appStateChange;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, callback) => {
    appStateChange = callback;
    return { remove: jest.fn() };
  });
  const { result } = await mount(account);
  const refreshed = { ...account, fullName: 'Foreground Refreshed' };
  authApi.me.mockResolvedValue(refreshed);
  tokens.getValidAccessToken.mockResolvedValue('fresh-access');
  tokens.storedAccessExpiry.mockResolvedValue(123456);

  await act(async () => appStateChange('background'));
  expect(authApi.me).toHaveBeenCalledTimes(1);
  await act(async () => appStateChange('active'));
  await waitFor(() => expect(result.current.user).toEqual(refreshed));
  expect(authApi.me).toHaveBeenLastCalledWith('fresh-access');
  expect(tokens.storedAccessExpiry).toHaveBeenCalled();
});

test('a foreground response from a replaced session cannot restore the old account', async () => {
  let appStateChange;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, callback) => {
    appStateChange = callback;
    return { remove: jest.fn() };
  });

  const { result } = await mount(account);
  let resolveOldAccount;
  authApi.me.mockImplementationOnce(() => new Promise(resolve => {
    resolveOldAccount = resolve;
  }));

  await act(async () => appStateChange('active'));
  await waitFor(() => expect(resolveOldAccount).toBeDefined());

  const nextAccount = { ...account, id: 'replacement-owner' };
  await act(async () => {
    ++epoch;
    listener(epoch);
  });
  expect(result.current.user).toBeNull();

  await act(async () => resolveOldAccount(account));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.user).toBeNull();
  expect(result.current.user).not.toEqual(nextAccount);
});

test('restoration clears tokens when local cleanup itself rejects', async () => {
  let appStateChange;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, callback) => {
    appStateChange = callback;
    return { remove: jest.fn() };
  });
  const { result } = await mount(account);
  tokens.getValidAccessToken.mockResolvedValue('expired-access');
  authApi.me.mockRejectedValue(new ApiError(401, 'Unauthorized'));
  tokens.clearSessionTokens.mockRejectedValueOnce(new Error('storage unavailable'));

  await act(async () => appStateChange('active'));
  await waitFor(() => expect(tokens.clearSessionTokens).toHaveBeenCalled());
  expect(result.current.user).toEqual(account);
});



// TED_BATCH06_SESSION

describe('Session lifecycle and asynchronous isolation', () => {
  function foregroundListener() {
    const call = AppState.addEventListener.mock.calls
      .find(entry => entry[0] === 'change');

    expect(call).toBeDefined();
    return call[1];
  }

  test('session hook requires a session provider', async () => {
    await expect(
      renderHook(() => useSession())
    ).rejects.toThrow('SessionProvider is missing.');
  });

  test('foreground refresh restores updated account information', async () => {
    const { result } = await mount(account);

    const next = {
      ...account,
      fullName: 'Refreshed Account',
    };

    authApi.me.mockResolvedValue(next);

    const callback = foregroundListener();

    await act(async () => {
      callback('active');
    });

    await waitFor(() => {
      expect(result.current.user).toEqual(next);
    });
  });

  test('background transition does not refresh credentials', async () => {
    await mount(account);

    const before = authApi.me.mock.calls.length;

    await act(async () => {
      foregroundListener()('background');
    });

    expect(authApi.me).toHaveBeenCalledTimes(before);
  });

  test('foreground refresh clears an account with no access token', async () => {
    const { result } = await mount(account);

    tokens.getValidAccessToken.mockResolvedValue(null);

    await act(async () => {
      foregroundListener()('active');
    });

    await waitFor(() => {
      expect(result.current.user).toBeNull();
    });
  });

  test.each([
    new ApiError(401, 'Unauthorized'),
    new Error('Sign in again'),
  ])('foreground authentication failure clears credentials', async error => {
    const { result } = await mount(account);

    authApi.me.mockRejectedValue(error);

    await act(async () => {
      foregroundListener()('active');
    });

    await waitFor(() => {
      expect(tokens.clearSessionTokens).toHaveBeenCalled();
      expect(result.current.user).toBeNull();
    });
  });

  test('temporary foreground failure preserves the account', async () => {
    const { result } = await mount(account);

    authApi.me.mockRejectedValue(
      new ApiError(503, 'Unavailable')
    );

    await act(async () => {
      foregroundListener()('active');
    });

    expect(result.current.user).toEqual(account);
    expect(tokens.clearSessionTokens).not.toHaveBeenCalled();
  });

  test('failed foreground cleanup reports a warning', async () => {
    const warn = jest.spyOn(console, 'warn')
      .mockImplementation(() => {});

    const { result } = await mount(account);

    authApi.me.mockRejectedValue(
      new ApiError(401, 'Unauthorized')
    );

    tokens.clearSessionTokens.mockRejectedValue(
      new Error('Storage unavailable')
    );

    await act(async () => {
      foregroundListener()('active');
    });

    await waitFor(() => {
      expect(warn).toHaveBeenCalledWith(
        'Local session cleanup failed.'
      );
    });

    expect(result.current.user).toEqual(account);
  });

  test('old token accessor rejects a replacement session', async () => {
    const { result } = await mount(account);

    const oldGetToken = result.current.getToken;

    ++epoch;

    await expect(oldGetToken()).resolves.toBeNull();
  });

  test('token response is discarded after session generation changes', async () => {
    const { result } = await mount(account);

    tokens.getValidAccessToken.mockImplementationOnce(
      async () => {
        ++epoch;
        return 'stale-token';
      }
    );

    await expect(result.current.getToken())
      .resolves.toBeNull();
  });

  test.each([
    'clearLocalSession',
    'signOut',
    'signOutAll',
  ])('stale %s cannot affect a replacement session', async method => {
    const { result } = await mount(account);

    const handler = result.current[method];

    ++epoch;

    await expect(handler()).rejects.toThrow(
      'Session changed.'
    );

    expect(tokens.clearSessionTokens).not.toHaveBeenCalled();
    expect(authApi.logout).not.toHaveBeenCalled();
    expect(authApi.logoutAll).not.toHaveBeenCalled();
  });

  test('stale profile writer cannot update a replacement account', async () => {
    const { result } = await mount(account);

    const update = result.current.updateAccountProfile;

    ++epoch;

    await expect(update({
      fullName: 'Stale User',
    })).rejects.toThrow('Sign in to save');

    expect(authApi.updateProfile).not.toHaveBeenCalled();
  });

  test('profile response from an old session is rejected', async () => {
    const { result } = await mount(account);

    authApi.updateProfile.mockImplementationOnce(
      async () => {
        ++epoch;
        return {
          ...account,
          fullName: 'Stale Response',
        };
      }
    );

    await expect(invoke(
      () => result.current.updateAccountProfile({
        fullName: 'Stale Response',
      })
    )).rejects.toThrow('Session changed');

    expect(result.current.user.fullName)
      .toBe(account.fullName);
  });

  test('sign-out stops when stored token belongs to a stale generation', async () => {
    const { result } = await mount(account);

    tokens.storedAccessToken.mockImplementationOnce(
      async () => {
        ++epoch;
        return 'old-access';
      }
    );

    await expect(invoke(
      () => result.current.signOut()
    )).rejects.toThrow('Session changed');

    expect(authApi.logout).not.toHaveBeenCalled();
    expect(tokens.clearSessionTokens).not.toHaveBeenCalled();
  });

  test('sign-out-all rejects a session change during token retrieval', async () => {
    const { result } = await mount(account);

    tokens.getValidAccessToken.mockImplementationOnce(
      async () => {
        ++epoch;
        return 'old-access';
      }
    );

    await expect(invoke(
      () => result.current.signOutAll()
    )).rejects.toThrow('Session changed');

    expect(authApi.logoutAll).not.toHaveBeenCalled();
    expect(tokens.clearSessionTokens).not.toHaveBeenCalled();
  });

  test('sign-out-all cannot clear a replacement session after remote response', async () => {
    const { result } = await mount(account);

    authApi.logoutAll.mockImplementationOnce(async () => {
      ++epoch;
      return {};
    });

    await expect(invoke(
      () => result.current.signOutAll()
    )).rejects.toThrow('Session changed');

    expect(authApi.logoutAll).toHaveBeenCalled();
    expect(tokens.clearSessionTokens).not.toHaveBeenCalled();
  });

  test('MFA completion supports accounts with incomplete onboarding', async () => {
    const { result } = await mount();

    authApi.login.mockResolvedValue({
      mfaRequired: true,
      challengeToken: 'synthetic-challenge',
    });

    await invoke(() =>
      result.current.login('test@example.invalid', 'password')
    );

    authApi.me.mockResolvedValue({
      ...account,
      onboardingCompletedAt: null,
    });

    await expect(invoke(
      () => result.current.completeMfa('123456')
    )).resolves.toBe('onboarding');

    expect(result.current.pendingMfa).toBe(false);
    expect(result.current.isAuthenticated).toBe(true);
  });

  test('late foreground account response cannot overwrite current state', async () => {
    const { result } = await mount(account);

    authApi.me.mockImplementationOnce(async () => {
      ++epoch;
      return {
        ...account,
        fullName: 'Stale Foreground Response',
      };
    });

    await act(async () => {
      foregroundListener()('active');
    });

    expect(result.current.user.fullName)
      .toBe(account.fullName);
  });
});



// TED_BATCH07_SESSION

describe('TED Batch07 session initialization and restoration', () => {

  test.each(['token', 'account', 'expiry'])(
    'initial restoration ignores stale %s result',
    async stage => {
      tokens.getValidAccessToken
        .mockResolvedValue('test-access');

      if (stage === 'token') {
        tokens.getValidAccessToken
          .mockImplementationOnce(async () => {
            ++epoch;
            return 'test-access';
          });
      } else if (stage === 'account') {
        authApi.me.mockImplementationOnce(async () => {
          ++epoch;
          return account;
        });
      } else {
        tokens.storedAccessExpiry
          .mockImplementationOnce(async () => {
            ++epoch;
            return Date.now() + 3600000;
          });
      }

      const { result } = await mount();

      expect(result.current.user).toBeNull();
      expect(result.current.isAuthenticated).toBe(false);
      expect(result.current.loading).toBe(false);
    }
  );

  test('initial unauthorized cleanup failure keeps account signed out', async () => {
    tokens.getValidAccessToken
      .mockResolvedValue('test-access');

    authApi.me.mockRejectedValue(
      new ApiError(401, 'Unauthorized')
    );

    tokens.clearSessionTokens
      .mockRejectedValueOnce(Error('Storage failure'));

    const { result } = await mount();

    expect(tokens.clearSessionTokens)
      .toHaveBeenCalled();

    expect(result.current.user).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  test('initial restoration cannot fetch account after provider unmount', async () => {
    let finish;

    tokens.getValidAccessToken
      .mockImplementationOnce(() =>
        new Promise(resolve => {
          finish = resolve;
        })
      );

    const h = await renderHook(
      () => useSession(),
      { wrapper: SessionProvider }
    );

    expect(typeof finish).toBe('function');

    await h.unmount();

    await act(async () => {
      finish('test-access');
    });

    expect(authApi.me).not.toHaveBeenCalled();
  });

  test('foreground restoration rejects an obsolete expiry result', async () => {
    const { result } = await mount(account);

    authApi.me.mockResolvedValue({
      ...account,
      fullName: 'STALE-PROFILE',
    });

    tokens.storedAccessExpiry
      .mockImplementationOnce(async () => {
        ++epoch;
        return Date.now() + 3600000;
      });

    const callback = AppState.addEventListener.mock.calls
      .filter(call => call[0] === 'change')
      .at(-1)[1];

    await act(async () => {
      callback('active');
    });

    expect(result.current.user.fullName)
      .toBe(account.fullName);
  });

  test('obsolete foreground authentication error cannot clear current credentials', async () => {
    const { result } = await mount(account);

    authApi.me.mockImplementationOnce(async () => {
      ++epoch;
      throw new ApiError(401, 'Unauthorized');
    });

    const callback = AppState.addEventListener.mock.calls
      .filter(call => call[0] === 'change')
      .at(-1)[1];

    await act(async () => {
      callback('active');
    });

    expect(tokens.clearSessionTokens)
      .not.toHaveBeenCalled();

    expect(result.current.user).toEqual(account);
  });

  test('sign-out-all rejects a changed generation during local cleanup', async () => {
    const { result } = await mount(account);

    tokens.clearSessionTokens
      .mockImplementationOnce(async () => {
        await Promise.resolve();
        ++epoch;
      });

    await expect(invoke(
      () => result.current.signOutAll()
    )).rejects.toThrow('Session changed.');

    expect(authApi.logoutAll).toHaveBeenCalled();

    expect(tokens.clearSessionTokens)
      .toHaveBeenCalled();
  });

});



// TED_BATCH10_SESSION

describe('TED Batch10 session generation contracts', () => {

  test('obsolete invalidation notification cannot clear current account', async () => {
    const h = await mount(account);

    expect(typeof listener).toBe('function');

    await act(async () => {
      listener(epoch - 1);
    });

    expect(h.result.current.user)
      .toEqual(account);

    expect(h.result.current.isAuthenticated)
      .toBe(true);
  });

  test('current invalidation notification clears account and credentials state', async () => {
    const h = await mount(account);

    expect(typeof listener).toBe('function');

    await act(async () => {
      listener(epoch);
    });

    expect(h.result.current.user)
      .toBeNull();

    expect(h.result.current.isAuthenticated)
      .toBe(false);

    expect(h.result.current.pendingMfa)
      .toBe(false);
  });

  test('cancelled login cannot pass the storage commit guard', async () => {
    const h = await mount();

    let commitGuard;
    let resume;

    tokens.establishSession.mockImplementationOnce(
      async (_value, expected, guard) => {
        commitGuard = guard;

        await new Promise(resolve => {
          resume = resolve;
        });

        guard();

        if (expected !== epoch) {
          throw Error('Session changed.');
        }

        return {
          epoch: ++epoch,
          expiry: Date.now() + 3600000,
        };
      }
    );

    let operation;

    await act(async () => {
      operation = h.result.current.login(
        'test@example.invalid',
        'synthetic-password'
      );

      operation.catch(() => {});
    });

    expect(typeof commitGuard)
      .toBe('function');

    await invoke(() =>
      h.result.current.cancelMfa()
    );

    expect(() => commitGuard()).toThrow(
      'Login attempt is no longer active.'
    );

    const rejection = expect(operation)
      .rejects.toThrow(
        'Login attempt is no longer active.'
      );

    await act(async () => {
      resume();
    });

    await rejection;

    expect(h.result.current.user)
      .toBeNull();

    expect(h.result.current.isAuthenticated)
      .toBe(false);
  });

  test.each([false, true])(
    'obsolete committed login handles generation change=%s',
    async changeGeneration => {
      const h = await mount();

      let finish;
      let committedEpoch;

      tokens.establishSession.mockImplementationOnce(
        async (_value, _expected, guard) => {
          guard();

          committedEpoch = ++epoch;

          await new Promise(resolve => {
            finish = resolve;
          });

          return {
            epoch: committedEpoch,
            expiry: Date.now() + 3600000,
          };
        }
      );

      let operation;

      await act(async () => {
        operation = h.result.current.login(
          'test@example.invalid',
          'synthetic-password'
        );

        operation.catch(() => {});
      });

      expect(typeof finish)
        .toBe('function');

      await invoke(() =>
        h.result.current.cancelMfa()
      );

      if (changeGeneration) {
        ++epoch;
      }

      const rejection = expect(operation)
        .rejects.toThrow(
          'Login attempt is no longer active.'
        );

      await act(async () => {
        finish();
      });

      await rejection;

      expect(tokens.clearSessionTokens)
        .toHaveBeenCalledTimes(
          changeGeneration ? 0 : 1
        );

      expect(h.result.current.user)
        .toBeNull();
    }
  );

  test('foreground restoration cannot overwrite a newer profile revision', async () => {
    const h = await mount(account);

    let resolveRestore;

    authApi.me.mockImplementationOnce(() =>
      new Promise(resolve => {
        resolveRestore = resolve;
      })
    );

    const callback = AppState.addEventListener
      .mock.calls
      .filter(call => call[0] === 'change')
      .at(-1)[1];

    await act(async () => {
      callback('active');
    });

    expect(typeof resolveRestore)
      .toBe('function');

    const updated = {
      ...account,
      fullName: 'Newer Synthetic Profile',
    };

    authApi.updateProfile.mockResolvedValueOnce(
      updated
    );

    await invoke(() =>
      h.result.current.updateAccountProfile({
        fullName: updated.fullName,
      })
    );

    expect(h.result.current.user)
      .toEqual(updated);

    await act(async () => {
      resolveRestore({
        ...account,
        fullName: 'Obsolete Profile',
      });
    });

    expect(h.result.current.user)
      .toEqual(updated);
  });

});



// TED_BATCH11_SESSION

describe('TED Batch11 session restoration boundary', () => {

  test('foreground restoration stops after generation changes during token retrieval', async () => {
    const h = await mount(account);

    authApi.me.mockClear();

    tokens.getValidAccessToken
      .mockImplementationOnce(async () => {
        ++epoch;
        return 'obsolete-access-token';
      });

    const callback = AppState.addEventListener
      .mock.calls
      .filter(call => call[0] === 'change')
      .at(-1)[1];

    await act(async () => {
      callback('active');
    });

    expect(authApi.me)
      .not.toHaveBeenCalled();

    expect(h.result.current.user)
      .toEqual(account);

    expect(tokens.clearSessionTokens)
      .not.toHaveBeenCalled();
  });

});


// TED_BATCH12R_PROFILE_COMMIT

test('TED Batch12R profile commit never replaces a different owner or epoch', () => {

  const { commitProfileIfCurrent } = require(
    '../src/contexts/SessionContext'
  );

  const next = {
    ...account,
    fullName: 'Updated Synthetic Account'
  };

  const other = {
    ...account,
    id: 'other-owner'
  };

  expect(commitProfileIfCurrent(
    account, next, account.id, 1, 1
  )).toBe(next);

  expect(commitProfileIfCurrent(
    account, next, account.id, 1, 2
  )).toBe(account);

  expect(commitProfileIfCurrent(
    other, next, account.id, 1, 1
  )).toBe(other);

  expect(commitProfileIfCurrent(
    null, next, account.id, 1, 1
  )).toBeNull();
});



// TED_BATCH13_SESSION

test('TED Batch13 committed replacement rejects an intervening invalidation', async () => {

  const h = await mount(account);

  let finish;

  tokens.establishSession.mockImplementationOnce(
    (_value, expected, guard) =>
      new Promise(resolve => {

        finish = () => {
          guard();

          expect(expected).toBe(epoch);

          const committedEpoch = ++epoch;

          resolve({
            epoch: committedEpoch,
            expiry: Date.now() + 3600000
          });

          queueMicrotask(() => {
            ++epoch;
            listener?.(epoch);
          });
        };
      })
  );

  let result;

  await act(async () => {
    const operation = h.result.current.replaceSession(credentials);

    result = operation.then(
      () => null,
      error => error
    );
  });

  expect(typeof finish).toBe('function');

  await act(async () => {
    finish();
    await result;
  });

  expect(await result).toEqual(
    expect.objectContaining({
      message: 'Session changed.'
    })
  );

  expect(h.result.current.user).toBeNull();

  expect(h.result.current.isAuthenticated).toBe(false);
});
