/* global jest, test, expect, beforeEach, afterEach */

const KEY = 'ted_session_v1';

let storage;
let secure;
let api;
let previousFetch;

function credentials(overrides = {}) {
  return {
    accessToken: 'synthetic-access',
    refreshToken: 'synthetic-refresh',
    expiresIn: 3600,
    ...overrides,
  };
}

beforeEach(() => {
  storage = new Map();

  secure = {
    getItemAsync: jest.fn(async key =>
      storage.get(key) ?? null
    ),

    setItemAsync: jest.fn(async (key, value) => {
      storage.set(key, value);
    }),

    deleteItemAsync: jest.fn(async key => {
      storage.delete(key);
    }),
  };

  jest.doMock('expo-secure-store', () => secure);

  jest.isolateModules(() => {
    api = require('../src/services/sessionTokens');
  });

  previousFetch = Object.getOwnPropertyDescriptor(global, 'fetch');

  Object.defineProperty(global, 'fetch', {
    value: jest.fn(),
    configurable: true,
    writable: true,
  });
});

afterEach(() => {
  jest.dontMock('expo-secure-store');
  jest.useRealTimers();

  if (previousFetch) {
    Object.defineProperty(global, 'fetch', previousFetch);
  }
});

async function establish(overrides = {}) {
  return api.establishSession(
    credentials(overrides),
    api.sessionGeneration(),
    () => {}
  );
}

test.each([
  'invalid-json',
  'null',
  '1',
  '{}',
  '{"version":2}',
  '{"version":1,"accessToken":"","refreshToken":"r","expiresAt":1}',
  '{"version":1,"accessToken":"a","refreshToken":"","expiresAt":1}',
  '{"version":1,"accessToken":"a","refreshToken":"r","expiresAt":0}',
  '{"version":1,"accessToken":"a","refreshToken":"r","expiresAt":"invalid"}',
])('rejects malformed persisted credentials: %s',
  async raw => {
    storage.set(KEY, raw);

    await expect(api.storedAccessToken()).resolves.toBeNull();
    await expect(api.storedRefreshToken()).resolves.toBeNull();
    await expect(api.storedAccessExpiry()).resolves.toBe(0);

    expect(global.fetch).not.toHaveBeenCalled();
  }
);

test.each([
  ['object access token', { accessToken: { value: 'bad' } }],
  ['object refresh token', { refreshToken: { value: 'bad' } }],
  ['overflowing expiry', { expiresIn: Number.MAX_VALUE }],
])('rejects structurally invalid new session records: %s', async (_label, overrides) => {
  await expect(api.storeSession(credentials(overrides)))
    .rejects.toThrow('Invalid session record.');
  expect(JSON.parse(storage.get(KEY))).toMatchObject({ signedOut: true });
});

test('token refresh requires a configured API base URL', async () => {
  const configuredUrl = process.env.EXPO_PUBLIC_API_URL;
  delete process.env.EXPO_PUBLIC_API_URL;

  let unconfiguredApi;
  try {
    jest.isolateModules(() => {
      unconfiguredApi = require('../src/services/sessionTokens');
    });
  } finally {
    process.env.EXPO_PUBLIC_API_URL = configuredUrl;
  }

  await expect(unconfiguredApi.refreshAccessToken())
    .rejects.toThrow('EXPO_PUBLIC_API_URL is not configured.');
});

test('migrates valid legacy credentials into the versioned record',
  async () => {
    const expiry = Date.now() + 3600000;

    storage.set('ted_access_token', 'legacy-access');
    storage.set('ted_refresh_token', 'legacy-refresh');
    storage.set('ted_access_token_expires_at', String(expiry));

    await expect(api.storedAccessToken())
      .resolves.toBe('legacy-access');

    expect(JSON.parse(storage.get(KEY))).toEqual({
      version: 1,
      accessToken: 'legacy-access',
      refreshToken: 'legacy-refresh',
      expiresAt: expiry,
    });

    expect(storage.has('ted_access_token')).toBe(false);
    expect(storage.has('ted_refresh_token')).toBe(false);
    expect(storage.has('ted_access_token_expires_at')).toBe(false);
  }
);

