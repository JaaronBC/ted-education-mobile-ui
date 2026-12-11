/* global jest, describe, test, expect */

jest.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({ t: text => text, tr: text => text }),
}));

jest.mock('../src/contexts/AccessibilityContext', () => ({
  useAccessibility: () => ({ fontScale: 1, highContrast: false, reduceMotion: false }),
}));

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
}));

jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('../global.css', () => ({}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }) => children,
}));

const React = require('react');
const { render, fireEvent } = require('@testing-library/react-native');
const { router } = require('expo-router');
const { Articles } = require('../src/features/learn/data/Articles');
const { ArticleText } = require('../src/features/learn/data/ArticleText');
const LearnScreen = require('../src/app/(tabs)/learn').default;
const LearnSearchScreen = require('../src/app/learnsearch').default;
const ArticleFormat = require('../src/features/learn/ArticleFormat').default;

const routes = [
  require('../src/app/whatisted').default,
  require('../src/app/lifestyle').default,
  require('../src/app/tedsupport').default,
  require('../src/app/treatment').default,
  require('../src/app/tedspecialist').default,
];

async function mount(Component, props = {}) {
  return await render(React.createElement(Component, props));
}

async function press(view, name) {
  await fireEvent.press(view.getByRole('button', { name }));
}

async function submitSearch(view, query) {
  await fireEvent.changeText(view.getByLabelText('Search'), query);
  await fireEvent(view.getByLabelText('Search'), 'submitEditing', {
    nativeEvent: { text: query },
  });
}

function expectResults(view, expectedLinks) {
  for (const article of Articles) {
    const card = view.queryByRole('button', { name: article.accessibilityLabel });
    if (expectedLinks.includes(article.link)) {
      expect(card).not.toBeNull();
      expect(view.getByText(article.description)).toBeTruthy();
    } else {
      expect(card).toBeNull();
    }
  }
}

describe('Learn tab and cards', () => {
  test('shows all articles and opens the selected destination', async () => {
    const view = await mount(LearnScreen);
    expectResults(view, Articles.map(article => article.link));
    for (const article of Articles) {
      await press(view, article.accessibilityLabel);
      expect(router.push).toHaveBeenLastCalledWith(article.link);
    }
    expect(router.push).toHaveBeenCalledTimes(Articles.length);
  });

  test('featured card, search and back controls use the correct navigation actions', async () => {
    const view = await mount(LearnScreen);
    await press(view, 'Understanding Thyroid Eye Disease');
    expect(router.push).toHaveBeenLastCalledWith('/whatisted');
    await press(view, 'Search');
    expect(router.push).toHaveBeenLastCalledWith('/learnsearch');
    await press(view, 'Go back');
    expect(router.back).toHaveBeenCalledTimes(1);
  });
});

describe('Learn search', () => {
  test('initial and unsubmitted queries do not display results', async () => {
    const view = await mount(LearnSearchScreen);
    expectResults(view, []);
    expect(view.queryByText('No Results Found')).toBeNull();
    await fireEvent.changeText(view.getByLabelText('Search'), 'TED');
    expectResults(view, []);
    expect(view.queryByText('No Results Found')).toBeNull();
    await press(view, 'Back');
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  test('search is case-insensitive and matches prefixes in titles and descriptions', async () => {
    const view = await mount(LearnSearchScreen);
    await submitSearch(view, 'LiFe');
    expectResults(view, ['/lifestyle']);
    await submitSearch(view, 'MEDICATION');
    expectResults(view, ['/treatment']);
    expect(view.queryByText('No Results Found')).toBeNull();
    await press(view, 'Treatment Options');
    expect(router.push).toHaveBeenLastCalledWith('/treatment');
  });

  test('requires every search word and accepts extra spaces', async () => {
    const view = await mount(LearnSearchScreen);
    await submitSearch(view, '  TED   SUP  ');
    expectResults(view, ['/tedsupport']);
    await submitSearch(view, 'TED nonexistentword');
    expectResults(view, []);
    expect(view.getByText('No Results Found')).toBeTruthy();
  });

  test('handles whitespace-only searches, missing matches and clearing the field', async () => {
    const view = await mount(LearnSearchScreen);
    await submitSearch(view, '   ');
    expectResults(view, []);
    expect(view.getByText('No Results Found')).toBeTruthy();
    await submitSearch(view, 'zzzzzz');
    expectResults(view, []);
    expect(view.getByText('No Results Found')).toBeTruthy();
    await submitSearch(view, 'TED');
    expectResults(view, Articles.map(article => article.link));
    await fireEvent.changeText(view.getByLabelText('Search'), '');
    expectResults(view, []);
    expect(view.queryByText('No Results Found')).toBeNull();
    await submitSearch(view, '');
    expectResults(view, []);
    expect(view.queryByText('No Results Found')).toBeNull();
  });
});

describe('Article routes and next-article navigation', () => {
  test.each(routes.map((Component, index) => [index, Component]))(
    'article route %i displays the corresponding article',
    async (index, Component) => {
      const view = await mount(Component);
      const article = ArticleText[index];
      expect(view.getByText(article.header)).toBeTruthy();
      const firstLine = article.paragraphs[0].split('\n')[0];
      expect(view.getByText(firstLine, { exact: false })).toBeTruthy();
      await press(view, 'Back');
      expect(router.back).toHaveBeenCalledTimes(1);
      const next = Articles[index + 1];
      if (next) {
        await press(view, next.accessibilityLabel);
        expect(router.push).toHaveBeenLastCalledWith(next.link);
      } else {
        for (const entry of Articles) {
          expect(view.queryByRole('button', { name: entry.accessibilityLabel })).toBeNull();
        }
        expect(router.push).not.toHaveBeenCalled();
      }
    },
  );

  test('missing next article does not create a broken navigation control', async () => {
    const view = await mount(ArticleFormat, {
      article: { key: 99, header: 'Standalone article', paragraphs: ['Standalone content'] },
    });
    expect(view.getByText('Standalone article')).toBeTruthy();
    expect(view.getByText('Standalone content')).toBeTruthy();
    for (const article of Articles) {
      expect(view.queryByRole('button', { name: article.accessibilityLabel })).toBeNull();
    }
    expect(router.push).not.toHaveBeenCalled();
  });
});
