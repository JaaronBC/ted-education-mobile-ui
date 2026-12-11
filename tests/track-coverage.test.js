/* global jest, describe, test, expect, beforeEach */

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
};
const mockUseFocusEffect = jest.fn();
const mockTabScreens = [];
let mockSearchParams = {};

jest.mock('expo-router', () => {
  const Tabs = ({ children }) => children;
  const Screen = () => null;
  const TabScreen = (props) => {
    mockTabScreens.push(props);
    return null;
  };
  Tabs.Screen = TabScreen;

  return {
    Link: ({ children }) => children,
    Stack: { Screen },
    Tabs,
    router: mockRouter,
    useFocusEffect: mockUseFocusEffect,
    useLocalSearchParams: () => mockSearchParams,
    useRouter: () => mockRouter,
  };
});

jest.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({ t: (key) => key }),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(),
    setItem: jest.fn(),
    removeItem: jest.fn(),
  },
}));

jest.mock('../src/components/ui/section-header', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('../src/components/ui/AppText', () => ({
  AppText: require('react-native').Text,
}));

jest.mock('../src/features/profile/screens/ChangePasswordScreen', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('../src/features/profile/screens/AccountDataScreen', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('../src/features/profile/screens/SecurityScreen', () => ({
  __esModule: true,
  default: () => null,
}));

const React = require('react');
const { Alert, Pressable } = require('react-native');
const { act, fireEvent, render, waitFor } = require('@testing-library/react-native');
const storage = require('@react-native-async-storage/async-storage').default;
const { ResultStorage } = require('../src/features/track/resultstorage');

const CasLanding = require('../src/app/track/assessment/casland').default;
const CasQuiz = require('../src/app/track/assessment/castest').default;
const CasResults = require('../src/app/track/assessment/casresult').default;
const SymptomLanding = require('../src/app/track/sassessment/symptomland').default;
const SymptomQuiz = require('../src/app/track/sassessment/symptomtest').default;
const SymptomResults = require('../src/app/track/sassessment/symptomresult').default;
const ResultsReview = require('../src/app/track/storage/review').default;
const TrackCard = require('../src/components/track/TrackCard').default;
const TabsLayout = require('../src/app/(tabs)/_layout').default;
const ChangePasswordRoute =
  require('../src/app/(tabs)/profile/change-password').default;
const AccountDataRoute =
  require('../src/app/(tabs)/profile/data').default;
const SecurityRoute =
  require('../src/app/(tabs)/profile/security').default;
const ChangePasswordScreen =
  require('../src/features/profile/screens/ChangePasswordScreen').default;
const AccountDataScreen =
  require('../src/features/profile/screens/AccountDataScreen').default;
const SecurityScreen =
  require('../src/features/profile/screens/SecurityScreen').default;
const { router } = require('expo-router');

const validCas = {
  type: 'cas',
  score: 2,
  answers: [
    { component: 'Pain', question: 'Pain?', answer: 'Yes', points: 1 },
  ],
  date: '2026-12-01T12:00:00.000Z',
};

const validSymptom = {
  type: 'symptom',
  answers: [
    { component: 'Dry eyes', question: 'Severity?', answer: 'Mild' },
  ],
  date: '2026-12-02T12:00:00.000Z',
};

const validResults = {
  cas: [validCas],
  symptom: [validSymptom],
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  storage.getItem.mockResolvedValue(null);
  storage.setItem.mockResolvedValue(undefined);
  storage.removeItem.mockResolvedValue(undefined);
  mockSearchParams = {};
});

describe('assessment result storage', () => {
  test('returns empty lists when storage has no saved results', async () => {
    await expect(ResultStorage.getAll()).resolves.toEqual({
      cas: [],
      symptom: [],
    });
  });

  test('reads saved results for both assessment types', async () => {
    storage.getItem.mockResolvedValue(JSON.stringify(validResults));

    await expect(ResultStorage.getAll()).resolves.toEqual(validResults);
  });

  test('rejects malformed JSON and invalid top-level values', async () => {
    storage.getItem.mockResolvedValue('{');
    await expect(ResultStorage.getAll()).rejects.toThrow(
      'Saved assessment results could not be read.'
    );

    for (const value of [
      null,
      {},
      { cas: [validSymptom], symptom: [] },
      { cas: [], symptom: null },
    ]) {
      storage.getItem.mockResolvedValue(JSON.stringify(value));
      await expect(ResultStorage.getAll()).rejects.toThrow(
        'Saved assessment results have an invalid format.'
      );
    }
  });

  test.each([
    ['wrong date type', { ...validCas, date: 42 }],
    ['invalid date', { ...validCas, date: 'not a date' }],
    ['wrong answer type', { ...validCas, answers: {} }],
    ['answer is not an object', { ...validCas, answers: [null] }],
    ['component is not text', {
      ...validCas,
      answers: [{ ...validCas.answers[0], component: 1 }],
    }],
    ['question is not text', {
      ...validCas,
      answers: [{ ...validCas.answers[0], question: 1 }],
    }],
    ['answer is not text', {
      ...validCas,
      answers: [{ ...validCas.answers[0], answer: 1 }],
    }],
    ['points are not finite', {
      ...validCas,
      answers: [{ ...validCas.answers[0], points: null }],
    }],
    ['score is not finite', { ...validCas, score: null }],
  ])('rejects stored results with %s', async (_label, result) => {
    storage.getItem.mockResolvedValue(JSON.stringify({
      cas: [result],
      symptom: [],
    }));

    await expect(ResultStorage.getAll()).rejects.toThrow(
      'Saved assessment results have an invalid format.'
    );
  });

  test('saves both assessment types and clears stored results', async () => {
    await ResultStorage.save(validCas);
    expect(storage.setItem).toHaveBeenLastCalledWith(
      'assessment_results',
      JSON.stringify({ cas: [validCas], symptom: [] })
    );

    storage.getItem.mockResolvedValue(JSON.stringify({ cas: [], symptom: [] }));
    await ResultStorage.save(validSymptom);
    expect(storage.setItem).toHaveBeenLastCalledWith(
      'assessment_results',
      JSON.stringify({ cas: [], symptom: [validSymptom] })
    );

    await ResultStorage.clearAll();
    expect(storage.removeItem).toHaveBeenCalledWith('assessment_results');
  });

  test.each([
    ['invalid date', { ...validCas, date: 'invalid' }],
    ['invalid answer', {
      ...validCas,
      answers: [{ ...validCas.answers[0], points: Number.POSITIVE_INFINITY }],
    }],
    ['invalid score', { ...validCas, score: Number.NaN }],
  ])('does not save a result with %s', async (_label, result) => {
    await expect(ResultStorage.save(result)).rejects.toThrow(
      'Assessment result is invalid.'
    );
    expect(storage.setItem).not.toHaveBeenCalled();
  });
});

describe('assessment routes and flows', () => {
  test('renders assessment landing pages and their links', async () => {
    const cas = await render(React.createElement(CasLanding));
    expect(cas.getByText('TED CAS Assessment')).toBeTruthy();
    expect(cas.getByText('Begin Assessment')).toBeTruthy();

    const symptom = await render(React.createElement(SymptomLanding));
    expect(symptom.getByText('Symptom Assessment')).toBeTruthy();
  });

  test('renders result screens and routes home', async () => {
    const answers = [{
      component: 'Pain',
      question: 'Pain?',
      answer: 'Yes',
      points: 1,
    }];
    mockSearchParams = { score: '1', answers: JSON.stringify(answers) };
    const cas = await render(React.createElement(CasResults));
    expect(cas.getByText('Assessment Completed')).toBeTruthy();
    expect(cas.getByText('Your Score:')).toBeTruthy();
    expect(cas.getByText('+1')).toBeTruthy();
    await fireEvent.press(cas.getByText('Home'));
    expect(router.replace).toHaveBeenCalledWith('/(tabs)/home');

    mockSearchParams = {
      answers: JSON.stringify([{ ...answers[0], points: undefined }]),
    };
    const symptom = await render(React.createElement(SymptomResults));
    expect(symptom.getByText('Assessment Completed')).toBeTruthy();
    expect(symptom.queryByText('+1')).toBeNull();
    await fireEvent.press(symptom.getByText('Home'));
    expect(router.replace).toHaveBeenCalledWith('/(tabs)/home');
  });

  test('completes both quizzes and reports save errors', async () => {
    const cas = await render(React.createElement(CasQuiz));
    await completeQuiz(cas, 10, (index) => (index % 2 === 0 ? 'Yes' : 'No'));
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith(
        expect.objectContaining({
          pathname: '/track/assessment/casresult',
        })
      );
    });

    router.replace.mockClear();
    const symptomSuccess = await render(React.createElement(SymptomQuiz));
    await completeQuiz(
      symptomSuccess,
      12,
      (index) => (index % 2 === 0 ? 'Mild' : 'Worsening')
    );
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith(
        expect.objectContaining({
          pathname: '/track/sassessment/symptomresult',
        })
      );
    });

    router.replace.mockClear();
    storage.setItem.mockRejectedValueOnce(new Error('disk full'));
    const symptom = await render(React.createElement(SymptomQuiz));
    await completeQuiz(
      symptom,
      12,
      (index) => (index % 2 === 0 ? 'Mild' : 'Worsening')
    );
    await waitFor(() => {
      expect(Alert.alert).toHaveBeenCalledWith(
        'Unable to save assessment',
        'disk full'
      );
    });
    expect(router.replace).not.toHaveBeenCalled();
  });

  test.each([
    [CasQuiz, 10, (index) => (index % 2 === 0 ? 'Yes' : 'No')],
    [SymptomQuiz, 12, (index) => (index % 2 === 0 ? 'Mild' : 'Worsening')],
  ])('disables submission while %s is saving', async (Quiz, count, choiceForQuestion) => {
    const view = await render(React.createElement(Quiz));
    await completeQuiz(view, count - 1, choiceForQuestion, 'Next');
    await fireEvent.press(view.getByText(choiceForQuestion(count - 1)));

    let finishSave;
    storage.setItem.mockImplementationOnce(
      () => new Promise((resolve) => {
        finishSave = resolve;
      })
    );
    const submission = fireEvent.press(view.getByText('Submit'));
    await waitFor(() => {
      expect(view.getByText('Saving...')).toBeTruthy();
    });

    await act(async () => finishSave());
    await submission;
  });

  test.each([
    [new Error('CAS storage failure'), 'CAS storage failure'],
    ['unknown save failure', 'Please try again.'],
  ])('reports CAS save failures', async (error, message) => {
    storage.setItem.mockRejectedValueOnce(error);
    const cas = await render(React.createElement(CasQuiz));
    await completeQuiz(cas, 10, (index) => (index % 2 === 0 ? 'Yes' : 'No'));

    await waitFor(() => {
      expect(Alert.alert).toHaveBeenCalledWith(
        'Unable to save assessment',
        message
      );
    });
  });

  test('uses the fallback for non-Error symptom save failures', async () => {
    storage.setItem.mockRejectedValueOnce('unknown symptom save failure');
    const symptom = await render(React.createElement(SymptomQuiz));
    await completeQuiz(
      symptom,
      12,
      (index) => (index % 2 === 0 ? 'Mild' : 'Worsening')
    );

    await waitFor(() => {
      expect(Alert.alert).toHaveBeenCalledWith(
        'Unable to save assessment',
        'Please try again.'
      );
    });
  });
});

