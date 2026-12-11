/* global jest, describe, test, expect, beforeEach */
jest.mock('../src/i18n/LanguageContext',()=>({useLanguage:()=>({language:'en',t:x=>x,tr:x=>x})}));
jest.mock('../src/contexts/AccessibilityContext',()=>({useAccessibility:()=>({fontScale:1,highContrast:false,reduceMotion:false})}));
jest.mock('../src/services/sessionTokens',()=>({sessionGeneration:jest.fn(),subscribeSessionInvalidation:jest.fn()}));
jest.mock('expo-document-picker',()=>({getDocumentAsync:jest.fn()}));
jest.mock('expo-file-system',()=>({Paths:{cache:{uri:'file:///cache/'}},File:jest.fn()}));
jest.mock('../src/features/health/api/apiLabs',()=>({uploadLabPdf:jest.fn()}));
const React=require('react');
const {render,fireEvent,waitFor,act}=require('@testing-library/react-native');
const picker=require('expo-document-picker');
const fs=require('expo-file-system');
const tokens=require('../src/services/sessionTokens');
const {uploadLabPdf}=require('../src/features/health/api/apiLabs');
const Upload=require('../src/features/health/components/labs/lab-pdf-upload').default;
let epoch,listener,remove;
const asset={uri:'file:///cache/test.pdf',name:'test.pdf',size:42};
const response={message:'Synthetic extraction'};
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};}
async function mount(props={}){return render(React.createElement(Upload,{getToken:async()=> 'token',onUploadSuccess:jest.fn(),...props}));}
const press=(v,t='Upload Lab Report')=>fireEvent.press(v.getByText(t));
beforeEach(()=>{
  epoch=1;listener=undefined;remove=jest.fn();
  tokens.sessionGeneration.mockImplementation(()=>epoch);
  tokens.subscribeSessionInvalidation.mockImplementation(cb=>{listener=cb;return ()=>{};});
  picker.getDocumentAsync.mockReset().mockResolvedValue({canceled:false,assets:[asset]});
  fs.File.mockReset().mockImplementation(()=>({exists:true,delete:remove}));
  uploadLabPdf.mockReset().mockResolvedValue(response);
});
describe('PDF picker, cache and session boundaries',()=>{
  test('missing token callback blocks document selection',async()=>{
    const v=await mount({getToken:undefined});await press(v);
    await v.findByText('Sign in to upload a test PDF.');
    expect(picker.getDocumentAsync).not.toHaveBeenCalled();
  });
  test('missing access token does not transmit PDF and removes cache copy',async()=>{
    const v=await mount({getToken:async()=>null});await press(v);
    await v.findByText('Sign in to upload a test PDF.');
    expect(uploadLabPdf).not.toHaveBeenCalled();expect(remove).toHaveBeenCalledTimes(1);
  });
  test('oversized document is rejected before token request or network',async()=>{
    const getToken=jest.fn();
    picker.getDocumentAsync.mockResolvedValue({canceled:false,assets:[{...asset,size:10*1024*1024+1}]});
    const v=await mount({getToken});await press(v);
    await v.findByText('PDF exceeds the 10 MB limit.');
    expect(getToken).not.toHaveBeenCalled();expect(uploadLabPdf).not.toHaveBeenCalled();expect(remove).toHaveBeenCalledTimes(1);
  });
  test('picker failure is recoverable',async()=>{
    picker.getDocumentAsync.mockRejectedValueOnce(Error('Picker failed'));
    const v=await mount();await press(v);
    await v.findByText('Picker failed');await press(v);
    await v.findByText('Synthetic extraction');
  });
  test('only the picker cache file is removed on success',async()=>{
    const done=jest.fn();const v=await mount({onUploadSuccess:done});await press(v);
    await v.findByText('Synthetic extraction');
    expect(done).toHaveBeenCalledWith(response);expect(fs.File).toHaveBeenCalledWith(asset.uri);expect(remove).toHaveBeenCalledTimes(1);
    fs.File.mockClear();remove.mockClear();
    picker.getDocumentAsync.mockResolvedValue({canceled:false,assets:[{...asset,uri:'file:///original/test.pdf'}]});
    await press(v);
    await waitFor(()=>expect(done).toHaveBeenCalledTimes(2));
    expect(fs.File).not.toHaveBeenCalled();expect(remove).not.toHaveBeenCalled();
  });
  test('missing cache file is not removed',async()=>{
    fs.File.mockImplementation(()=>({exists:false,delete:remove}));
    const v=await mount();await press(v);
    await v.findByText('Synthetic extraction');expect(remove).not.toHaveBeenCalled();
  });
  test('cache removal failure shows safe warning',async()=>{
    remove.mockImplementation(()=>{throw Error('disk');});
    const v=await mount();await press(v);
    await v.findByText('A temporary PDF copy could not be removed. Clear the app cache after testing.');
  });
  test('session invalidation while picker is open prevents upload',async()=>{
    const pending=deferred();picker.getDocumentAsync.mockReturnValue(pending.promise);
    const v=await mount();
    await act(async()=>{void press(v);});await v.findByText('Cancel');
    await act(async()=>{epoch++;listener(epoch);pending.resolve({canceled:false,assets:[asset]});});
    expect(uploadLabPdf).not.toHaveBeenCalled();expect(remove).toHaveBeenCalledTimes(1);
  });
  test('session invalidation during token lookup prevents network call',async()=>{
    const pending=deferred();const getToken=jest.fn(()=>pending.promise);
    const v=await mount({getToken});await act(async()=>{void press(v);});
    await waitFor(()=>expect(getToken).toHaveBeenCalled());
    await act(async()=>{epoch++;listener(epoch);pending.resolve('token');});
    expect(uploadLabPdf).not.toHaveBeenCalled();expect(remove).toHaveBeenCalledTimes(1);
  });
  test.each([false,true])('late response after unmount is discarded (reject=%s)',async fail=>{
    const pending=deferred();uploadLabPdf.mockReturnValue(pending.promise);
    const done=jest.fn();const v=await mount({onUploadSuccess:done});
    await act(async()=>{void press(v);});await waitFor(()=>expect(uploadLabPdf).toHaveBeenCalled());
    const signal=uploadLabPdf.mock.calls[0][2];await v.unmount();expect(signal.aborted).toBe(true);
    await act(async()=>{if(fail)pending.reject(Error('late'));else pending.resolve(response);});
    expect(done).not.toHaveBeenCalled();expect(remove).toHaveBeenCalledTimes(1);
  });
});
// MY_HEALTH_ROUND2_PDF
test('temporary cleanup failure after session invalidation does not notify replacement account',async()=>{
  const pending=deferred();uploadLabPdf.mockReturnValueOnce(pending.promise);
  remove.mockImplementation(()=>{throw Error('disk');});
  const done=jest.fn();const v=await mount({onUploadSuccess:done});
  await act(async()=>{void press(v);});await waitFor(()=>expect(uploadLabPdf).toHaveBeenCalled());
  await act(async()=>{epoch++;listener(epoch);pending.resolve(response);});
  expect(done).not.toHaveBeenCalled();
  expect(remove).toHaveBeenCalledTimes(1);
  expect(v.queryByText('A temporary PDF copy could not be removed. Clear the app cache after testing.')).toBeNull();
});

test('cancel retains exclusive picker lock until the in-flight operation settles',async()=>{
  const pending=deferred();uploadLabPdf.mockReturnValueOnce(pending.promise);
  const done=jest.fn();const v=await mount({onUploadSuccess:done});
  await act(async()=>{void press(v);});await waitFor(()=>expect(uploadLabPdf).toHaveBeenCalledTimes(1));
  const signal=uploadLabPdf.mock.calls[0][2];
  await press(v,'Cancel');expect(signal.aborted).toBe(true);
  await press(v,'Processing PDF...');
  expect(picker.getDocumentAsync).toHaveBeenCalledTimes(1);
  await act(async()=>pending.resolve(response));
  await v.findByText('Upload canceled.');expect(done).not.toHaveBeenCalled();
  await press(v);await waitFor(()=>expect(done).toHaveBeenCalledTimes(1));
  expect(picker.getDocumentAsync).toHaveBeenCalledTimes(2);
});
