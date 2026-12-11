/* global jest, describe, test, expect, beforeEach */

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  dismissTo: jest.fn(),
};
let mockOwner = "owner-a";
let mockEpoch = 1;
const mockSecureValues = new Map();
const mockSet = jest.fn(async (k,v) => { mockSecureValues.set(k,v); });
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
    useFocusEffect: (callback) => require('react').useEffect(callback, [callback]),
    useLocalSearchParams: () => mockSearchParams,
    useRouter: () => mockRouter,
  };
});

jest.mock('../src/i18n/LanguageContext', () => { const t = key => key; return { useLanguage: () => ({ t }) }; });

jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device',
  isAvailableAsync: jest.fn(async () => true),
  getItemAsync: jest.fn(async k => mockSecureValues.get(k) ?? null),
  setItemAsync: (...args) => mockSet(...args),
  deleteItemAsync: jest.fn(async k => { mockSecureValues.delete(k); }),
}));
jest.mock('../src/contexts/SessionContext', () => ({ useSession: () => ({ user: mockOwner ? { id: mockOwner } : null, loading: false, isAuthenticated: Boolean(mockOwner) }) }));
jest.mock('../src/services/sessionTokens', () => ({ sessionGeneration: () => mockEpoch }));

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
const { Alert } = require('react-native');
const { act, fireEvent, render, waitFor } = require('@testing-library/react-native');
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

const { makeResult, validDraft } = require('../src/features/track/assessmentModel');
const DisclaimerCard = require('../src/components/track/DisclaimerCard').default;
const question = { component: 'Pain', question: 'Pain?', options: ['Yes', 'No'], value: 'Yes' };
const result = (id, answer = 'Yes') => makeResult('cas', [question], [answer], id, '2026-12-01T12:00:00.000Z');