describe('tracking result review', () => {
  test('shows loaded results and clears them after confirmation', async () => {
    storage.getItem.mockResolvedValue(JSON.stringify(validResults));
    const view = await render(React.createElement(ResultsReview));
    await focusResultsScreen();

    await waitFor(() => expect(view.getByText('Clear All Results')).toBeTruthy());
    expect(view.getByText('Score: 2')).toBeTruthy();
    expect(view.getByText(/Pain\?/)).toBeTruthy();
    expect(view.getByText('Dry eyes')).toBeTruthy();

    await fireEvent.press(view.getByText('Clear All Results'));
    const alertButtons = Alert.alert.mock.calls.at(-1)[2];
    await act(async () => alertButtons[1].onPress());

    await waitFor(() => expect(view.getAllByText('No saved results yet.')).toHaveLength(2));
  });

  test('reports load failures and supports empty results', async () => {
    storage.getItem.mockRejectedValueOnce(new Error('storage unavailable'));
    const failed = await render(React.createElement(ResultsReview));
    await focusResultsScreen();
    await waitFor(() => {
      expect(failed.getByText('storage unavailable')).toBeTruthy();
    });

    storage.getItem.mockResolvedValueOnce(JSON.stringify({ cas: [], symptom: [] }));
    const empty = await render(React.createElement(ResultsReview));
    await focusResultsScreen();
    await waitFor(() => {
      expect(empty.getAllByText('No saved results yet.')).toHaveLength(2);
    });
    expect(empty.queryByText('Clear All Results')).toBeNull();
  });

  test('uses a fallback message for non-Error load failures', async () => {
    storage.getItem.mockRejectedValueOnce('unknown storage failure');
    const view = await render(React.createElement(ResultsReview));
    await focusResultsScreen();

    await waitFor(() => {
      expect(view.getByText('Unable to load saved results.')).toBeTruthy();
    });
  });

  test.each([
    [new Error('remove failed'), 'remove failed'],
    ['unknown removal failure', 'Please try again.'],
  ])('reports clear failures and restores the button', async (error, message) => {
    storage.getItem.mockResolvedValue(JSON.stringify({
      cas: [validCas],
      symptom: [],
    }));
    storage.removeItem.mockRejectedValueOnce(error);
    const view = await render(React.createElement(ResultsReview));
    await focusResultsScreen();
    await waitFor(() => expect(view.getByText('Clear All Results')).toBeTruthy());

    await fireEvent.press(view.getByText('Clear All Results'));
    const buttons = Alert.alert.mock.calls.at(-1)[2];
    await act(async () => buttons[1].onPress());

    expect(Alert.alert).toHaveBeenLastCalledWith(
      'Unable to clear results',
      message
    );
    await waitFor(() => expect(view.getByText('Clear All Results')).toBeTruthy());
  });

  test('shows a clearing state while removal is pending', async () => {
    storage.getItem.mockResolvedValue(JSON.stringify({
      cas: [validCas],
      symptom: [],
    }));
    let finishRemoval;
    storage.removeItem.mockReturnValueOnce(
      new Promise((resolve) => {
        finishRemoval = resolve;
      })
    );
    const view = await render(React.createElement(ResultsReview));
    await focusResultsScreen();
    await waitFor(() => expect(view.getByText('Clear All Results')).toBeTruthy());

    await fireEvent.press(view.getByText('Clear All Results'));
    const buttons = Alert.alert.mock.calls.at(-1)[2];
    let clearPromise;
    await act(async () => {
      clearPromise = buttons[1].onPress();
      await Promise.resolve();
    });
    expect(view.getByText('Clearing...')).toBeTruthy();

    await act(async () => {
      finishRemoval();
      await clearPromise;
    });
    await waitFor(() => {
      expect(view.getAllByText('No saved results yet.')).toHaveLength(2);
    });
  });

  test('ignores result loads that settle after focus cleanup', async () => {
    let resolveLoad;
    storage.getItem.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveLoad = resolve;
      })
    );
    const view = await render(React.createElement(ResultsReview));
    const cleanup = await focusResultsScreen();
    await act(async () => {
      cleanup();
      resolveLoad(JSON.stringify({ cas: [], symptom: [] }));
      await Promise.resolve();
    });
    expect(view.getByText('Loading results...')).toBeTruthy();

    let rejectLoad;
    storage.getItem.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        rejectLoad = reject;
      })
    );
    const failed = await render(React.createElement(ResultsReview));
    const failedCleanup = await focusResultsScreen();
    await act(async () => {
      failedCleanup();
      rejectLoad(new Error('late failure'));
      await Promise.resolve();
    });
    expect(failed.queryByText('late failure')).toBeNull();
    expect(failed.getByText('Loading results...')).toBeTruthy();
  });
});

