/* global jest, describe, test, expect, beforeEach */
const React = require('react');
const ReactNative = require('react-native');
const { Alert, BackHandler, Linking, Platform } = ReactNative;
const { act, fireEvent, render, waitFor } = require('@testing-library/react-native');
const mockRouter = { dismissTo: jest.fn() };
const mockCapture = jest.fn();
const mockExport = jest.fn();
const mockCameraRequest = jest.fn(async()=>mockPermission);
const mockMediaRequest = jest.fn(async()=>mockMediaPermission);
let mockMediaPermission;
let mockPermission;
const mockCamera = React.forwardRef((props, ref) => {
  React.useImperativeHandle(ref, () => ({takePictureAsync:mockCapture}));
  return React.createElement(ReactNative.View,{testID:'camera',facing:props.facing,onCameraReady:props.onCameraReady,onMountError:props.onMountError});
});
jest.mock('expo-router', () => ({useRouter:()=>mockRouter,Stack:{Screen:()=>null},useFocusEffect: cb => require('react').useEffect(cb,[cb])}));
jest.mock('expo-camera', () => ({ CameraView:mockCamera,useCameraPermissions:()=>[mockPermission,mockCameraRequest] }));
jest.mock('expo-media-library', () => ({Asset:{create:mockExport},usePermissions:()=>[mockMediaPermission,mockMediaRequest]}));
jest.mock('expo-file-system/legacy', () => ({ cacheDirectory:'file:///cache/',deleteAsync:jest.fn(async()=>{}) }));
jest.mock('../src/components/ui/AppText', () => ({AppText:require('react-native').Text}));
jest.mock('../src/i18n/LanguageContext', () => { const t = k => k; return {useLanguage:()=>({t})}; });
jest.mock('../src/contexts/SessionContext', () => ({useSession:()=>({user:null,loading:false,isAuthenticated:false})}));
jest.mock('../src/services/sessionTokens', () => ({sessionGeneration:()=>1}));
const Photography = require('../src/app/track/photography').default;
beforeEach(()=>{jest.clearAllMocks();mockPermission={granted:true};mockMediaPermission={granted:true};mockCameraRequest.mockResolvedValue(mockPermission);mockMediaRequest.mockResolvedValue(mockMediaPermission);mockCapture.mockImplementation(async()=>({uri:'file:///cache/eye-'+mockCapture.mock.calls.length+'.jpg'}));mockExport.mockResolvedValue({});jest.spyOn(Alert,'alert').mockImplementation(()=>{});});

