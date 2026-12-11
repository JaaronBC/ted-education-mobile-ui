/* global jest, describe, test, expect, beforeEach, afterEach */


jest.mock('expo-file-system', () => ({
  File: jest.fn(),
}));

jest.mock('../src/services/sessionTokens', () => ({
  sessionGeneration: jest.fn(),
}));

jest.mock('../src/services/apiClient', () => ({
  apiRequest: jest.fn(),

  SessionChangedError: class SessionChangedError extends Error {
    constructor() {
      super('Session changed.');
      this.name = 'SessionChangedError';
    }
  },
}));

const { File } = require('expo-file-system');

const {
  sessionGeneration,
} = require('../src/services/sessionTokens');

const {
  apiRequest,
  SessionChangedError,
} = require('../src/services/apiClient');

const {
  avatarApi,
} = require('../src/features/profile/api/avatarApi');

const originalFetch = global.fetch;
const originalFormData = global.FormData;

const photo = 'file:///test/avatar.jpg';

const file = {
  exists: true,
  size: 1024,
};

const signedUrl = 'https://example.invalid/avatar.jpg';

let append;

beforeEach(() => {
  append = jest.fn();

  global.FormData = jest.fn(() => ({ append }));

  global.fetch = jest.fn();

  File.mockReset().mockImplementation(() => file);

  sessionGeneration.mockReset().mockReturnValue(1);

  apiRequest.mockReset();
});

afterEach(() => {
  global.fetch = originalFetch;
  global.FormData = originalFormData;
});

function response(status, data) {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => data,
  };
}