test('invalid legacy credentials become a signed-out tombstone',
  async () => {
    storage.set('ted_access_token', 'incomplete');

    await expect(api.storedAccessToken()).resolves.toBeNull();

    expect(JSON.parse(storage.get(KEY))).toEqual({
      version: 1,
      signedOut: true,
    });

    expect(storage.has('ted_access_token')).toBe(false);
  }
);

test('legacy migration remains usable after cleanup failure',
  async () => {
    storage.set('ted_access_token', 'legacy-access');
    storage.set('ted_refresh_token', 'legacy-refresh');

    storage.set(
      'ted_access_token_expires_at',
      String(Date.now() + 3600000)
    );

    secure.deleteItemAsync.mockRejectedValueOnce(
      Error('cleanup failure')
    );

    await expect(api.storedAccessToken())
      .resolves.toBe('legacy-access');

    expect(JSON.parse(storage.get(KEY)).version).toBe(1);
  }
);

test.each([
  { accessToken: '' },
  { refreshToken: '' },
  { expiresIn: 0 },
  { expiresIn: -1 },
  { expiresIn: Infinity },
  { expiresIn: NaN },
])('refuses incomplete new sessions: %j', overrides => {
  expect(() => api.establishSession(
    credentials(overrides),
    api.sessionGeneration(),
    () => {}
  )).toThrow('Incomplete login session');

  expect(storage.has(KEY)).toBe(false);
});

test('rejects an old expected session generation', () => {
  expect(() => api.establishSession(
    credentials(),
    api.sessionGeneration() + 1,
    () => {}
  )).toThrow('Session changed');
});

test('termination prevents credential retrieval and replacement',
  async () => {
    await establish();

    api.beginSessionTermination();

    await expect(api.storedAccessToken()).resolves.toBeNull();
    await expect(api.getValidAccessToken()).resolves.toBeNull();

    await expect(api.refreshAccessToken())
      .rejects.toThrow('Session is signing out');

    expect(() => api.establishSession(
      credentials(),
      api.sessionGeneration(),
      () => {}
    )).toThrow('Session cleanup is in progress');
  }
);

test('token getters return the persisted session values',
  async () => {
    const session = await establish();

    await expect(api.storedRefreshToken())
      .resolves.toBe('synthetic-refresh');

    await expect(api.storedAccessExpiry())
      .resolves.toBe(session.expiry);

    await expect(api.getValidAccessToken())
      .resolves.toBe('synthetic-access');

    expect(global.fetch).not.toHaveBeenCalled();
  }
);

test('signed-out session cannot refresh', async () => {
  await expect(api.refreshAccessToken())
    .rejects.toThrow('Sign in again');

  expect(global.fetch).not.toHaveBeenCalled();
});

test('unauthorized refresh revokes local credentials',
  async () => {
    await establish();

    global.fetch.mockResolvedValue({
      status: 401,
      ok: false,
    });

    await expect(api.refreshAccessToken())
      .rejects.toThrow('Session expired');

    expect(JSON.parse(storage.get(KEY)).signedOut).toBe(true);

    await expect(api.storedAccessToken()).resolves.toBeNull();
  }
);

test('temporary refresh failure preserves the current session',
  async () => {
    await establish();

    global.fetch.mockResolvedValue({
      status: 503,
      ok: false,
    });

    await expect(api.refreshAccessToken())
      .rejects.toThrow('Unable to refresh session');

    await expect(api.storedAccessToken())
      .resolves.toBe('synthetic-access');
  }
);

