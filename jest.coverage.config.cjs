// TED TEST API ENVIRONMENT
// Use an isolated, non-production URL for mocked API tests.
process.env.EXPO_PUBLIC_API_URL = 'https://example.invalid/api/v1';

module.exports = {
  preset: 'jest-expo',

  testMatch: [
    '<rootDir>/tests/**/*.test.js',
    '<rootDir>/tests/**/*.test.ts',
    '<rootDir>/tests/**/*.test.tsx'
  ],

  moduleNameMapper: {
    '^@/assets/(.*)$': '<rootDir>/assets/$1',
    '^@/(.*)$': '<rootDir>/src/$1'
  },

  transformIgnorePatterns: [
    'node_modules/(?!(?:(jest-)?react-native|@react-native|expo|@expo|@react-navigation|react-navigation|nativewind|react-native-css-interop|lucide-react-native|escape-string-regexp|query-string|decode-uri-component|split-on-first|filter-obj|css-what|css-select|domhandler|domutils|domelementtype|dom-serializer|entities|boolbase|nth-check))'
  ],

  collectCoverageFrom: [
    'src/**/*.{ts,tsx,js,jsx}',
    '!src/**/*.d.ts',
    '!src/**/*.test.*',
    '!src/**/*.spec.*',
    '!src/i18n/types.ts',
    '!src/features/health/constants/health-summaries.ts'
  ],

  coverageProvider: 'babel',

  coverageDirectory: 'coverage',

  coverageReporters: [
    'text',
    'html',
    'lcov',
    'json-summary',
    'json'
  ],

  clearMocks: true,
  restoreMocks: true,
  testTimeout: 15000
};


// TED ESM TRANSFORM SUPPORT V1

const expoPreset = require('jest-expo/jest-preset');

const inheritedTransforms = {
  ...expoPreset.transform,
  ...module.exports.transform,
};

const babelEntry = Object.entries(inheritedTransforms)
  .find(([pattern]) =>
    new RegExp(pattern).test('example.js')
  );

if (!babelEntry) {
  throw new Error('Expo Babel transformer not found.');
}

module.exports.transform = {
  '^.+\\.mjs$': babelEntry[1],
  ...inheritedTransforms,
};
