/* global jest, describe, test, expect, beforeEach, afterEach */

const SESSION = 'ted_session_v1';

let storage;
let secure;
let api;
let fetchDescriptor;

function deferred() {
  let resolve;
  let reject;

  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });

  return { promise, resolve, reject };
}

function credentials(name = 'synthetic', overrides = {}) {
  return {
    accessToken: `${name}-access`,
    refreshToken: `${name}-refresh`,
    expiresIn: 3600,
    ...overrides,
  };
}

function establish(name = 'synthetic', overrides = {}) {
  return api.establishSession(
    credentials(name, overrides),
    api.sessionGeneration(),
    () => {}
  );
}

function persisted() {
  return JSON.parse(storage.get(SESSION));
}

function successfulRefresh(name) {
  return {
    ok: true,
    status: 200,
    json: async () => credentials(name),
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

  fetchDescriptor =
    Object.getOwnPropertyDescriptor(global, 'fetch');

  Object.defineProperty(global, 'fetch', {
    configurable: true,
    writable: true,
    value: jest.fn(),
  });

  jest.doMock('expo-secure-store', () => secure);

  jest.isolateModules(() => {
    api = require('../src/services/sessionTokens');
  });
});

afterEach(() => {
  jest.dontMock('expo-secure-store');
  jest.useRealTimers();

  if (fetchDescriptor) {
    Object.defineProperty(
      global, 'fetch', fetchDescriptor
    );
  } else {
    delete global.fetch;
  }
});

