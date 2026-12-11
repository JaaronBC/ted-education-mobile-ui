/* global jest, describe, test, expect, beforeEach, afterEach */

jest.mock('expo/fetch', () => ({
  fetch: jest.fn(),
}));

jest.mock('expo-file-system', () => ({
  File: jest.fn(),
}));

const { fetch } = require('expo/fetch');
const { File } = require('expo-file-system');
const { Platform } = require('react-native');
const { uploadLabPdf } = require('../src/features/health/api/apiLabs');

const originalFormData = global.FormData;
const originalPlatformOS = Platform.OS;

function setPlatform(value) {
  Object.defineProperty(Platform, 'OS', {
    configurable: true,
    get: () => value,
  });
}

function createPayload(overrides = {}) {
  return {
    message: 'Lab PDF processed successfully',
    filename: 'synthetic-upload.pdf',
    size: 2048,
    collectedAt: '2026-12-10',
    measurements: {
      tsh: { value: 1.8, unit: 'mIU/L', referenceRange: { low: 0.4, high: 4.0 } },
      freeT4: null,
      freeT3: null,
      trab: null,
      tsi: null,
      tpo: null,
      selenium: null,
    },
    ...overrides,
  };
}

function response(status, bodyText) {
  return {
    status,
    ok: status >= 200 && status < 300,
    text: async () => bodyText,
  };
}

function restoreApiUrl(previous) {
  if (previous === undefined) {
    delete process.env.EXPO_PUBLIC_API_URL;
    return;
  }

  process.env.EXPO_PUBLIC_API_URL = previous;
}

let append;

beforeEach(() => {
  append = jest.fn();
  global.FormData = jest.fn(() => ({ append }));

  fetch.mockReset();
  File.mockReset().mockImplementation((uri) => ({ uri, fileKind: 'mock-file' }));

  setPlatform('ios');
});

afterEach(() => {
  global.FormData = originalFormData;
  setPlatform(originalPlatformOS);
});

