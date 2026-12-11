/* global describe, test, expect */

const {
  normalizeLanguage,
  translate,
  translateKey,
  hasTranslation,
} = require('../src/i18n/translations');

const {
  localeFor,
  formatDateTime,
  formatNumber,
} = require('../src/i18n/format');

const english = require('../src/i18n/locales/en').default;

describe('Language normalization', () => {
  test.each([
    ['zh', 'zh'],
    ['ZH-CN', 'zh'],
    ['zh-TW', 'zh'],
    ['ja', 'ja'],
    ['jp', 'ja'],
    ['ja-JP', 'ja'],
    ['ko', 'ko'],
    ['kr', 'ko'],
    ['ko-KR', 'ko'],
    ['es', 'es'],
    ['es-MX', 'es'],
    ['en', 'en'],
    ['en-US', 'en'],
    ['invalid', 'en'],
    ['', 'en'],
    [null, 'en'],
    [undefined, 'en'],
  ])('normalizes %s to %s', (input, expected) => {
    expect(normalizeLanguage(input)).toBe(expected);
  });
});

describe('Translation completeness', () => {
  test.each(['en', 'zh', 'ja', 'ko', 'es'])(
    'all English translation keys exist in %s',
    language => {
      for (const key of Object.keys(english)) {
        const result = translateKey(language, key);

        expect(typeof result).toBe('string');
        expect(result.trim()).not.toBe('');
      }
    }
  );

  test('unknown strings remain unchanged', () => {
    const key = 'UNKNOWN_DYNAMIC_TRANSLATION';

    expect(hasTranslation(key)).toBe(false);

    expect(translate('zh', key)).toBe(key);
  });

  test('recognizes known translation keys', () => {
    expect(hasTranslation('Cancel')).toBe(true);

    expect(translate('en', 'Cancel')).toBe(english.Cancel);
  });

  test('rejects inherited prototype properties', () => {
    expect(hasTranslation('constructor')).toBe(false);
    expect(hasTranslation('toString')).toBe(false);
  });
});

describe('Localized formatting', () => {
  test.each([
    ['en', 'en-US'],
    ['zh', 'zh-CN'],
    ['ja', 'ja-JP'],
    ['ko', 'ko-KR'],
    ['es', 'es-ES'],
  ])('maps %s to %s', (language, locale) => {
    expect(localeFor(language)).toBe(locale);
  });

  test.each([undefined, null, '', 'not-a-date'])(
    'handles missing or invalid dates: %s',
    value => {
      expect(formatDateTime('en', value))
        .toBe(translate('en', 'Date unavailable'));
    }
  );

  test('formats a valid timestamp', () => {
    const timestamp = '2026-12-02T12:00:00Z';

    expect(formatDateTime('en', timestamp))
      .toBe(new Date(timestamp).toLocaleString('en-US'));
  });

  test('formats numbers using the selected locale', () => {
    expect(formatNumber('en', 1234.5))
      .toBe('1,234.5');

    expect(formatNumber('en', 1.2345, {
      maximumFractionDigits: 2,
    })).toBe('1.23');
  });
});
