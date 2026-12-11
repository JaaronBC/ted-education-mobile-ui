/* global jest, describe, test, expect, beforeEach */
const mockRouter = {push:jest.fn(),replace:jest.fn(),dismissTo:jest.fn()};
let mockOwner = 'owner-edge';
let mockEpoch = 1;
let mockLoading = false;
let mockSearchParams = {};
const mockData = new Map();
jest.mock('expo-router', () => ({
  Stack:{Screen:()=>null}, useRouter:()=>mockRouter,
  useLocalSearchParams:()=>mockSearchParams,
  useFocusEffect:cb=>require('react').useEffect(cb,[cb]),
}));
jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY:'device', isAvailableAsync:jest.fn(async()=>true),
  getItemAsync:jest.fn(async k=>mockData.get(k)??null),
  setItemAsync:jest.fn(async(k,v)=>{mockData.set(k,v);}),
  deleteItemAsync:jest.fn(async k=>{mockData.delete(k);}),
}));
jest.mock('../src/contexts/SessionContext',()=>({useSession:()=>({user:mockOwner?{id:mockOwner}:null,loading:mockLoading,isAuthenticated:Boolean(mockOwner)})}));
jest.mock('../src/services/sessionTokens',()=>({sessionGeneration:()=>mockEpoch}));
jest.mock('../src/i18n/LanguageContext',()=>{const t=k=>k;return {useLanguage:()=>({t})};});
jest.mock('../src/components/ui/AppText',()=>({AppText:require('react-native').Text}));
const mockRadios = new Map();
function mockObservedPressable(props) {
  if (props.accessibilityRole === 'radio') {
    mockRadios.set(props.children.props.children, props);
  }
  const NativePressable = jest.requireActual('react-native').Pressable;
  return require('react').createElement(NativePressable, props);
}
jest.mock('react-native', () => {
  const actual = jest.requireActual('react-native');
  const descriptors = Object.getOwnPropertyDescriptors(actual);
  // Preserve the lazily evaluated native exports without invoking unrelated getters.
  delete descriptors.Pressable;
  return Object.defineProperties({}, {
    ...descriptors,
    Pressable: {value: mockObservedPressable, enumerable: true, configurable: true},
  });
});
function queuedRadio(label) {
  const props = mockRadios.get(label);
  expect(props).toBeDefined();
  expect(typeof props.onPress).toBe('function');
  return props.onPress;
}

const React = require('react');
const {Alert} = require('react-native');
const {act,fireEvent,render,waitFor} = require('@testing-library/react-native');
const {ResultStorage:s} = require('../src/features/track/resultstorage');
// Observe the real button's callback before a busy render disables native presses.
// The real AppButton is still rendered; no React state or locks are mocked.
const mockButtons = new Map();
function mockObservedButton(props) {
  mockButtons.set(props.title, props);
  const ActualButton = jest.requireActual('../src/components/ui/app-button').default;
  return React.createElement(ActualButton, props);
}
jest.mock('../src/components/ui/app-button', () => ({__esModule: true, default: mockObservedButton}));
function queuedButton(title) {
  const props = mockButtons.get(title);
  expect(props).toBeDefined();
  expect(typeof props.onPress).toBe('function');
  return props.onPress;
}

const Flow = require('../src/features/track/AssessmentFlow').default;
const questions = [
  {component:'Pain',question:'Pain?',options:['Yes','No'],value:'Yes'},
  {component:'Redness',question:'Redness?',options:['Yes','No'],value:'Yes'},
];
const owner='owner-edge';
const draft={version:1,choices:['Yes','No'],index:0,reviewing:true};
const el=(component,props)=>React.createElement(component,props);
const quiz=type=>render(el(Flow,{type,questions}));
const text=async(view,value)=>waitFor(()=>expect(view.getByText(value)).toBeTruthy());
const press=async(view,value)=>fireEvent.press(view.getByText(value));
beforeEach(()=>{
  mockData.clear(); mockButtons.clear(); mockRadios.clear(); mockOwner=owner; mockEpoch=1; mockLoading=false; mockSearchParams={};
  jest.spyOn(Alert,'alert').mockImplementation(()=>{});
});

const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};

describe('queued assessment events and transactional guards', () => {
  test('a pending checkpoint rejects duplicate navigation and late answer changes', async () => {
    const v = await quiz('cas');
    await text(v, 'Question 1/2');
    await press(v, 'Yes');
    const next = queuedButton('Next');
    const change = queuedRadio('No');
    const pending = deferred();
    const save = jest.spyOn(s, 'saveDraft').mockReturnValueOnce(pending.promise);
    await act(async () => { next(); next(); change(); });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(owner, 'cas', expect.objectContaining({choices:['Yes',null],index:1}));
    expect(mockRadios.get('Yes').accessibilityState.checked).toBe(true);
    expect(mockRadios.get('No').accessibilityState.checked).toBe(false);
    await act(async () => { pending.resolve(); });
    await text(v, 'Question 2/2');
    await press(v, 'Previous');
    await text(v, 'Question 1/2');
    expect(mockRadios.get('Yes').accessibilityState.checked).toBe(true);
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  test('duplicate submission while saving and after completion cannot write or navigate twice', async () => {
    await s.saveDraft(owner, 'cas', draft);
    const v = await quiz('cas');
    await text(v, 'Submit');
    const submit = queuedButton('Submit');
    const pending = deferred();
    const save = jest.spyOn(s, 'save').mockReturnValueOnce(pending.promise);
    await act(async () => { submit(); submit(); });
    expect(save).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).not.toHaveBeenCalled();
    await act(async () => { pending.resolve(); });
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledTimes(1));
    await act(async () => { submit(); });
    expect(save).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
  });

  test('callbacks captured by a previous session cannot checkpoint or submit', async () => {
    await s.saveDraft(owner, 'cas', draft);
    const v = await quiz('cas');
    await text(v, 'Submit');
    const submit = queuedButton('Submit');
    const previous = queuedButton('Previous');
    const save = jest.spyOn(s, 'save');
    const checkpoint = jest.spyOn(s, 'saveDraft');
    mockEpoch++;
    await act(async () => { previous(); submit(); });
    expect(save).not.toHaveBeenCalled();
    expect(checkpoint).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});
