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
const React = require('react');
const {Alert, BackHandler, Share} = require('react-native');
const {act,fireEvent,render,waitFor} = require('@testing-library/react-native');
const {ResultStorage:s} = require('../src/features/track/resultstorage');
const {makeResult} = require('../src/features/track/assessmentModel');
const Flow = require('../src/features/track/AssessmentFlow').default;
const Landing = require('../src/features/track/AssessmentLanding').default;
const Result = require('../src/features/track/AssessmentResult').default;
const History = require('../src/app/track/storage/review').default;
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
const confirm=async(label)=>{
  const buttons=Alert.alert.mock.calls.at(-1)[2];
  const action=buttons.find(button=>button.text===label);
  expect(action).toBeDefined();
  await act(async()=>{await action.onPress();});
};
beforeEach(()=>{
  mockData.clear(); mockOwner=owner; mockEpoch=1; mockLoading=false; mockSearchParams={};
  jest.spyOn(Alert,'alert').mockImplementation(()=>{});
});

const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const hardware=()=>jest.spyOn(BackHandler,'addEventListener').mockImplementation(()=>({remove:jest.fn()}));
async function seed(){const saved=makeResult('cas',questions,['Yes','No'],'saved','2026-12-01');await s.save(owner,saved);return saved;}
describe('remaining assessment failure paths',()=>{
  test('stale failed draft load does not display another session error',async()=>{
    const pending=deferred();jest.spyOn(s,'getDraft').mockReturnValueOnce(pending.promise);
    const v=await quiz('cas');await v.unmount();
    await act(async()=>pending.reject(new Error('stale')));
    expect(Alert.alert).not.toHaveBeenCalled();
  });
  test('checkpoint rejects non-Error and preserves current answer',async()=>{
    const v=await quiz('cas');await text(v,'Question 1/2');await press(v,'Yes');
    jest.spyOn(s,'saveDraft').mockRejectedValueOnce('failure');
    await press(v,'Next');await waitFor(()=>expect(Alert.alert).toHaveBeenCalledWith('Unable to update draft','Please try again.'));
    expect(v.getByText('Question 1/2')).toBeTruthy();
  });
  test('submit rejects non-Error and never navigates',async()=>{
    await s.saveDraft(owner,'cas',draft);
    const v=await quiz('cas');await text(v,'Submit');
    jest.spyOn(s,'save').mockRejectedValueOnce('failure');
    await press(v,'Submit');await waitFor(()=>expect(Alert.alert).toHaveBeenCalledWith('Unable to save assessment','Please try again.'));
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
  test('session changes during checkpoint prevent late navigation or state update',async()=>{
    const v=await quiz('cas');await text(v,'Question 1/2');await press(v,'Yes');
    const pending=deferred();jest.spyOn(s,'saveDraft').mockReturnValueOnce(pending.promise);
    await press(v,'Next');
    mockEpoch++;await act(async()=>pending.resolve());
    expect(v.getByText('Question 1/2')).toBeTruthy();expect(mockRouter.replace).not.toHaveBeenCalled();
  });
  test('session changes during submit prevent stale navigation',async()=>{
    await s.saveDraft(owner,'cas',draft);
    const v=await quiz('cas');await text(v,'Submit');
    const pending=deferred();jest.spyOn(s,'save').mockReturnValueOnce(pending.promise);
    await press(v,'Submit');mockEpoch++;await act(async()=>pending.resolve());
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
  test('stale exit confirmation cannot write to storage',async()=>{
    const v=await quiz('cas');await text(v,'Question 1/2');await press(v,'Exit assessment');
    const save=jest.spyOn(s,'saveDraft');mockEpoch++;await confirm('Save and exit');
    expect(save).not.toHaveBeenCalled();expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });
  test('hardware back during pending draft checkpoint does not exit',async()=>{
    const back=hardware();const v=await quiz('cas');await text(v,'Question 1/2');await press(v,'Yes');
    const pending=deferred();jest.spyOn(s,'saveDraft').mockReturnValueOnce(pending.promise);
    await press(v,'Next');await act(async()=>expect(back.mock.calls.at(-1)[1]()).toBe(true));
    expect(Alert.alert).not.toHaveBeenCalled();await act(async()=>pending.resolve());await text(v,'Question 2/2');
  });
  test('result hardware back returns to track',async()=>{
    const back=hardware();const saved=await seed();mockSearchParams={id:saved.id};
    const v=await render(el(Result,{type:'cas'}));await text(v,'Assessment Completed');
    await act(async()=>expect(back.mock.calls.at(-1)[1]()).toBe(true));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/track');
  });
  test.each([true,false])('result ignores late load after unmount (success=%s)',async success=>{
    const pending=deferred();jest.spyOn(s,'get').mockReturnValueOnce(pending.promise);
    const v=await render(el(Result,{type:'cas'}));await v.unmount();
    await act(async()=>{if(success)pending.resolve(null);else pending.reject(new Error('late'));});
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});
describe('remaining history failure paths',()=>{
  test('CAS share includes score and reports share rejection',async()=>{
    await seed();const share=jest.spyOn(Share,'share').mockRejectedValue(new Error('failed'));
    const v=await render(el(History));await text(v,'View answers');await press(v,'View answers');await press(v,'Share result');await confirm('Share');
    await waitFor(()=>expect(Alert.alert).toHaveBeenCalledWith('Unable to share result'));
    expect(share).toHaveBeenCalledWith({message:expect.stringContaining('Self-reported score: 1/2')});
  });
  test.each([new Error('delete failed'),'failure'])('failed removal preserves history (%s)',async error=>{
    await seed();const v=await render(el(History));await text(v,'View answers');
    jest.spyOn(s,'remove').mockRejectedValueOnce(error);
    await press(v,'View answers');await press(v,'Delete this result');await confirm('Delete');
    await waitFor(()=>expect(Alert.alert).toHaveBeenCalledWith('Unable to delete results',error instanceof Error?error.message:'Please try again.'));
    await text(v,'View answers');expect((await s.getAll(owner)).cas).toHaveLength(1);
  });
  test('reset failure is visible and can retry',async()=>{
    jest.spyOn(s,'getAll').mockRejectedValueOnce(new Error('read failed'));
    jest.spyOn(s,'clearAll').mockRejectedValueOnce(new Error('clear failed'));
    const v=await render(el(History));await text(v,'Unable to load saved results.');
    await press(v,'Delete all local assessments and drafts');await confirm('Delete');
    await waitFor(()=>expect(Alert.alert).toHaveBeenCalledWith('Unable to delete results'));
    await press(v,'Delete all local assessments and drafts');await confirm('Delete');await text(v,'No saved results yet.');
  });
  test('stale share and deletion confirmations are blocked',async()=>{
    await seed();const share=jest.spyOn(Share,'share').mockResolvedValue({action:'sharedAction'});const remove=jest.spyOn(s,'remove');
    const v=await render(el(History));await text(v,'View answers');await press(v,'View answers');await press(v,'Share result');mockEpoch++;await confirm('Share');expect(share).not.toHaveBeenCalled();
    await press(v,'Delete this result');await confirm('Delete');expect(remove).not.toHaveBeenCalled();
  });
  test.each([true,false])('history ignores late initial response after unmount (success=%s)',async success=>{
    const pending=deferred();jest.spyOn(s,'getAll').mockReturnValueOnce(pending.promise);
    const v=await render(el(History));await v.unmount();
    await act(async()=>{if(success)pending.resolve({cas:[],symptom:[]});else pending.reject(new Error('late'));});
    expect(Alert.alert).not.toHaveBeenCalled();
  });
  test('hardware back on history returns to Track',async()=>{
    const back=hardware();const v=await render(el(History));await text(v,'No saved results yet.');
    await act(async()=>expect(back.mock.calls.at(-1)[1]()).toBe(true));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/track');
  });
});

describe('final assessment lifecycle checks', () => {
  test.each([true,false])('stale exit completion cannot navigate or alert (%s)', async success => {
    const v=await quiz('cas'); await text(v,'Question 1/2');
    const pending=deferred(); jest.spyOn(s,'saveDraft').mockReturnValueOnce(pending.promise);
    await press(v,'Exit assessment'); await confirm('Save and exit');
    mockEpoch++;
    const alerts=Alert.alert.mock.calls.length;
    await act(async()=>{if(success)pending.resolve();else pending.reject(new Error('late'));});
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledTimes(alerts);
  });
  test('late submit rejection cannot alert a replacement session', async () => {
    await s.saveDraft(owner,'cas',draft);
    const v=await quiz('cas');await text(v,'Submit');
    const pending=deferred();jest.spyOn(s,'save').mockReturnValueOnce(pending.promise);
    await press(v,'Submit');mockEpoch++;
    await act(async()=>pending.reject(new Error('late')));
    expect(Alert.alert).not.toHaveBeenCalled();expect(mockRouter.replace).not.toHaveBeenCalled();
  });
  test('late checkpoint rejection cannot alert a replacement session', async () => {
    const v=await quiz('cas');await text(v,'Question 1/2');await press(v,'Yes');
    const pending=deferred();jest.spyOn(s,'saveDraft').mockReturnValueOnce(pending.promise);
    await press(v,'Next');mockEpoch++;
    await act(async()=>pending.reject(new Error('late')));
    expect(Alert.alert).not.toHaveBeenCalled();expect(mockRouter.replace).not.toHaveBeenCalled();
  });
  test('last question does not review when an earlier answer is missing', async () => {
    await s.saveDraft(owner,'cas',{version:1,choices:[null,'No'],index:1,reviewing:false});
    const v=await quiz('cas');await text(v,'Question 2/2');await press(v,'Review answers');
    expect(v.getByText('Question 2/2')).toBeTruthy();expect(v.queryByText('Submit')).toBeNull();
  });
  test('discard completion after session changes cannot restore another session draft', async () => {
    jest.spyOn(s,'getDraft').mockRejectedValueOnce(new Error('bad draft'));
    const pending=deferred();jest.spyOn(s,'clearDraft').mockReturnValueOnce(pending.promise);
    const v=await quiz('cas');await text(v,'Unable to load the saved draft.');
    await press(v,'Discard saved draft');await confirm('Discard');mockEpoch++;
    await act(async()=>pending.resolve());
    expect(v.getByText('Unable to load the saved draft.')).toBeTruthy();
  });
});
describe('final history lifecycle checks', () => {
  test.each([true,false])('late delete completion cannot update history or alert (%s)', async success => {
    await seed();const v=await render(el(History));await text(v,'View answers');
    const pending=deferred();jest.spyOn(s,'remove').mockReturnValueOnce(pending.promise);
    await press(v,'View answers');await press(v,'Delete this result');await confirm('Delete');
    const alerts=Alert.alert.mock.calls.length;mockEpoch++;
    await act(async()=>{if(success)pending.resolve();else pending.reject(new Error('late'));});
    expect(Alert.alert).toHaveBeenCalledTimes(alerts);
  });
  test('late share rejection does not alert replacement session', async () => {
    await seed();const v=await render(el(History));await text(v,'View answers');
    const pending=deferred();jest.spyOn(Share,'share').mockReturnValueOnce(pending.promise);
    await press(v,'View answers');await press(v,'Share result');await confirm('Share');
    const alerts=Alert.alert.mock.calls.length;mockEpoch++;
    await act(async()=>pending.reject(new Error('late')));
    expect(Alert.alert).toHaveBeenCalledTimes(alerts);
  });
  test('stale damaged-storage reset confirmation cannot delete data', async () => {
    jest.spyOn(s,'getAll').mockRejectedValueOnce(new Error('bad'));
    const clear=jest.spyOn(s,'clearAll');
    const v=await render(el(History));await text(v,'Unable to load saved results.');
    await press(v,'Delete all local assessments and drafts');mockEpoch++;await confirm('Delete');
    expect(clear).not.toHaveBeenCalled();
  });
  test.each([true,false])('late damaged-storage reset cannot update replacement session (%s)', async success => {
    jest.spyOn(s,'getAll').mockRejectedValueOnce(new Error('bad'));
    const pending=deferred();jest.spyOn(s,'clearAll').mockReturnValueOnce(pending.promise);
    const v=await render(el(History));await text(v,'Unable to load saved results.');
    await press(v,'Delete all local assessments and drafts');await confirm('Delete');
    const alerts=Alert.alert.mock.calls.length;mockEpoch++;
    await act(async()=>{if(success)pending.resolve();else pending.reject(new Error('late'));});
    expect(Alert.alert).toHaveBeenCalledTimes(alerts);
  });
});
