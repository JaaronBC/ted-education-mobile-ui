/* global jest, describe, test, expect, beforeEach, afterEach */

jest.mock('../src/services/sessionTokens', () => ({
  sessionGeneration: jest.fn(),
  storedAccessToken: jest.fn(),
  getValidAccessToken: jest.fn(),
  refreshAccessToken: jest.fn(),
}));

const sessions = require('../src/services/sessionTokens');
const { Platform } = require('react-native');

const {
  apiRequest,
  ApiError,
  SessionChangedError,
} = require('../src/services/apiClient');

const originalFetch = global.fetch;

function response(status, value, raw = false) {
  return {
    status,
    ok: status >= 200 && status < 300,
    text: async () => raw ? value : JSON.stringify(value),
  };
}

beforeEach(() => {
  global.fetch = jest.fn();

  sessions.sessionGeneration.mockReset().mockReturnValue(1);

  sessions.storedAccessToken.mockReset()
    .mockResolvedValue('access');

  sessions.getValidAccessToken.mockReset()
    .mockResolvedValue('access');

  sessions.refreshAccessToken.mockReset()
    .mockResolvedValue('renewed');
});

afterEach(() => {
  global.fetch = originalFetch;
  jest.useRealTimers();
});

describe('HTTP request behavior', () => {
  test('omits the platform header on unrecognized platforms', async () => {
    const originalPlatform = Platform.OS;
    Platform.OS = 'synthetic-platform';
    global.fetch.mockResolvedValue(response(200, { ok: true }));

    try {
      await apiRequest('/health', { token: 'access' });
      expect(global.fetch.mock.calls[0][1].headers)
        .not.toHaveProperty('X-TED-Platform');
    } finally {
      Platform.OS = originalPlatform;
    }
  });

  test('reports a missing API base URL before making a request', async () => {
    const configuredUrl = process.env.EXPO_PUBLIC_API_URL;
    delete process.env.EXPO_PUBLIC_API_URL;

    let unconfiguredClient;
    jest.isolateModules(() => {
      unconfiguredClient = require('../src/services/apiClient');
    });

    await expect(unconfiguredClient.apiRequest('/health'))
      .rejects.toThrow('EXPO_PUBLIC_API_URL is not configured.');

    process.env.EXPO_PUBLIC_API_URL = configuredUrl;
  });

  test('sends an unauthenticated GET', async () => {
    global.fetch.mockResolvedValue(
      response(200, { ok: true })
    );

    await expect(apiRequest('/health'))
      .resolves.toEqual({ ok: true });

    expect(global.fetch).toHaveBeenCalledWith(
      'https://example.invalid/api/v1/health',
      expect.objectContaining({
        method: 'GET',
        headers: { Accept: 'application/json' },
      })
    );
  });

  test('sends an authenticated JSON request', async () => {
    global.fetch.mockResolvedValue(
      response(200, { updated: true })
    );

    await apiRequest('/auth/profile', {
      method: 'PATCH',
      token: 'access',
      body: { fullName: 'Test User' },
    });

    expect(global.fetch).toHaveBeenCalledWith(
      'https://example.invalid/api/v1/auth/profile',
      expect.objectContaining({
        method: 'PATCH',
        body: '{"fullName":"Test User"}',
        headers: expect.objectContaining({
          Accept: 'application/json',
          Authorization: 'Bearer access',
          'Content-Type': 'application/json',
        }),
      })
    );
  });

  test('preserves the supplied token when refresh returns no token',
    async () => {
      sessions.getValidAccessToken.mockResolvedValue(null);

      global.fetch.mockResolvedValue(response(200, {}));

      await apiRequest('/auth/me', { token: 'access' });

      expect(global.fetch.mock.calls[0][1].headers.Authorization)
        .toBe('Bearer access');
    }
  );

  test('returns null for empty responses', async () => {
    global.fetch.mockResolvedValue(response(204, '', true));

    await expect(apiRequest('/health')).resolves.toBeNull();
  });

  test('preserves non-JSON response text', async () => {
    global.fetch.mockResolvedValue(
      response(200, 'plain text', true)
    );

    await expect(apiRequest('/health'))
      .resolves.toBe('plain text');
  });

  test('rejects malformed API paths before sending', async () => {
    await expect(apiRequest('invalid'))
      .rejects.toThrow('API paths must start with /.');

    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('refreshes a 401 and retries only once', async () => {
    global.fetch
      .mockResolvedValueOnce(response(401, {}))
      .mockResolvedValueOnce(response(200, { ok: true }));

    await expect(
      apiRequest('/auth/me', { token: 'access' })
    ).resolves.toEqual({ ok: true });

    expect(sessions.refreshAccessToken)
      .toHaveBeenCalledTimes(1);

    expect(global.fetch).toHaveBeenCalledTimes(2);

    expect(global.fetch.mock.calls[1][1].headers.Authorization)
      .toBe('Bearer renewed');
  });

  test.each(['/auth/logout', '/auth/logout-all', '/auth/refresh'])(
    'does not retry a 401 from %s',
    async endpoint => {
      global.fetch.mockResolvedValue(
        response(401, { message: 'Unauthorized' })
      );

      await expect(
        apiRequest(endpoint, { token: 'access' })
      ).rejects.toMatchObject({ status: 401 });

      expect(sessions.refreshAccessToken)
        .not.toHaveBeenCalled();
    }
  );

  test('does not refresh a different access token', async () => {
    global.fetch.mockResolvedValue(response(401, {}));

    await expect(
      apiRequest('/auth/me', { token: 'other' })
    ).rejects.toBeInstanceOf(ApiError);

    expect(sessions.refreshAccessToken)
      .not.toHaveBeenCalled();
  });
});

describe('HTTP errors and cancellation', () => {
  test.each([
    [{ message: 'Invalid input' }, 'Invalid input'],
    [{ message: ['First', 42, 'Second'] }, 'First; Second'],
    [{ message: [] }, 'Request failed (HTTP 400).'],
    [{ message: 123 }, 'Request failed (HTTP 400).'],
    [{}, 'Request failed (HTTP 400).'],
    [null, 'Request failed (HTTP 400).'],
  ])('normalizes error body %j', async (body, message) => {
    global.fetch.mockResolvedValue(response(400, body));

    await expect(apiRequest('/health')).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      message,
    });
  });

  test('reports network failures', async () => {
    global.fetch.mockRejectedValue(Error('network offline'));

    await expect(apiRequest('/health'))
      .rejects.toThrow('Unable to connect to the API.');
  });

  test('rejects a response after the session changes', async () => {
    global.fetch.mockImplementation(async () => {
      sessions.sessionGeneration.mockReturnValue(2);
      return response(200, { private: true });
    });

    await expect(
      apiRequest('/auth/me', { token: 'access' })
    ).rejects.toBeInstanceOf(SessionChangedError);
  });

  test('rejects a response body after the session changes',
    async () => {
      global.fetch.mockResolvedValue({
        status: 200,
        ok: true,
        text: async () => {
          sessions.sessionGeneration.mockReturnValue(2);
          return '{"private":true}';
        },
      });

      await expect(
        apiRequest('/auth/me', { token: 'access' })
      ).rejects.toBeInstanceOf(SessionChangedError);
    }
  );

  test('aborts requests that exceed the timeout', async () => {
    jest.useFakeTimers();

    global.fetch.mockImplementation(
      (_url, options) => new Promise((_resolve, reject) => {
        options.signal.addEventListener(
          'abort',
          () => reject(Error('Aborted')),
          { once: true }
        );
      })
    );

    const result = apiRequest('/health');

    const assertion = expect(result)
      .rejects.toThrow('Request timed out.');

    await jest.advanceTimersByTimeAsync(12000);

    await assertion;
  });
});