test('sign-out invalidates a refresh response already in flight', async () => {
  await establish();

  let finishFetch;
  global.fetch.mockImplementation(() => new Promise(resolve => {
    finishFetch = resolve;
  }));

  const refresh = api.refreshAccessToken();

  for (let attempt = 0; attempt < 10 && !finishFetch; attempt++) {
    await Promise.resolve();
  }

  expect(finishFetch).toBeDefined();

  await api.clearSessionTokens();

  finishFetch({
    status: 200,
    ok: true,
    json: async () => credentials({
      accessToken: 'stale-access',
      refreshToken: 'stale-refresh',
    }),
  });

  await expect(refresh).rejects.toThrow('Session changed.');
  await expect(api.storedAccessToken()).resolves.toBeNull();
  expect(JSON.parse(storage.get(KEY))).toMatchObject({ signedOut: true });
});

test('near-expiration credentials are refreshed', async () => {
  await establish({ expiresIn: 30 });

  global.fetch.mockResolvedValue({
    status: 200,
    ok: true,
    json: async () => credentials({
      accessToken: 'renewed-access',
      refreshToken: 'renewed-refresh',
    }),
  });

  await expect(api.getValidAccessToken())
    .resolves.toBe('renewed-access');

  await expect(api.storedRefreshToken())
    .resolves.toBe('renewed-refresh');

  expect(global.fetch).toHaveBeenCalledTimes(1);
});

test('logout notifies active listeners and permits unsubscribe',
  async () => {
    const callback = jest.fn();

    const unsubscribe =
      api.subscribeSessionInvalidation(callback);

    await api.clearSessionTokens();

    expect(callback)
      .toHaveBeenCalledWith(api.sessionGeneration());

    unsubscribe();

    await api.clearSessionTokens();

    expect(callback).toHaveBeenCalledTimes(1);
  }
);

test('one failing invalidation listener cannot block cleanup',
  async () => {
    api.subscribeSessionInvalidation(() => {
      throw Error('listener failed');
    });

    const other = jest.fn();

    api.subscribeSessionInvalidation(other);

    await api.clearSessionTokens();

    expect(other).toHaveBeenCalledTimes(1);
    expect(JSON.parse(storage.get(KEY)).signedOut).toBe(true);
  }
);

test('logout falls back to deleting the current record',
  async () => {
    await establish();

    secure.setItemAsync.mockRejectedValueOnce(
      Error('tombstone write failure')
    );

    await api.clearSessionTokens();

    expect(storage.has(KEY)).toBe(false);

    await expect(api.storedAccessToken()).resolves.toBeNull();
  }
);

test('transient logout cleanup failure is retried',
  async () => {
    await establish();

    secure.deleteItemAsync.mockRejectedValueOnce(
      Error('transient cleanup failure')
    );

    await expect(api.clearSessionTokens()).resolves.toBeUndefined();

    expect(JSON.parse(storage.get(KEY)).signedOut).toBe(true);
  }
);

test('permanent logout cleanup failure blocks token reads',
  async () => {
    await establish();

    secure.deleteItemAsync.mockRejectedValue(
      Error('permanent cleanup failure')
    );

    await expect(api.clearSessionTokens())
      .rejects.toThrow('Local session cleanup failed');

    await expect(api.getValidAccessToken()).resolves.toBeNull();

    expect(global.fetch).not.toHaveBeenCalled();
  }
);

test('failed credential write invalidates the local session',
  async () => {
    await establish();

    const listener = jest.fn();

    api.subscribeSessionInvalidation(listener);

    secure.setItemAsync.mockRejectedValueOnce(
      Error('credential write failed')
    );

    await expect(api.storeSession(credentials()))
      .rejects.toThrow('credential write failed');

    expect(listener).toHaveBeenCalledTimes(1);

    await expect(api.storedAccessToken()).resolves.toBeNull();
  }
);

test('refresh timeout aborts the network request', async () => {
  await establish();

  jest.useFakeTimers();

  global.fetch.mockImplementation(
    (_url, options) => new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => {
        reject(Error('request aborted'));
      }, { once: true });
    })
  );

  const pending = api.refreshAccessToken();

  const assertion = expect(pending)
    .rejects.toThrow('request aborted');

  await jest.advanceTimersByTimeAsync(12000);

  await assertion;

  expect(global.fetch).toHaveBeenCalledTimes(1);
});