beforeEach(() => {
  jest.clearAllMocks();
  mockSecureValues.clear(); mockOwner = 'owner-a'; mockEpoch = 1; mockSearchParams = {};
  mockSet.mockImplementation(async (k,v) => { mockSecureValues.set(k,v); });
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

describe('protected assessment storage', () => {
  test('isolates accounts and serializes simultaneous writes', async () => {
    await Promise.all([ResultStorage.save('owner-a', result('1')), ResultStorage.save('owner-a', result('2', 'No')), ResultStorage.save('owner-b', result('3'))]);
    expect((await ResultStorage.getAll('owner-a')).cas.map(r => r.id)).toEqual(['1','2']);
    expect((await ResultStorage.getAll('owner-b')).cas.map(r => r.id)).toEqual(['3']);
    expect(await ResultStorage.get('owner-b','cas','1')).toBeNull();
    await ResultStorage.remove('owner-a','cas','1');
    expect((await ResultStorage.getAll('owner-a')).cas.map(r => r.id)).toEqual(['2']);
    await ResultStorage.clearAll('owner-a');
    expect(await ResultStorage.getAll('owner-a')).toEqual({ cas: [], symptom: [] });
    expect((await ResultStorage.getAll('owner-b')).cas).toHaveLength(1);
  });
  test('saves drafts, commits results and removes draft atomically, deduplicates submission', async () => {
    const draft = { version: 1, choices: ['Yes'], index: 0, reviewing: true };
    await ResultStorage.saveDraft('owner-a','cas',draft);
    expect(await ResultStorage.getDraft('owner-a','cas')).toEqual(draft);
    await ResultStorage.save('owner-a',result('1'));
    await ResultStorage.save('owner-a',result('1'));
    expect(await ResultStorage.getDraft('owner-a','cas')).toBeNull();
    expect((await ResultStorage.getAll('owner-a')).cas).toHaveLength(1);
  });
  test('interrupted write keeps last committed data', async () => {
    await ResultStorage.save('owner-a',result('1'));
    mockSet.mockRejectedValueOnce(new Error('disk full'));
    await expect(ResultStorage.save('owner-a',result('2'))).rejects.toThrow('disk full');
    expect((await ResultStorage.getAll('owner-a')).cas.map(r => r.id)).toEqual(['1']);
    await ResultStorage.save('owner-a',result('2'));
    expect((await ResultStorage.getAll('owner-a')).cas).toHaveLength(2);
  });
  test('rejects invalid score, validates drafts and recalculates changed answers', async () => {
    expect(result('x','No').score).toBe(0);
    expect(result('x','Yes').score).toBe(1);
    expect(validDraft({ version: 1, choices: ['Maybe'], index: 0, reviewing: false }, [question])).toBe(false);
    expect(() => makeResult('cas',[question],[null],'1','2026-12-01')).toThrow();
    await expect(ResultStorage.save('owner-a',{...result('x'),score: 9})).rejects.toThrow('Assessment result is invalid.');
  });
});

describe('assessment navigation', () => {
  test('disclaimer uses a supported role', async () => {
    const view = await render(React.createElement(DisclaimerCard,{name:'Disclaimer',description:'Not a diagnosis',accessibilityLabel:'Disclaimer'}));
    expect(view.getByLabelText('Disclaimer').props.accessibilityRole).toBe('none');
  });
  test('requires sign-in and renders the two landing screens', async () => {
    mockOwner = null;
    const guest = await render(React.createElement(CasLanding));
    expect(guest.getByText('Sign in to track your health')).toBeTruthy();
    await guest.unmount(); mockOwner = 'owner-a';
    const cas = await render(React.createElement(CasLanding));
    await fireEvent.press(cas.getByText('Begin or resume assessment'));
    expect(router.push).toHaveBeenCalledWith('/track/assessment/castest');
    await cas.unmount();
    const symptom = await render(React.createElement(SymptomLanding));
    expect(symptom.getByText('Symptom Assessment')).toBeTruthy();
  });
  test('allows previous, edits, review, submission and routes by ID only', async () => {
    const view = await render(React.createElement(CasQuiz));
    await waitFor(() => expect(view.getByText('Question 1/10')).toBeTruthy());
    await choose(view,'Yes','Next','Question 2/10');
    await fireEvent.press(view.getByText('Previous'));
    await waitFor(() => expect(view.getByText('Question 1/10')).toBeTruthy());
    await choose(view,'No','Next','Question 2/10');
    for(let i=1;i<10;i++) await choose(view,'Yes',i===9?'Review answers':'Next', i===9?'Submit':`Question ${i+2}/10`);
    await fireEvent.press(view.getByText('Submit'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith({pathname:'/track/assessment/casresult',params:{id:expect.any(String)}}));
    const saved = (await ResultStorage.getAll('owner-a')).cas[0];
    expect(saved.score).toBe(9); expect(saved.answers[0].answer).toBe('No');
    await view.unmount();
    mockSearchParams = {id:saved.id};
    const completed = await render(React.createElement(CasResults));
    await waitFor(() => expect(completed.getByText('Self-reported score: 9/10')).toBeTruthy());
    await fireEvent.press(completed.getByText('Back to Track'));
    expect(router.dismissTo).toHaveBeenCalledWith('/(tabs)/track');
  });
  test('saves progress on exit and resumes the symptom assessment', async () => {
    const view = await render(React.createElement(SymptomQuiz));
    await waitFor(() => expect(view.getByText('Question 1/12')).toBeTruthy());
    await choose(view,'Mild','Next','Question 2/12');
    await fireEvent.press(view.getByText('Exit assessment'));
    const choices = Alert.alert.mock.calls.at(-1)[2];
    expect(choices.map(a=>a.text)).toEqual(['Keep answering','Discard','Save and exit']);
    await act(async () => choices[2].onPress());
    await waitFor(() => expect(router.dismissTo).toHaveBeenCalledWith('/(tabs)/track'));
    await view.unmount();
    const resumed = await render(React.createElement(SymptomQuiz));
    await waitFor(() => expect(resumed.getByText('Question 2/12')).toBeTruthy());
  });
  test('malformed or foreign result id does not crash or expose answers', async () => {
    await ResultStorage.save('owner-b',result('foreign'));
    mockSearchParams = { id:'foreign', answers:'{broken' };
    const view = await render(React.createElement(CasResults));
    await waitFor(() => expect(view.getByText('Result not available')).toBeTruthy());
    expect(view.queryByText('Pain?')).toBeNull();
    await view.unmount();
    const symptom = await render(React.createElement(SymptomResults));
    await waitFor(() => expect(symptom.getByText('Result not available')).toBeTruthy());
  });
  test('history collapses answers and allows individual deletion', async () => {
    await ResultStorage.save('owner-a',result('1'));
    const view = await render(React.createElement(ResultsReview));
    await waitFor(() => expect(view.getByText('View answers')).toBeTruthy());
    expect(view.queryByText('Pain?')).toBeNull();
    await fireEvent.press(view.getByText('View answers'));
    expect(view.getByText('Pain?')).toBeTruthy();
    await fireEvent.press(view.getByText('Delete this result'));
    const buttons = Alert.alert.mock.calls.at(-1)[2];
    await act(async () => buttons[1].onPress());
    await waitFor(() => expect(view.getByText('No saved results yet.')).toBeTruthy());
  });
});
async function choose(view, option, button, expected) {
  await waitFor(() => {
    const radio = view.getByRole('radio', {name: option});
    expect(radio.props.accessibilityState.disabled).toBe(false);
  });

  await fireEvent.press(view.getByRole('radio', {name: option}));

  await waitFor(() => {
    const radio = view.getByRole('radio', {name: option});
    expect(radio.props.accessibilityState.checked).toBe(true);

    const next = view.getByRole('button', {name: button});
    expect(next.props.accessibilityState.disabled).toBe(false);
  });

  await fireEvent.press(view.getByRole('button', {name: button}));

  await waitFor(() => {
    expect(view.getByText(expected)).toBeTruthy();
  });
}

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