describe('Avatar endpoint contracts', () => {
  test('reports a missing API base URL for uploads', async () => {
    const configuredUrl = process.env.EXPO_PUBLIC_API_URL;
    delete process.env.EXPO_PUBLIC_API_URL;

    let unconfiguredAvatarApi;
    jest.isolateModules(() => {
      unconfiguredAvatarApi = require('../src/features/profile/api/avatarApi').avatarApi;
    });

    await expect(unconfiguredAvatarApi.upload('access', photo))
      .rejects.toThrow('EXPO_PUBLIC_API_URL is missing.');

    process.env.EXPO_PUBLIC_API_URL = configuredUrl;
  });

  test('loads avatar', async () => {
    apiRequest.mockResolvedValue({ url: signedUrl });

    await expect(avatarApi.get('access'))
      .resolves.toEqual({ url: signedUrl });

    expect(apiRequest).toHaveBeenCalledWith(
      '/auth/avatar',
      { token: 'access' }
    );
  });

  test('removes avatar', async () => {
    apiRequest.mockResolvedValue({ url: null });

    await expect(avatarApi.remove('access'))
      .resolves.toEqual({ url: null });

    expect(apiRequest).toHaveBeenCalledWith(
      '/auth/avatar',
      { method: 'DELETE', token: 'access' }
    );
  });

  test('uploads an Expo File rather than a fake Blob', async () => {
    global.fetch.mockResolvedValue(
      response(200, { url: signedUrl })
    );

    await expect(
      avatarApi.upload('access', photo)
    ).resolves.toEqual({ url: signedUrl });

    expect(File).toHaveBeenCalledWith(photo);

    expect(append).toHaveBeenCalledWith('file', file);

    expect(global.fetch).toHaveBeenCalledWith(
      'https://example.invalid/api/v1/auth/avatar',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: 'Bearer access',
          Accept: 'application/json',
        },
      })
    );
  });

  test.each(['image/png', 'image/webp'])(
    'accepts supported image format %s',
    async mimeType => {
      global.fetch.mockResolvedValue(
        response(200, { url: signedUrl })
      );

      await expect(
        avatarApi.upload('access', photo, mimeType)
      ).resolves.toEqual({ url: signedUrl });

      expect(File).toHaveBeenCalledWith(photo);
    }
  );

  test('rejects a missing access token', async () => {
    await expect(
      avatarApi.upload('', photo)
    ).rejects.toThrow('Sign in again.');

    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('rejects unsupported image types', async () => {
    await expect(
      avatarApi.upload('access', photo, 'image/gif')
    ).rejects.toThrow('JPEG');

    expect(global.fetch).not.toHaveBeenCalled();
  });

  test.each([
    { exists: false, size: 1024 },
    { exists: true, size: 0 },
  ])('rejects unreadable local files: %j', async invalid => {
    File.mockImplementation(() => invalid);

    await expect(
      avatarApi.upload('access', photo)
    ).rejects.toThrow('Unable to read selected photo.');

    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('rejects files exceeding three megabytes', async () => {
    File.mockImplementation(() => ({
      exists: true,
      size: 3 * 1024 * 1024 + 1,
    }));

    await expect(
      avatarApi.upload('access', photo)
    ).rejects.toThrow('Photo exceeds 3 MB.');

    expect(global.fetch).not.toHaveBeenCalled();
  });

  test.each([
    [{ error: { message: 'Storage unavailable' } },
      'Storage unavailable'],

    [{ message: 'Permission denied' },
      'Permission denied'],

    [{}, 'Upload failed: HTTP 503'],
  ])('reports backend upload errors: %j',
    async (body, message) => {
      global.fetch.mockResolvedValue(response(503, body));

      await expect(
        avatarApi.upload('access', photo)
      ).rejects.toThrow(message);
    }
  );

  test.each([null, {}, { url: null }, { url: 123 }])(
    'rejects invalid upload responses: %j',
    async body => {
      global.fetch.mockResolvedValue(response(200, body));

      await expect(
        avatarApi.upload('access', photo)
      ).rejects.toThrow('Invalid avatar response.');
    }
  );

  test('rejects an upload after the session changes', async () => {
    global.fetch.mockImplementation(async () => {
      sessionGeneration.mockReturnValue(2);

      return response(200, { url: signedUrl });
    });

    await expect(
      avatarApi.upload('access', photo)
    ).rejects.toBeInstanceOf(SessionChangedError);
  });
});


// TED FINAL AVATAR EDGES

describe('Additional avatar transport contracts', () => {
  test.each([
    ['image/jpeg', 'jpg'],
    ['image/png', 'png'],
    ['image/webp', 'webp'],
  ])('web uploads preserve file extension for %s', async (mime, ext) => {
    const { Platform } = require('react-native');
    const oldPlatform = Platform.OS;

    try {
      Platform.OS = 'web';

      const blob = { size: 1024, type: mime };

      global.fetch
        .mockResolvedValueOnce({
          ok: true,
          blob: async () => blob,
        })
        .mockResolvedValueOnce(
          response(200, { url: signedUrl })
        );

      await expect(
        avatarApi.upload('access', photo, mime)
      ).resolves.toEqual({ url: signedUrl });

      expect(append).toHaveBeenCalledWith(
        'file', blob, 'avatar.' + ext
      );

      expect(File).not.toHaveBeenCalled();
    } finally {
      Platform.OS = oldPlatform;
    }
  });

  test('web upload rejects an unreadable local photo', async () => {
    const { Platform } = require('react-native');
    const oldPlatform = Platform.OS;

    try {
      Platform.OS = 'web';

      global.fetch.mockResolvedValueOnce({ ok: false });

      await expect(
        avatarApi.upload('access', photo)
      ).rejects.toThrow('Unable to read selected photo.');

      expect(global.fetch).toHaveBeenCalledTimes(1);
    } finally {
      Platform.OS = oldPlatform;
    }
  });

  test('web upload rejects oversized files', async () => {
    const { Platform } = require('react-native');
    const oldPlatform = Platform.OS;

    try {
      Platform.OS = 'web';

      global.fetch.mockResolvedValueOnce({
        ok: true,
        blob: async () => ({ size: 3145729 }),
      });

      await expect(
        avatarApi.upload('access', photo)
      ).rejects.toThrow('Photo exceeds 3 MB.');

      expect(global.fetch).toHaveBeenCalledTimes(1);
    } finally {
      Platform.OS = oldPlatform;
    }
  });

  test('rejects malformed JSON from the upload endpoint', async () => {
    global.fetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError('Invalid JSON');
      },
    });

    await expect(
      avatarApi.upload('access', photo)
    ).rejects.toThrow('Invalid avatar response.');
  });

  test('rejects a primitive upload response', async () => {
    global.fetch.mockResolvedValueOnce(response(200, 'invalid'));

    await expect(
      avatarApi.upload('access', photo)
    ).rejects.toThrow('Invalid avatar response.');
  });

  test('malformed error response retains HTTP status', async () => {
    global.fetch.mockResolvedValueOnce({
      ok: false,
      status: 502,
      json: async () => {
        throw new SyntaxError('Invalid JSON');
      },
    });

    await expect(
      avatarApi.upload('access', photo)
    ).rejects.toThrow('Upload failed: HTTP 502');
  });

  test('upload timeout aborts the network request', async () => {
    jest.useFakeTimers();

    try {
      global.fetch.mockImplementation(
        (_, options) => new Promise((resolve, reject) => {
          options.signal.addEventListener('abort', () => {
            reject(new Error('Aborted'));
          });
        })
      );

      const pending = avatarApi.upload('access', photo);

      const assertion = expect(pending)
        .rejects.toThrow('Photo upload timed out.');

      await jest.advanceTimersByTimeAsync(25000);
      await assertion;
    } finally {
      jest.useRealTimers();
    }
  });
});
