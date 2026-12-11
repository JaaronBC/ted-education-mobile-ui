/* global jest, describe, test, expect, beforeEach */
const React = require('react');
const ReactNative = require('react-native');
const { Alert } = ReactNative;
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

const Photography = require('../src/app/track/photography').default;
beforeEach(()=>{jest.clearAllMocks();mockButtons.clear();mockPermission={granted:true};mockMediaPermission={granted:true};mockCameraRequest.mockResolvedValue(mockPermission);mockMediaRequest.mockResolvedValue(mockMediaPermission);mockCapture.mockImplementation(async()=>({uri:'file:///cache/eye-'+mockCapture.mock.calls.length+'.jpg'}));mockExport.mockResolvedValue({});jest.spyOn(Alert,'alert').mockImplementation(()=>{});});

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

describe('queued native camera and export events', () => {
  test('not-ready capture is ignored and queued capture and flip cannot interrupt the pending camera operation', async () => {
    const v = await start();
    await press(v, 'Open Camera');
    await waitFor(() => expect(v.getByTestId('camera')).toBeTruthy());
    const premature = queuedButton('Take picture');
    expect(mockButtons.get('Take picture').disabled).toBe(true);
    await act(async () => { premature(); });
    expect(mockCapture).not.toHaveBeenCalled();
    await act(async () => v.getByTestId('camera').props.onCameraReady());
    const capture = queuedButton('Take picture');
    const flip = queuedButton('Flip camera');
    const pending = deferred();
    mockCapture.mockReturnValueOnce(pending.promise);
    await act(async () => { capture(); capture(); flip(); });
    expect(mockCapture).toHaveBeenCalledTimes(1);
    expect(v.getByTestId('camera').props.facing).toBe('back');
    await seen(v, 'Taking picture...');
    await act(async () => { pending.resolve({uri:'file:///cache/one.jpg'}); });
    await seen(v, 'Retake');
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  test('repeated export callback cannot start a second export and each validated angle is saved once', async () => {
    const v = await start();
    await all(v);
    const save = queuedButton('Save photos to library');
    const pending = deferred();
    mockExport.mockReturnValueOnce(pending.promise);
    await act(async () => { save(); save(); });
    expect(mockExport).toHaveBeenCalledTimes(1);
    await seen(v, 'Saving photos...');
    await act(async () => { pending.resolve({}); });
    await seen(v, 'Picture taking complete');
    expect(mockExport).toHaveBeenCalledTimes(6);
    expect(mockExport.mock.calls.map(([uri]) => uri)).toEqual(
      Array.from({length:6}, (_, i) => 'file:///cache/eye-' + (i+1) + '.jpg')
    );
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  test('an incomplete angle list is never exported even if a queued navigation event reaches review', async () => {
    const v = await start();
    for (let i = 0; i < 5; i++) {
      expect(mockButtons.get('Next').disabled).toBe(true);
      const next = queuedButton('Next');
      await act(async () => { next(); });
    }
    expect(mockButtons.get('Review photos').disabled).toBe(true);
    const review = queuedButton('Review photos');
    await act(async () => { review(); });
    await seen(v, 'Save photos to library');
    await press(v, 'Save photos to library');
    expect(mockExport).not.toHaveBeenCalled();
    expect(mockMediaRequest).not.toHaveBeenCalled();
    expect(v.queryByText('Picture taking complete')).toBeNull();
  });
});