const fs = require('expo-file-system/legacy');
const press = (v, name) => fireEvent.press(v.getByText(name));
const seen = (v, name) => waitFor(()=>expect(v.getByText(name)).toBeTruthy());
const deferred = () => {let resolve, reject; const promise = new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
async function start(){
  const v=await render(React.createElement(Photography));
  await press(v,'Continue');return v;
}
async function open(v, label='Open Camera'){
  await press(v,label);
  await waitFor(()=>expect(v.getByTestId('camera')).toBeTruthy());
  await act(async()=>v.getByTestId('camera').props.onCameraReady());
}
async function take(v,label='Open Camera'){
  await open(v,label);await press(v,'Take picture');await seen(v,'Retake');
}
async function all(v){
  for(let i=0;i<6;i++){await take(v);await press(v,i===5?'Review photos':'Next');}
  await seen(v,'Save photos to library');
}
async function confirm(label){
  const button=Alert.alert.mock.calls.at(-1)[2].find(b=>b.text===label);
  expect(button).toBeDefined();
  await act(async()=>button.onPress());
}
function hardware(){
  return jest.spyOn(BackHandler,'addEventListener').mockImplementation(()=>({remove:jest.fn()}));
}
describe('photography failure and lifecycle coverage',()=>{
  test('hardware back requests exit confirmation when permission is unknown',async()=>{
    mockPermission=null;
    const back=hardware();
    const v=await start();
    expect(v.getByLabelText('Checking camera permission')).toBeTruthy();
    await act(async()=>expect(back.mock.calls.at(-1)[1]()).toBe(true));
    expect(Alert.alert).toHaveBeenCalledWith('Leave photo session?',expect.any(String),expect.any(Array));
    await confirm('Leave');
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/track');
  });
  test('permanently denied camera permission opens settings and reports rejection',async()=>{
    mockPermission={granted:false,canAskAgain:false};
    const settings=jest.spyOn(Linking,'openSettings').mockRejectedValue(new Error('blocked'));
    const v=await start();
    await press(v,'Open Settings');
    await waitFor(()=>expect(Alert.alert).toHaveBeenCalledWith('Unable to access camera permission'));
    expect(settings).toHaveBeenCalledTimes(1);
  });
  test('camera permission request rejection is recoverable',async()=>{
    mockPermission={granted:false,canAskAgain:true};
    mockCameraRequest.mockRejectedValueOnce(new Error('permission unavailable'));
    const v=await start();
    await press(v,'Grant camera permission');
    await waitFor(()=>expect(Alert.alert).toHaveBeenCalledWith('Unable to access camera permission'));
    expect(v.getByText('Back to Track')).toBeTruthy();
  });
  test('flips twice and returns from camera and mount-error instructions',async()=>{
    const v=await start();await open(v);
    await press(v,'Flip camera');await press(v,'Flip camera');
    expect(v.getByTestId('camera').props.facing).toBe('back');
    await press(v,'Back to instructions');await seen(v,'Open Camera');
    await open(v);
    await act(async()=>v.getByTestId('camera').props.onMountError());
    await press(v,'Back to instructions');await seen(v,'Open Camera');
  });
  test('empty and rejected captures report errors, then retake replaces cached photo',async()=>{
    const v=await start();await open(v);
    mockCapture.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('capture failed'));
    await press(v,'Take picture');
    await waitFor(()=>expect(Alert.alert).toHaveBeenCalledTimes(1));
    await press(v,'Take picture');
    await waitFor(()=>expect(Alert.alert).toHaveBeenCalledTimes(2));
    mockCapture.mockResolvedValueOnce({uri:'file:///cache/first.jpg'});
    await press(v,'Take picture');await seen(v,'Retake');
    mockCapture.mockResolvedValueOnce({uri:'file:///cache/replacement.jpg'});
    await take(v,'Retake');
    expect(fs.deleteAsync).toHaveBeenCalledWith('file:///cache/first.jpg',{idempotent:true});
    await press(v,'Next');await seen(v,'Photo 2 of 6');
    await press(v,'Previous');await seen(v,'Photo 1 of 6');
  });
  test('hardware back cannot interrupt capture; late photo is discarded on unmount',async()=>{
    const back=hardware();const v=await start();await open(v);
    const pending=deferred();mockCapture.mockReturnValueOnce(pending.promise);
    await press(v,'Take picture');await seen(v,'Taking picture...');
    await act(async()=>expect(back.mock.calls.at(-1)[1]()).toBe(true));
    expect(Alert.alert).not.toHaveBeenCalled();
    await v.unmount();
    await act(async()=>pending.resolve({uri:'file:///cache/late.jpg'}));
    expect(fs.deleteAsync).toHaveBeenCalledWith('file:///cache/late.jpg',{idempotent:true});
  });
  test('late rejected capture does not alert after leaving',async()=>{
    const v=await start();await open(v);
    const pending=deferred();mockCapture.mockReturnValueOnce(pending.promise);
    await press(v,'Take picture');await seen(v,'Taking picture...');
    await v.unmount();await act(async()=>pending.reject(new Error('late')));
    expect(Alert.alert).not.toHaveBeenCalled();
  });
  test('review returns to an earlier angle and can review again',async()=>{
    const v=await start();await all(v);
    await fireEvent.press(v.getAllByText('Retake or review')[0]);
    await seen(v,'Photo 1 of 6');await press(v,'Review photos');
    await seen(v,'Save photos to library');expect(mockExport).not.toHaveBeenCalled();
  });
  test('denied media permission allows retry and settings failure is reported',async()=>{
    mockMediaPermission={granted:false};
    mockMediaRequest.mockResolvedValueOnce({granted:false,canAskAgain:true}).mockResolvedValueOnce({granted:false,canAskAgain:false}).mockResolvedValueOnce({granted:true});
    const settings=jest.spyOn(Linking,'openSettings').mockRejectedValue(new Error('blocked'));
    const v=await start();await all(v);await press(v,'Save photos to library');
    await waitFor(()=>expect(Alert.alert).toHaveBeenCalledWith('Permission needed',expect.any(String),expect.any(Array)));
    expect(mockExport).not.toHaveBeenCalled();
    await press(v,'Save photos to library');await waitFor(()=>expect(Alert.alert.mock.calls.at(-1)[2]).toHaveLength(2));
    await confirm('Open Settings');
    await waitFor(()=>expect(Alert.alert).toHaveBeenCalledWith('Unable to open settings'));
    expect(settings).toHaveBeenCalled();
    await press(v,'Save photos to library');await seen(v,'Picture taking complete');
    expect(mockExport).toHaveBeenCalledTimes(6);
  });
  test('web export is rejected without accessing photo library',async()=>{
    const v=await start();await all(v);
    const previous=Platform.OS;
    try {
      Platform.OS='web';await press(v,'Save photos to library');
      expect(Alert.alert).toHaveBeenCalledWith('Not supported',expect.any(String));
      expect(mockExport).not.toHaveBeenCalled();
    } finally {Platform.OS=previous;}
  });
  test('leaving after partial export warns saved photos remain',async()=>{
    const v=await start();await all(v);
    mockExport.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('failed'));
    await press(v,'Save photos to library');await seen(v,'Save remaining photos');
    await press(v,'Back to Track');
    expect(Alert.alert).toHaveBeenLastCalledWith('Leave photo session?',expect.stringContaining('already saved'),expect.any(Array));
    await confirm('Leave');expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/track');
  });
  test('unmount during library permission request prevents export',async()=>{
    mockMediaPermission={granted:false};
    const pending=deferred();mockMediaRequest.mockReturnValueOnce(pending.promise);
    const v=await start();await all(v);await press(v,'Save photos to library');await seen(v,'Saving photos...');
    await v.unmount();await act(async()=>pending.resolve({granted:true}));
    expect(mockExport).not.toHaveBeenCalled();
  });
  test('unmount during export does not export further photos',async()=>{
    const pending=deferred();mockExport.mockReturnValueOnce(pending.promise);
    const v=await start();await all(v);await press(v,'Save photos to library');await seen(v,'Saving photos...');
    await v.unmount();await act(async()=>pending.resolve({}));
    expect(mockExport).toHaveBeenCalledTimes(1);
  });
});