describe('Lab upload API contracts', () => {
  test('throws when API URL is not configured', async () => {
    const configured = process.env.EXPO_PUBLIC_API_URL;
    delete process.env.EXPO_PUBLIC_API_URL;

    try {
      let isolatedUploadLabPdf;
      jest.isolateModules(() => {
        isolatedUploadLabPdf = require('../src/features/health/api/apiLabs').uploadLabPdf;
      });

      await expect(
        isolatedUploadLabPdf({ uri: 'file:///missing-url.pdf', name: 'missing-url.pdf' }, 'synthetic-token')
      ).rejects.toThrow('API URL is not configured.');
    } finally {
      restoreApiUrl(configured);
    }
  });

  test('uploads a PDF with expected multipart payload, headers, and platform marker', async () => {
    const payload = createPayload();

    fetch.mockResolvedValue(response(201, JSON.stringify(payload)));

    const result = await uploadLabPdf(
      { uri: 'file:///lab.pdf', name: 'lab.pdf' },
      'token-123',
    );

    expect(File).toHaveBeenCalledWith('file:///lab.pdf');
    expect(append).toHaveBeenCalledWith('file', {
      uri: 'file:///lab.pdf',
      fileKind: 'mock-file',
    });

    expect(fetch).toHaveBeenCalledWith(
      'https://example.invalid/api/v1/health/labs/upload',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: 'Bearer token-123',
          'X-TED-Platform': 'ios',
        },
      }),
    );

    expect(result).toEqual(payload);
  });

  test('omits unsupported platform marker but requires authorization', async () => {
    setPlatform('windows');

    const payload = createPayload();
    fetch.mockResolvedValue(response(200, JSON.stringify(payload)));

    await expect(uploadLabPdf({ uri: 'file:///lab.pdf', name: 'lab.pdf' })).rejects.toThrow('Sign in');
    expect(fetch).not.toHaveBeenCalled();
    await uploadLabPdf({ uri: 'file:///lab.pdf', name: 'lab.pdf' }, 'synthetic-token');

    expect(fetch).toHaveBeenCalledWith(
      'https://example.invalid/api/v1/health/labs/upload',
      expect.objectContaining({
        headers: {
          Accept: 'application/json',
          Authorization: 'Bearer synthetic-token',
        },
      }),
    );
  });

  test.each([
    [500, JSON.stringify({ error: { message: 'Storage unavailable' } }), 'Storage unavailable'],
    [503, JSON.stringify({ message: 'Lab service unavailable' }), 'Lab service unavailable'],
    [422, JSON.stringify({ message: ['Invalid mime type', 'Validation failed'] }), 'Invalid mime type; Validation failed'],
    [413, 'plain-text-error', 'Lab PDF upload failed (413).'],
  ])('surfaces backend errors (%s)', async (status, body, expected) => {
    fetch.mockResolvedValue(response(status, body));

    await expect(
      uploadLabPdf({ uri: 'file:///error.pdf', name: 'error.pdf' }, 'synthetic-token')
    ).rejects.toThrow(expected);
  });

  test('parses wrapped payload from nested data/result/payload fields', async () => {
    const payload = createPayload({ size: 4096 });

    fetch.mockResolvedValue(
      response(200, JSON.stringify({ data: { result: { payload } } }))
    );

    await expect(
      uploadLabPdf({ uri: 'file:///wrapped.pdf', name: 'wrapped.pdf' }, 'synthetic-token')
    ).resolves.toEqual(payload);
  });

  test('parses fallback JSON embedded in non-JSON wrappers', async () => {
    const payload = createPayload({ filename: 'embedded.json.pdf' });
    const embedded = `prefix>>>${JSON.stringify(payload)}<<<suffix`;

    fetch.mockResolvedValue(response(200, embedded));

    await expect(
      uploadLabPdf({ uri: 'file:///embedded.pdf', name: 'embedded.pdf' }, 'synthetic-token')
    ).resolves.toEqual(payload);
  });

  test('coerces string size and nulls invalid measurement values', async () => {
    const payload = {
      ...createPayload(),
      size: '1234',
      measurements: {
        tsh: { value: 'bad-number', unit: 42, referenceRange: { low: 'bad' } },
        freeT4: { value: 1.1, unit: 'ng/dL', referenceRange: { low: 0.8, high: 1.8 } },
      },
    };

    fetch.mockResolvedValue(response(200, JSON.stringify(payload)));

    const result = await uploadLabPdf({ uri: 'file:///coerce.pdf', name: 'coerce.pdf' }, 'synthetic-token');

    expect(result.size).toBe(1234);
    expect(result.measurements.tsh).toBeNull();
    expect(result.measurements.freeT4).toEqual({
      value: 1.1,
      unit: 'ng/dL',
      referenceRange: { low: 0.8, high: 1.8 },
    });
    expect(result.measurements.freeT3).toBeNull();
    expect(result.measurements.trab).toBeNull();
    expect(result.measurements.tsi).toBeNull();
    expect(result.measurements.tpo).toBeNull();
    expect(result.measurements.selenium).toBeNull();
  });

  test('rejects malformed success payloads with shape diagnostics', async () => {
    fetch.mockResolvedValue(response(200, JSON.stringify({ data: ['bad-payload'] })));

    await expect(
      uploadLabPdf({ uri: 'file:///invalid-response.pdf', name: 'invalid-response.pdf' }, 'synthetic-token')
    ).rejects.toThrow('Invalid lab upload response from server.');
  });

  test('uses fallback error when backend message array contains non-strings', async () => {
    fetch.mockResolvedValue(response(500, JSON.stringify({ message: ['ok', 42] })));

    await expect(
      uploadLabPdf({ uri: 'file:///fallback-error.pdf', name: 'fallback-error.pdf' }, 'synthetic-token')
    ).rejects.toThrow('Lab PDF upload failed (500).');
  });

  test('normalizes invalid measurement shapes to null across validators', async () => {
    fetch.mockResolvedValue(response(200, JSON.stringify(createPayload({
      measurements: {
        tsh: 2,
        freeT4: { value: 1.1, unit: 7 },
        freeT3: { value: 1.2, unit: 'pg/mL', referenceRange: 'bad' },
        trab: { value: 1.3, unit: 'IU/L', referenceRange: { low: 'bad' } },
        tsi: { value: 1.4, unit: '%', referenceRange: { high: 'bad' } },
        tpo: { value: 90, unit: 'IU/mL', referenceRange: { high: 35 } },
        selenium: null,
      },
    }))));

    const result = await uploadLabPdf({ uri: 'file:///invalid-measurements.pdf', name: 'invalid-measurements.pdf' }, 'synthetic-token');

    expect(result.measurements.tsh).toBeNull();
    expect(result.measurements.freeT4).toBeNull();
    expect(result.measurements.freeT3).toBeNull();
    expect(result.measurements.trab).toBeNull();
    expect(result.measurements.tsi).toBeNull();
    expect(result.measurements.tpo).toEqual({ value: 90, unit: 'IU/mL', referenceRange: { high: 35 } });
  });

  test('accepts measurement objects without reference ranges', async () => {
    fetch.mockResolvedValue(response(200, JSON.stringify(createPayload({
      measurements: {
        tsh: { value: 1.8, unit: 'mIU/L' },
        freeT4: null,
        freeT3: null,
        trab: null,
        tsi: null,
        tpo: null,
        selenium: null,
      },
    }))));

    const result = await uploadLabPdf({ uri: 'file:///no-range.pdf', name: 'no-range.pdf' }, 'synthetic-token');

    expect(result.measurements.tsh).toEqual({ value: 1.8, unit: 'mIU/L' });
  });

  test('accepts null collection date values', async () => {
    fetch.mockResolvedValue(response(200, JSON.stringify(createPayload({ collectedAt: null }))));

    const result = await uploadLabPdf({ uri: 'file:///null-date.pdf', name: 'null-date.pdf' }, 'synthetic-token');

    expect(result.collectedAt).toBeNull();
  });

  test('rejects invalid collection date types in payload', async () => {
    fetch.mockResolvedValue(response(200, JSON.stringify(createPayload({ collectedAt: { day: 1 } }))));

    await expect(
      uploadLabPdf({ uri: 'file:///bad-date.pdf', name: 'bad-date.pdf' }, 'synthetic-token')
    ).rejects.toThrow('Invalid lab upload response from server.');
  });

  test('rejects payloads missing required response fields', async () => {
    fetch.mockResolvedValue(response(200, JSON.stringify(createPayload({ filename: '' }))));

    await expect(
      uploadLabPdf({ uri: 'file:///missing-fields.pdf', name: 'missing-fields.pdf' }, 'synthetic-token')
    ).rejects.toThrow('Invalid lab upload response from server.');
  });

  test('rejects non-finite numeric size coercion values', async () => {
    fetch.mockResolvedValue(response(200, JSON.stringify(createPayload({ size: 'not-a-number' }))));

    await expect(
      uploadLabPdf({ uri: 'file:///bad-size.pdf', name: 'bad-size.pdf' }, 'synthetic-token')
    ).rejects.toThrow('Invalid lab upload response from server.');
  });

  test('defaults non-record measurements collections to null values', async () => {
    fetch.mockResolvedValue(response(200, JSON.stringify(createPayload({ measurements: null }))));

    const result = await uploadLabPdf({ uri: 'file:///null-measurements.pdf', name: 'null-measurements.pdf' }, 'synthetic-token');

    expect(result.measurements.tsh).toBeNull();
    expect(result.measurements.freeT4).toBeNull();
    expect(result.measurements.freeT3).toBeNull();
    expect(result.measurements.trab).toBeNull();
    expect(result.measurements.tsi).toBeNull();
    expect(result.measurements.tpo).toBeNull();
    expect(result.measurements.selenium).toBeNull();
  });

  test('falls back to raw shape when embedded JSON is malformed', async () => {
    fetch.mockResolvedValue(response(200, 'prefix {{{not-json}}} suffix'));

    await expect(
      uploadLabPdf({ uri: 'file:///malformed-embedded.pdf', name: 'malformed-embedded.pdf' }, 'synthetic-token')
    ).rejects.toThrow('Invalid lab upload response from server.');
  });

  test('rejects overly nested wrapped payloads beyond unwrap depth', async () => {
    const payload = createPayload();
    const nested = {
      data: {
        data: {
          data: {
            data: {
              data: {
                data: payload,
              },
            },
          },
        },
      },
    };

    fetch.mockResolvedValue(response(200, JSON.stringify(nested)));

    await expect(
      uploadLabPdf({ uri: 'file:///deep-wrap.pdf', name: 'deep-wrap.pdf' }, 'synthetic-token')
    ).rejects.toThrow('Invalid lab upload response from server.');
  });

  test('reports null and array payload shapes in diagnostics', async () => {
    fetch.mockResolvedValue(response(200, 'null'));
    await expect(
      uploadLabPdf({ uri: 'file:///null-payload.pdf', name: 'null-payload.pdf' }, 'synthetic-token')
    ).rejects.toThrow('raw=null; unwrapped=null');

    fetch.mockResolvedValue(response(200, '[]'));
    await expect(
      uploadLabPdf({ uri: 'file:///array-payload.pdf', name: 'array-payload.pdf' }, 'synthetic-token')
    ).rejects.toThrow('raw=array(len=0); unwrapped=array(len=0)');

    fetch.mockResolvedValue(response(200, JSON.stringify({ foo: null })));
    await expect(
      uploadLabPdf({ uri: 'file:///object-null-field.pdf', name: 'object-null-field.pdf' }, 'synthetic-token')
    ).rejects.toThrow('raw=object{foo:null}; unwrapped=object{foo:null}');
  });

  test('handles empty response bodies as invalid payloads', async () => {
    fetch.mockResolvedValue(response(200, ''));

    await expect(
      uploadLabPdf({ uri: 'file:///empty-body.pdf', name: 'empty-body.pdf' }, 'synthetic-token')
    ).rejects.toThrow('Invalid lab upload response from server.');
  });
});
