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
describe('assessment edge workflows',()=>{
  test('handles account loading, guest navigation and symptom landing actions',async()=>{
    mockLoading=true;
    let view=await render(el(Landing,{type:'cas'}));
    expect(view.getByLabelText('Loading account')).toBeTruthy();
    await view.unmount();
    mockLoading=false; mockOwner=null;
    view=await render(el(Landing,{type:'cas'}));
    await press(view,'Sign in');
    expect(mockRouter.push).toHaveBeenCalledWith('/(auth)/login');
    await press(view,'Back to Track');
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/track');
    await view.unmount();
    mockOwner=owner;
    view=await render(el(Landing,{type:'symptom'}));
    await press(view,'Begin or resume assessment');
    expect(mockRouter.push).toHaveBeenCalledWith('/track/sassessment/symptomtest');
    await press(view,'Back to Track');
    expect(mockRouter.dismissTo).toHaveBeenCalledTimes(2);
  });
  test('recovers failed draft load and allows discard of an invalid draft',async()=>{
    jest.spyOn(s,'getDraft').mockRejectedValueOnce(new Error('unavailable'));
    const view=await quiz('cas');
    await text(view,'Unable to load the saved draft.');
    await press(view,'Retry'); await text(view,'Question 1/2');
    await view.unmount();
    await s.saveDraft(owner,'cas',{...draft,choices:['invalid']});
    const invalid=await quiz('cas');
    await text(invalid,'Unable to load the saved draft.');
    await press(invalid,'Discard saved draft');
    await confirm('Discard');
    await text(invalid,'Question 1/2');
    expect(await s.getDraft(owner,'cas')).toBeNull();
  });
  test('reports discard failure and allows exit from failed load',async()=>{
    await s.saveDraft(owner,'cas',{...draft,choices:[]});
    jest.spyOn(s,'clearDraft').mockRejectedValueOnce(new Error('unavailable'));
    const view=await quiz('cas');
    await text(view,'Unable to load the saved draft.');
    await press(view,'Discard saved draft'); await confirm('Discard');
    await waitFor(()=>expect(Alert.alert).toHaveBeenCalledWith('Unable to update draft'));
    await press(view,'Exit assessment');
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/track');
  });
  test('hardware back opens exit confirmation, discard clears only its draft',async()=>{
    const back=jest.spyOn(BackHandler,'addEventListener').mockImplementation(()=>({remove:jest.fn()}));
    await s.saveDraft(owner,'cas',{...draft,reviewing:false});
    await s.saveDraft(owner,'symptom',draft);
    const view=await quiz('cas'); await text(view,'Question 1/2');
    await act(async()=>{expect(back.mock.calls.at(-1)[1]()).toBe(true);});
    expect(Alert.alert.mock.calls.at(-1)[2][0].text).toBe('Keep answering');
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    await press(view,'Exit assessment'); await confirm('Discard');
    await waitFor(()=>expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/track'));
    expect(await s.getDraft(owner,'cas')).toBeNull();
    expect(await s.getDraft(owner,'symptom')).toEqual(draft);
  });
  test('failed exit does not navigate and preserves draft for retry',async()=>{
    const view=await quiz('cas'); await text(view,'Question 1/2');
    await press(view,'Yes');
    jest.spyOn(s,'saveDraft').mockRejectedValueOnce(new Error('write failed'));
    await press(view,'Exit assessment'); await confirm('Save and exit');
    await waitFor(()=>expect(Alert.alert).toHaveBeenCalledWith('Unable to update draft','Please try again.'));
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    await press(view,'Exit assessment'); await confirm('Save and exit');
    await waitFor(()=>expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/track'));
    expect((await s.getDraft(owner,'cas')).choices).toEqual(['Yes',null]);
  });
  test('failed checkpoint keeps the question and permits retry',async()=>{
    const view=await quiz('cas'); await text(view,'Question 1/2'); await press(view,'Yes');
    jest.spyOn(s,'saveDraft').mockRejectedValueOnce(new Error('disk full'));
    await press(view,'Next');
    await waitFor(()=>expect(Alert.alert).toHaveBeenCalledWith('Unable to update draft','disk full'));
    expect(view.getByText('Question 1/2')).toBeTruthy();
    await press(view,'Next'); await text(view,'Question 2/2');
  });
  test('edits a reviewed answer, retries a failed submit and saves symptom result without score',async()=>{
    await s.saveDraft(owner,'symptom',draft);
    const view=await quiz('symptom'); await text(view,'Submit');
    await fireEvent.press(view.getAllByText('Edit answer')[0]); await text(view,'Question 1/2');
    await press(view,'No'); await press(view,'Review answers'); await text(view,'Submit');
    await press(view,'Previous'); await text(view,'Question 2/2');
    await press(view,'Review answers'); await text(view,'Submit');
    jest.spyOn(s,'save').mockRejectedValueOnce(new Error('write failed'));
    await press(view,'Submit');
    await waitFor(()=>expect(Alert.alert).toHaveBeenCalledWith('Unable to save assessment','write failed'));
    expect(mockRouter.replace).not.toHaveBeenCalled();
    await press(view,'Submit');
    await waitFor(()=>expect(mockRouter.replace).toHaveBeenCalledWith({pathname:'/track/sassessment/symptomresult',params:{id:expect.any(String)}}));
    const results=await s.getAll(owner);
    expect(results.symptom).toHaveLength(1);
    expect(results.symptom[0].answers.map(a=>a.answer)).toEqual(['No','No']);
    expect(results.symptom[0]).not.toHaveProperty('score');
    expect(await s.getDraft(owner,'symptom')).toBeNull();
    await press(view,'Exit assessment');
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/track');
  });
  test('ignores a stale draft response after account epoch changes',async()=>{
    let resolve;
    jest.spyOn(s,'getDraft').mockReturnValueOnce(new Promise(r=>{resolve=r;}));
    const view=await quiz('cas');
    expect(view.getByLabelText('Loading assessment')).toBeTruthy();
    mockEpoch++;
    await act(async()=>{resolve(draft);});
    expect(view.queryByText('Submit')).toBeNull();
    expect(view.queryByText('Pain?')).toBeNull();
    await view.unmount();
  });
  test('result load retry, missing route id and history navigation',async()=>{
    const saved=makeResult('symptom',questions,['Yes','No'],'symptom-id','2026-12-01');
    await s.save(owner,saved);
    mockSearchParams={id:['invalid']};
    let view=await render(el(Result,{type:'symptom'})); await text(view,'Result not available'); await view.unmount();
    mockSearchParams={id:saved.id};
    jest.spyOn(s,'get').mockRejectedValueOnce(new Error('read failure'));
    view=await render(el(Result,{type:'symptom'})); await text(view,'Unable to load result');
    await press(view,'Retry'); await text(view,'Assessment Completed');
    expect(view.getByText('Pain?')).toBeTruthy();
    expect(view.queryByText(/Self-reported score:/)).toBeNull();
    await press(view,'View history'); expect(mockRouter.replace).toHaveBeenCalledWith('/track/storage/review');
  });
  test('history date filters, category navigation, explicit sharing and category deletion',async()=>{
    const old=makeResult('cas',questions,['Yes','No'],'old','2000-01-01');
    const recent=makeResult('cas',questions,['Yes','Yes'],'recent',new Date().toISOString());
    const symptom=makeResult('symptom',questions,['No','Yes'],'symptom',new Date().toISOString());
    await s.save(owner,old); await s.save(owner,recent); await s.save(owner,symptom);
    const share=jest.spyOn(Share,'share').mockResolvedValue({action:'sharedAction'});
    const view=await render(el(History)); await text(view,'Recent self-reported scores');
    expect(view.getAllByText('View answers')).toHaveLength(2);
    await press(view,'Show last 30 days');
    await waitFor(()=>expect(view.getAllByText('View answers')).toHaveLength(1));
    await press(view,'Show all dates'); await waitFor(()=>expect(view.getAllByText('View answers')).toHaveLength(2));
    await press(view,'Symptom Assessment'); await waitFor(()=>expect(view.getAllByText('View answers')).toHaveLength(1));
    await press(view,'View answers'); await press(view,'Share result');
    expect(share).not.toHaveBeenCalled(); await confirm('Share');
    expect(share).toHaveBeenCalledWith({message:expect.stringContaining('TED symptom self-report')});
    await press(view,'Hide answers'); expect(view.queryByText('Pain?')).toBeNull();
    await press(view,'Delete results of this type'); await confirm('Delete'); await text(view,'No saved results yet.');
    expect((await s.getAll(owner)).cas).toHaveLength(2);
    await press(view,'CAS Assessment'); await text(view,'Recent self-reported scores');
    await press(view,'Back to Track'); expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/track');
  });
});

describe('history error recovery',()=>{
  test('retries failed history load without deleting records',async()=>{
    const saved=makeResult('cas',questions,['Yes','No'],'saved','2026-12-01');
    await s.save(owner,saved);
    jest.spyOn(s,'getAll').mockRejectedValueOnce(new Error('read failure'));
    const view=await render(el(History)); await text(view,'Unable to load saved results.');
    await press(view,'Retry'); await text(view,'View answers');
    expect(await s.getAll(owner)).toEqual({cas:[saved],symptom:[]});
  });
  test('confirmed reset repairs malformed local history without touching another account',async()=>{
    const base='ted.track.v3.'+Array.from(owner).map(c=>c.codePointAt(0).toString(16).padStart(6,'0')).join('');
    const saved=makeResult('cas',questions,['Yes','No'],'other','2026-12-01');
    await s.save('other-owner',saved);
    mockData.set(base+'.active','a'); mockData.set(base+'.a.count','1'); mockData.set(base+'.a.0','{broken');
    const view=await render(el(History)); await text(view,'Unable to load saved results.');
    await press(view,'Delete all local assessments and drafts');
    await confirm('Delete'); await text(view,'No saved results yet.');
    expect(await s.getAll('other-owner')).toEqual({cas:[saved],symptom:[]});
  });
});