describe('final photography lifecycle checks', () => {
  test('late exit confirmation after unmount cannot navigate', async () => {
    const v = await start();
    await press(v, 'Back to Track');
    await v.unmount();
    await confirm('Leave');
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });
  test('cleanup never deletes a capture outside the app cache', async () => {
    const v = await start();
    mockCapture.mockResolvedValueOnce({uri:'file:///outside/eye.jpg'});
    await take(v);
    await v.unmount();
    expect(fs.deleteAsync).not.toHaveBeenCalled();
  });
  test('late empty capture after unmount does not alert or delete', async () => {
    const v = await start(); await open(v);
    const pending = deferred(); mockCapture.mockReturnValueOnce(pending.promise);
    await press(v,'Take picture'); await seen(v,'Taking picture...');
    await v.unmount(); await act(async()=>pending.resolve(undefined));
    expect(fs.deleteAsync).not.toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
  });
  test('unmount during last export never renders completion', async () => {
    const v = await start(); await all(v);
    const pending = deferred();
    mockExport.mockImplementation(() => mockExport.mock.calls.length === 6 ? pending.promise : Promise.resolve({}));
    await press(v,'Save photos to library');
    await waitFor(()=>expect(mockExport).toHaveBeenCalledTimes(6));
    await v.unmount(); await act(async()=>pending.resolve({}));
    expect(mockExport).toHaveBeenCalledTimes(6);
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });
  test('late rejected export does not alert after unmount', async () => {
    const v = await start(); await all(v);
    const pending = deferred(); mockExport.mockReturnValueOnce(pending.promise);
    await press(v,'Save photos to library');
    await waitFor(()=>expect(mockExport).toHaveBeenCalledTimes(1));
    await v.unmount(); await act(async()=>pending.reject(new Error('late')));
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(mockExport).toHaveBeenCalledTimes(1);
  });
});
