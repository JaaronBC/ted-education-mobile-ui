/* global jest, describe, test, expect, beforeEach */

const mockRouter = {
  back: jest.fn(),
};
const mockOpenURL = jest.fn();

jest.mock('expo-router', () => ({ router: mockRouter }));
jest.mock('expo-linking', () => ({ openURL: mockOpenURL }));
jest.mock('expo-status-bar', () => ({
  StatusBar: () => null,
}));
jest.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({ tr: (key) => key }),
}));
jest.mock('../src/components/ui/app-icon', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../src/features/learn/keywordtabs', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../src/features/learn/nextcard', () => ({
  __esModule: true,
  default: (props) =>
    require('react').createElement(
      require('react-native').Text,
      null,
      props.name
    ),
}));

const React = require('react');
const { Alert } = require('react-native');
const { fireEvent, render, waitFor } = require('@testing-library/react-native');
const { ArticleText } = require('../src/features/learn/data/ArticleText');
const ArticleFormat = require('../src/features/learn/ArticleFormat').default;

beforeEach(() => {
  jest.clearAllMocks();
  mockOpenURL.mockResolvedValue(undefined);
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

describe('ArticleFormat', () => {
  test('renders article content, tags, and the next article', async () => {
    const view = await render(
      React.createElement(ArticleFormat, { article: ArticleText[0] })
    );

    expect(view.getByText('What is TED?')).toBeTruthy();
    expect(view.getByText('Tags:')).toBeTruthy();
    expect(view.getByText('Lifestyle Considerations')).toBeTruthy();

    await fireEvent.press(view.getByLabelText('Back'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  test('searches and highlights article words, then clears the search', async () => {
    const view = await render(
      React.createElement(ArticleFormat, { article: ArticleText[0] })
    );

    await fireEvent.press(view.getByLabelText('Find in article'));
    const input = view.getByLabelText('Find');
    await fireEvent.changeText(input, '  graves  ');
    await fireEvent(input, 'submitEditing');

    await waitFor(() => {
      expect(view.getByText('Graves')).toBeTruthy();
      expect(view.queryByText('No results found.')).toBeNull();
    });

    await fireEvent.press(view.getByLabelText('Close search'));
    expect(view.queryByLabelText('Find')).toBeNull();
    expect(view.queryByText('No results found.')).toBeNull();

    await fireEvent.press(view.getByLabelText('Find in article'));
    const overlappingInput = view.getByLabelText('Find');
    await fireEvent.changeText(overlappingInput, 'th t');
    await fireEvent(overlappingInput, 'submitEditing');
    expect(view.getAllByText('Th').length).toBeGreaterThan(0);
  });

  test('shows an empty search result and handles whitespace input', async () => {
    const view = await render(
      React.createElement(ArticleFormat, { article: ArticleText[1] })
    );

    await fireEvent.press(view.getByLabelText('Find in article'));
    const input = view.getByLabelText('Find');
    await fireEvent.changeText(input, 'not-in-this-article');
    await fireEvent(input, 'submitEditing');
    expect(view.getByText('No results found.')).toBeTruthy();

    await fireEvent.changeText(input, '   ');
    await fireEvent(input, 'submitEditing');
    expect(view.queryByText('No results found.')).toBeNull();
  });

  test('opens article links and reports both error forms', async () => {
    const view = await render(
      React.createElement(ArticleFormat, { article: ArticleText[2] })
    );
    const links = view.getAllByRole('link');

    await fireEvent.press(links[0]);
    expect(mockOpenURL).toHaveBeenCalledWith('https://gdatf.org/');

    mockOpenURL.mockRejectedValueOnce(new Error('blocked'));
    await fireEvent.press(links[0]);
    await waitFor(() => {
      expect(Alert.alert).toHaveBeenCalledWith(
        'Cannot open link.',
        'blocked'
      );
    });

    mockOpenURL.mockRejectedValueOnce('unknown failure');
    await fireEvent.press(links[0]);
    await waitFor(() => {
      expect(Alert.alert).toHaveBeenCalledWith(
        'Cannot open link.',
        'Please try again.'
      );
    });
  });

  test('omits next cards for the last and unknown article keys', async () => {
    const last = await render(
      React.createElement(ArticleFormat, { article: ArticleText[4] })
    );
    expect(last.queryByText('TED Specialists')).toBeNull();

    const unknown = await render(
      React.createElement(ArticleFormat, {
        article: {
          key: 9,
          header: 'Unlisted article',
          paragraphs: ['No next article exists.'],
        },
      })
    );
    expect(unknown.getByText('Unlisted article')).toBeTruthy();
    expect(unknown.queryByText('No next article exists.')).toBeTruthy();
  });

  test('highlights a word at the end of a paragraph and uses no tags for unknown articles', async () => {
    const view = await render(
      React.createElement(ArticleFormat, {
        article: {
          key: 9,
          header: 'Custom article',
          paragraphs: ['A match ends here.'],
        },
      })
    );

    await fireEvent.press(view.getByLabelText('Find in article'));
    const input = view.getByLabelText('Find');
    await fireEvent.changeText(input, 'here');
    await fireEvent(input, 'submitEditing');
    expect(view.getByText('here')).toBeTruthy();
    expect(view.getByText('Tags:')).toBeTruthy();
  });

  test('handles a whole-paragraph match and an empty paragraph', async () => {
    const wholeMatch = await render(
      React.createElement(ArticleFormat, {
        article: {
          key: 9,
          header: 'Whole match',
          paragraphs: ['Match'],
        },
      })
    );
    await fireEvent.press(wholeMatch.getByLabelText('Find in article'));
    const wholeMatchInput = wholeMatch.getByLabelText('Find');
    await fireEvent.changeText(wholeMatchInput, 'match');
    await fireEvent(wholeMatchInput, 'submitEditing');
    expect(wholeMatch.getByText('Match')).toBeTruthy();

    const empty = await render(
      React.createElement(ArticleFormat, {
        article: {
          key: 9,
          header: 'Empty body',
          paragraphs: [],
        },
      })
    );
    await fireEvent.press(empty.getByLabelText('Find in article'));
    const emptyInput = empty.getByLabelText('Find');
    await fireEvent.changeText(emptyInput, 'no match');
    await fireEvent(emptyInput, 'submitEditing');
    expect(empty.getByText('No results found.')).toBeTruthy();
  });
});
