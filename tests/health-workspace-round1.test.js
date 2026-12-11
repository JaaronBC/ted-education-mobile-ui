/* global jest, describe, test, expect, beforeEach */
jest.mock('../src/i18n/LanguageContext',()=>({useLanguage:()=>({language:'en',t:x=>x,tr:x=>x})}));
jest.mock('../src/contexts/AccessibilityContext',()=>({useAccessibility:()=>({fontScale:1,highContrast:false,reduceMotion:false})}));
jest.mock('../src/contexts/SessionContext',()=>({useSession:jest.fn()}));
jest.mock('../src/services/sessionTokens',()=>({sessionGeneration:jest.fn(),subscribeSessionInvalidation:jest.fn()}));
jest.mock('expo-secure-store',()=>({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY:'device-only',
  isAvailableAsync:jest.fn(),getItemAsync:jest.fn(),setItemAsync:jest.fn(),deleteItemAsync:jest.fn(),
}));
jest.mock('expo-router',()=>({router:{replace:jest.fn()}}));
const React=require('react');
const {Alert,Share,Text,Pressable}=require('react-native');
const {render,fireEvent,waitFor,act}=require('@testing-library/react-native');
const secure=require('expo-secure-store');
const {useSession}=require('../src/contexts/SessionContext');
const tokens=require('../src/services/sessionTokens');
const {HealthWorkspace,useHealthWorkspace,useHealthCollection}=require('../src/features/health/storage/HealthWorkspace');
const {deviceHealth}=require('../src/features/health/storage/deviceHealth');
const {emptyHealth}=require('../src/features/health/storage/healthRepository');
const Records=require('../src/app/health/records').default;
let epoch,listener,values,account,alert;
const image={id:'one',name:'Synthetic record',reportDate:'2026-12-10',location:'Test',fileName:'',fileUri:''};
const token=async()=> 'synthetic-token';
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};}
function Probe(){
  const {busy,getToken}=useHealthWorkspace();
  const [items,change]=useHealthCollection('imaging');
  return React.createElement(React.Fragment,null,
    React.createElement(Text,null,`count:${items.length}`),
    React.createElement(Text,null,busy?'busy':'idle'),
    React.createElement(Pressable,{accessibilityRole:'button',onPress:()=>{void change(()=>[image]);}},React.createElement(Text,null,'Save synthetic')),
    React.createElement(Pressable,{accessibilityRole:'button',onPress:()=>{void getToken();}},React.createElement(Text,null,'Token')));
}
const mount=async (Child=Probe)=>render(React.createElement(HealthWorkspace,null,React.createElement(Child)));
const press=async(v,t)=>fireEvent.press(v.getByText(t));
async function invalidate(next){await act(async()=>{epoch++;account=next;listener(epoch);});}
function confirm(label){const call=alert.mock.calls.at(-1);return call[2].find(b=>b.text===label).onPress;}
beforeEach(()=>{
  epoch=1;account={id:'a'};values=new Map();listener=undefined;
  useSession.mockImplementation(()=>({user:account,loading:false,getToken:token}));
  tokens.sessionGeneration.mockImplementation(()=>epoch);
  tokens.subscribeSessionInvalidation.mockImplementation(cb=>{listener=cb;return ()=>{};});
  secure.isAvailableAsync.mockReset().mockResolvedValue(true);
  secure.getItemAsync.mockReset().mockImplementation(async k=>values.get(k)??null);
  secure.setItemAsync.mockReset().mockImplementation(async(k,v)=>{values.set(k,v);});
  secure.deleteItemAsync.mockReset().mockImplementation(async k=>{values.delete(k);});
  alert=jest.spyOn(Alert,'alert').mockImplementation(()=>{});
});
describe('real HealthWorkspace and native storage adapter',()=>{
  test('loading session never opens private storage',async()=>{
    useSession.mockReturnValue({user:account,loading:true,getToken:token});
    const v=await mount();
    expect(v.getByLabelText('Checking session')).toBeTruthy();
    expect(secure.getItemAsync).not.toHaveBeenCalled();
  });
  test('loads, writes, remounts and isolates accounts using real repository',async()=>{
    const v=await mount();
    await v.findByText('count:0');
    await press(v,'Save synthetic');
    await v.findByText('count:1');
    expect(secure.setItemAsync).toHaveBeenCalledWith(expect.any(String),expect.any(String),{keychainAccessible:'device-only'});
    await invalidate({id:'b'});
    await v.findByText('count:0');
    await invalidate({id:'a'});
    await v.findByText('count:1');
    await v.unmount();
    const again=await mount();
    await again.findByText('count:1');
  });
  test('read failure is not replaced with empty data and retry recovers',async()=>{
    secure.isAvailableAsync.mockResolvedValueOnce(false);
    const v=await mount();
    await v.findByText('Unable to read protected health records. Existing records have not been replaced.');
    expect(v.queryByText('count:0')).toBeNull();
    await press(v,'Retry');
    await v.findByText('count:0');
  });
  test('write failure preserves visible state, then retry saves',async()=>{
    const v=await mount();
    await v.findByText('count:0');
    secure.setItemAsync.mockRejectedValueOnce(Error('write error'));
    await press(v,'Save synthetic');
    await waitFor(()=>expect(alert).toHaveBeenCalledWith('Health record not saved',expect.any(String)));
    expect(v.getByText('count:0')).toBeTruthy();
    await press(v,'Save synthetic');
    await v.findByText('count:1');
  });
  test('cleanup failure reports retained older copy after successful commit',async()=>{
    const v=await mount();
    await v.findByText('count:0');await press(v,'Save synthetic');await v.findByText('count:1');
    secure.deleteItemAsync.mockImplementation(async k=>{if(k.endsWith('.a.0'))throw Error('cleanup');values.delete(k);});
    await press(v,'Save synthetic');
    await waitFor(()=>expect(alert).toHaveBeenCalledWith('Saved, but cleanup incomplete',expect.any(String)));
    expect(v.getByText('count:1')).toBeTruthy();
  });
  test('pending load from previous account is ignored',async()=>{
    const pending=deferred();
    const spy=jest.spyOn(deviceHealth,'load').mockImplementationOnce(()=>pending.promise);
    const v=await mount();
    expect(v.getByLabelText('Loading health records')).toBeTruthy();
    await invalidate({id:'b'});
    await v.findByText('count:0');
    await act(async()=>pending.resolve({...emptyHealth(),imaging:[image]}));
    expect(v.getByText('count:0')).toBeTruthy();
    expect(spy).toHaveBeenCalledWith('b');
  });
  test.each([true,false])('late write result never changes replacement account (reject=%s)',async fail=>{
    const pending=deferred();
    const v=await mount();await v.findByText('count:0');
    const spy=jest.spyOn(deviceHealth,'update').mockImplementationOnce(()=>pending.promise);
    await press(v,'Save synthetic');
    await v.findByText('busy');
    await press(v,'Save synthetic');
    expect(spy).toHaveBeenCalledTimes(1);
    await invalidate({id:'b'});
    await v.findByText('count:0');
    await act(async()=>{if(fail)pending.reject(Error('late'));else pending.resolve({data:{...emptyHealth(),imaging:[image]},cleaned:true});});
    expect(v.getByText('count:0')).toBeTruthy();
    expect(alert).not.toHaveBeenCalled();
  });
});
describe('Medical Records privacy and deletion',()=>{
  test('shares only after confirmation and reports share failure',async()=>{
    const share=jest.spyOn(Share,'share').mockResolvedValue({action:'sharedAction'});
    const v=await mount(Records);await v.findByText('Local health records');
    await press(v,'Share local records');expect(share).not.toHaveBeenCalled();
    await act(async()=>confirm('Share')());
    expect(JSON.parse(share.mock.calls[0][0].message).records).toEqual(emptyHealth());
    share.mockRejectedValueOnce(Error('share'));
    await press(v,'Share local records');await act(async()=>confirm('Share')());
    await waitFor(()=>expect(alert).toHaveBeenCalledWith('Unable to share records.'));
  });
  test('old share and delete confirmations cannot act after account switch',async()=>{
    const share=jest.spyOn(Share,'share').mockResolvedValue({action:'sharedAction'});
    const update=jest.spyOn(deviceHealth,'update');
    const v=await mount(Records);await v.findByText('Local health records');
    await press(v,'Share local records');const staleShare=confirm('Share');
    await press(v,'Delete all local health records');const staleDelete=confirm('Delete');
    await invalidate({id:'b'});await v.findByText('Local health records');
    await act(async()=>{staleShare();staleDelete();});
    expect(share).not.toHaveBeenCalled();expect(update).not.toHaveBeenCalled();
  });
  test('confirmed deletion clears saved records on device',async()=>{
    await deviceHealth.update('a',()=>({...emptyHealth(),imaging:[image]}),()=>true);
    const v=await mount(Records);await v.findByText('Imaging records: 1');
    await press(v,'Delete all local health records');
    expect(v.getByText('Imaging records: 1')).toBeTruthy();
    await act(async()=>confirm('Delete')());
    await v.findByText('Imaging records: 0');
    expect(await deviceHealth.load('a')).toEqual(emptyHealth());
    expect(secure.deleteItemAsync).toHaveBeenCalled();
  });
});
// MY_HEALTH_ROUND2_WORKSPACE
test('late failed load is ignored after account replacement',async()=>{
  const pending=deferred();
  jest.spyOn(deviceHealth,'load').mockImplementationOnce(()=>pending.promise);
  const v=await mount();
  await invalidate({id:'b'});await v.findByText('count:0');
  await act(async()=>pending.reject(Error('obsolete load')));
  expect(v.getByText('count:0')).toBeTruthy();
  expect(v.queryByText('Unable to read protected health records. Existing records have not been replaced.')).toBeNull();
});
test('a late native share failure is not displayed to a replacement account',async()=>{
  const pending=deferred();
  const share=jest.spyOn(Share,'share').mockReturnValueOnce(pending.promise);
  const v=await mount(Records);await v.findByText('Local health records');
  await press(v,'Share local records');await act(async()=>confirm('Share')());
  expect(share).toHaveBeenCalledTimes(1);
  await invalidate({id:'b'});await v.findByText('Local health records');
  await act(async()=>pending.reject(Error('obsolete share')));
  expect(alert).not.toHaveBeenCalledWith('Unable to share records.');
});
test('protected context cannot be used outside its provider',async()=>{
  // Error boundary makes the negative render contract observable without an uncaught error.
  class Boundary extends React.Component {
    constructor(props){super(props);this.state={error:null};}
    static getDerivedStateFromError(error){return {error};}
    render(){return this.state.error?React.createElement(Text,null,this.state.error.message):this.props.children;}
  }
  const v=await render(React.createElement(Boundary,null,React.createElement(Probe)));
  expect(v.getByText('Health workspace is missing.')).toBeTruthy();
});