test('TrackCard navigates when pressed', async () => {
  const view = await render(React.createElement(TrackCard, {
    icon: 'Camera',
    accessibilityLabel: 'Open photography',
    name: 'Photography',
    description: 'Take eye photos',
    link: '/track/photography',
  }));

  await fireEvent.press(view.getByRole('button', { name: 'Open photography' }));
  expect(router.push).toHaveBeenCalledWith('/track/photography');
});

test('profile routes export their screens', () => {
  expect(ChangePasswordRoute).toBe(ChangePasswordScreen);
  expect(AccountDataRoute).toBe(AccountDataScreen);
  expect(SecurityRoute).toBe(SecurityScreen);
});

test('tab navigation resolves fallback and supplied icon colors', async () => {
  mockTabScreens.length = 0;
  await render(React.createElement(TabsLayout));

  expect(mockTabScreens).toHaveLength(5);
  for (const screen of mockTabScreens) {
    screen.options.tabBarIcon({ color: 'white' });
  }
  const icon = mockTabScreens[0].options.tabBarIcon;
  expect(icon({ color: null }).props.color).toBe('#618FA7');
  expect(icon({ color: 2 }).props.color).toBe('#618FA7');
  expect(icon({ color: 'purple' }).props.color).toBe('purple');
});

async function completeQuiz(view, count, choiceForQuestion, finalLabel = 'Submit') {
  for (let question = 0; question < count; question += 1) {
    const option = choiceForQuestion(question);
    await act(async () => {
      fireEvent.press(view.getByText(option));
    });

    const buttonLabel = question === count - 1 ? finalLabel : 'Next';
    await act(async () => {
      fireEvent.press(view.getByText(buttonLabel));
    });
  }
}

async function focusResultsScreen() {
  const callback = mockUseFocusEffect.mock.calls.at(-1)[0];
  let cleanup;
  await act(async () => {
    cleanup = callback();
  });
  return cleanup;
}