describe('TED Batch08 token security', () => {

  // createRecord: a finite expiresIn may overflow
  // when converted into milliseconds.

  test('rejects expiry overflow before writing credentials', () => {
    expect(() => establish('invalid-expiry', {
      expiresIn: Number.MAX_VALUE,
    })).toThrow('Invalid session record.');

    expect(secure.setItemAsync)
      .not.toHaveBeenCalled();

    expect(storage.has(SESSION)).toBe(false);
  });

  // Configuration failure must not initiate a request.

  test('refresh fails safely without an API base URL', async () => {
    const previous = process.env.EXPO_PUBLIC_API_URL;

    try {
      delete process.env.EXPO_PUBLIC_API_URL;

      let unconfigured;

      jest.isolateModules(() => {
        unconfigured = require(
          '../src/services/sessionTokens'
        );
      });

      await expect(
        unconfigured.refreshAccessToken()
      ).rejects.toThrow(
        'EXPO_PUBLIC_API_URL is not configured.'
      );

      expect(global.fetch).not.toHaveBeenCalled();

      expect(secure.getItemAsync)
        .not.toHaveBeenCalled();

    } finally {
      if (previous === undefined) {
        delete process.env.EXPO_PUBLIC_API_URL;
      } else {
        process.env.EXPO_PUBLIC_API_URL = previous;
      }
    }
  });

  // A store request during logout must fail.

  test('cannot store new credentials during termination', async () => {
    await establish('original');

    const original = storage.get(SESSION);

    api.beginSessionTermination();

    await expect(
      api.storeSession(credentials('replacement'))
    ).rejects.toThrow('Session changed.');

    expect(storage.get(SESSION)).toBe(original);

    await expect(api.storedAccessToken())
      .resolves.toBeNull();

    await api.clearSessionTokens();

    expect(persisted().signedOut).toBe(true);
  });

  // Session changes before a serialized read begins.

  test('queued credential read is cancelled by logout', async () => {
    await establish('original');

    secure.getItemAsync.mockClear();

    const pendingRead = api.storedAccessToken();

    const logout = api.clearSessionTokens();

    await expect(pendingRead).resolves.toBeNull();

    await logout;

    expect(secure.getItemAsync)
      .not.toHaveBeenCalled();

    expect(persisted().signedOut).toBe(true);
  });

  // Session changes while SecureStore is reading.

  test('late SecureStore response cannot restore a terminated session', async () => {
    await establish('original');

    const started = deferred();
    const release = deferred();

    const oldRecord = storage.get(SESSION);

    secure.getItemAsync.mockImplementationOnce(
      async key => {
        expect(key).toBe(SESSION);
        started.resolve();

        await release.promise;

        return oldRecord;
      }
    );

    const read = api.getValidAccessToken();

    await started.promise;

    const logout = api.clearSessionTokens();

    release.resolve();

    await expect(read).resolves.toBeNull();

    await logout;

    expect(persisted().signedOut).toBe(true);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  // An establishment queued before termination
  // must not overwrite the signed-out tombstone.

  test('obsolete session establishment cannot commit credentials', async () => {
    const login = establish('obsolete');

    const rejection = expect(login)
      .rejects.toThrow('Session changed.');

    const logout = api.clearSessionTokens();

    await rejection;
    await logout;

    expect(persisted()).toEqual({
      version: 1,
      signedOut: true,
    });

    await expect(api.getValidAccessToken())
      .resolves.toBeNull();
  });

  test('concurrent logout operations preserve the newest generation', async () => {
    await establish('original');

    const before = api.sessionGeneration();

    const listener = jest.fn();

    const unsubscribe =
      api.subscribeSessionInvalidation(listener);

    try {
      const first = api.clearSessionTokens();

      const second = api.clearSessionTokens();

      await Promise.all([first, second]);

      expect(api.sessionGeneration())
        .toBe(before + 2);

      expect(listener).toHaveBeenNthCalledWith(
        1, before + 1
      );

      expect(listener).toHaveBeenNthCalledWith(
        2, before + 2
      );

      expect(persisted().signedOut).toBe(true);

      await expect(api.storedAccessToken())
        .resolves.toBeNull();

    } finally {
      unsubscribe();
    }
  });

  // The older cleanup fails twice, but a newer
  // queued cleanup must still complete.

  test('obsolete cleanup failure cannot block a newer successful cleanup', async () => {
    await establish('original');

    for (let i = 0; i < 6; i++) {
      secure.deleteItemAsync.mockRejectedValueOnce(
        Error('Temporary storage failure')
      );
    }

    const first = api.clearSessionTokens();

    const rejection = expect(first)
      .rejects.toThrow('Local session cleanup failed');

    const second = api.clearSessionTokens();

    await rejection;
    await second;

    expect(persisted().signedOut).toBe(true);

    await expect(establish('replacement'))
      .resolves.toEqual(
        expect.objectContaining({
          epoch: api.sessionGeneration(),
          expiry: expect.any(Number),
        })
      );

    await expect(api.getValidAccessToken())
      .resolves.toBe('replacement-access');
  });

  // A session write starts but logout occurs
  // before SecureStore finishes writing it.

  test('late credential write cannot resurrect a logged-out account', async () => {
    await establish('original');

    const started = deferred();
    const release = deferred();

    secure.setItemAsync.mockImplementationOnce(
      async (key, value) => {
        started.resolve();

        await release.promise;

        storage.set(key, value);
      }
    );

    const pending = api.storeSession(
      credentials('obsolete')
    );

    const rejection = expect(pending)
      .rejects.toThrow('Session changed.');

    await started.promise;

    const logout = api.clearSessionTokens();

    release.resolve();

    await rejection;
    await logout;

    expect(persisted().signedOut).toBe(true);

    await expect(api.storedRefreshToken())
      .resolves.toBeNull();
  });

  // The old refresh must not clear the newer
  // refresh request's shared promise.

  test('obsolete refresh completion cannot release a replacement refresh lock', async () => {
    await establish('original');

    const oldStarted = deferred();
    const oldResponse = deferred();

    const newStarted = deferred();
    const newResponse = deferred();

    global.fetch
      .mockImplementationOnce(async () => {
        oldStarted.resolve();
        return oldResponse.promise;
      })
      .mockImplementationOnce(async () => {
        newStarted.resolve();
        return newResponse.promise;
      });

    const oldRefresh = api.refreshAccessToken();

    const oldRejection = expect(oldRefresh)
      .rejects.toThrow('Session changed.');

    await oldStarted.promise;

    await establish('replacement');

    const currentRefresh = api.refreshAccessToken();

    await newStarted.promise;

    oldResponse.resolve(
      successfulRefresh('obsolete')
    );

    await oldRejection;

    const joinedRefresh = api.refreshAccessToken();

    newResponse.resolve(
      successfulRefresh('replacement-renewed')
    );

    await expect(
      Promise.all([currentRefresh, joinedRefresh])
    ).resolves.toEqual([
      'replacement-renewed-access',
      'replacement-renewed-access',
    ]);

    expect(global.fetch).toHaveBeenCalledTimes(2);

    expect(persisted().accessToken)
      .toBe('replacement-renewed-access');

    expect(persisted().refreshToken)
      .toBe('replacement-renewed-refresh');
  });

});

// TED_BATCH12R_TOKEN

test('TED Batch12R store during logout cannot restore credentials', async () => {
  await establish('original');

  const started = deferred();
  const release = deferred();

  secure.setItemAsync.mockImplementationOnce(
    async (key, value) => {
      started.resolve();
      await release.promise;
      storage.set(key, value);
    }
  );

  const logout = api.clearSessionTokens();

  await started.promise;

  const write = api.storeSession(
    credentials('obsolete')
  );

  const result = write.then(
    () => null,
    error => error
  );

  release.resolve();

  await logout;

  expect(await result).toEqual(
    expect.objectContaining({
      message: 'Session changed.'
    })
  );

  expect(persisted()).toEqual({
    version: 1,
    signedOut: true
  });

  await expect(api.getValidAccessToken())
    .resolves.toBeNull();
});
