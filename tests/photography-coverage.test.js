/* global jest, describe, test, expect, beforeEach */
const React = require('react');
const ReactNative = require('react-native');
const { Alert } = ReactNative;
const { act, fireEvent, render, waitFor } = require('@testing-library/react-native');
const mockRouter = { dismissTo: jest.fn() };
const mockCapture = jest.fn();
const mockExport = jest.fn();
const mockCameraRequest = jest.fn(async () => mockPermission);
const mockMediaRequest = jest.fn(async () => ({granted: true, canAskAgain: true}));
let mockPermission;
const mockCamera = React.forwardRef((props, ref) => {
  React.useImperativeHandle(ref, () => ({takePictureAsync:mockCapture}));
  return React.createElement(ReactNative.View,{testID:'camera',facing:props.facing,onCameraReady:props.onCameraReady,onMountError:props.onMountError});
});
jest.mock('expo-router', () => ({useRouter:()=>mockRouter,Stack:{Screen:()=>null},useFocusEffect: cb => require('react').useEffect(cb,[cb])}));
jest.mock('expo-camera', () => ({ CameraView:mockCamera,useCameraPermissions:()=>[mockPermission,mockCameraRequest] }));
jest.mock('expo-media-library', () => ({Asset:{create:mockExport},usePermissions:()=>[{granted:true},mockMediaRequest]}));
jest.mock('expo-file-system/legacy', () => ({ cacheDirectory:'file:///cache/',deleteAsync:jest.fn(async()=>{}) }));
jest.mock('../src/components/ui/AppText', () => ({AppText:require('react-native').Text}));
jest.mock('../src/i18n/LanguageContext', () => { const t = k => k; return {useLanguage:()=>({t})}; });
jest.mock('../src/contexts/SessionContext', () => ({useSession:()=>({user:null,loading:false,isAuthenticated:false})}));
jest.mock('../src/services/sessionTokens', () => ({sessionGeneration:()=>1}));
const Photography = require('../src/app/track/photography').default;
beforeEach(()=>{jest.clearAllMocks();mockPermission={granted:true};mockCapture.mockImplementation(async()=>({uri:'file:///cache/eye-'+mockCapture.mock.calls.length+'.jpg'}));mockExport.mockResolvedValue({});jest.spyOn(Alert,'alert').mockImplementation(()=>{});});
describe('photography session',()=>{
  test('explains before requesting permission and can exit',async()=>{
    mockPermission={granted:false,canAskAgain:true};
    const view=await render(React.createElement(Photography));
    expect(view.getByText('Before Taking Photos:')).toBeTruthy();
    expect(mockCameraRequest).not.toHaveBeenCalled();
    await fireEvent.press(view.getByText('Continue'));
    await fireEvent.press(view.getByText('Grant camera permission'));
    expect(mockCameraRequest).toHaveBeenCalledTimes(1);
    await fireEvent.press(view.getByText('Back to Track'));
    const buttons=Alert.alert.mock.calls.at(-1)[2];
    await act(async()=>buttons[1].onPress());
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/track');
  });
  test('requires camera readiness again after flipping and allows retry',async()=>{
    const view=await render(React.createElement(Photography));
    await fireEvent.press(view.getByText('Continue'));
    await fireEvent.press(view.getByText('Open Camera'));
    await waitFor(()=>expect(view.getByTestId('camera')).toBeTruthy());
    await act(async()=>view.getByTestId('camera').props.onCameraReady());
    await fireEvent.press(view.getByText('Flip camera'));
    expect(view.getByTestId('camera').props.facing).toBe('front');
    await fireEvent.press(view.getByText('Take picture'));
    expect(mockCapture).not.toHaveBeenCalled();
    await act(async()=>view.getByTestId('camera').props.onMountError());
    expect(view.getByText('Camera could not be opened.')).toBeTruthy();
    await fireEvent.press(view.getByText('Retry'));
    await waitFor(()=>expect(view.getByTestId('camera')).toBeTruthy());
  });
  test('reviews all six before export, retries remaining after a partial failure',async()=>{
    const view=await render(React.createElement(Photography));
    await fireEvent.press(view.getByText('Continue'));
    for(let i=0;i<6;i++){
      await waitFor(()=>expect(view.getByText(`Photo ${i+1} of 6`)).toBeTruthy());
      await fireEvent.press(view.getByText('Open Camera'));
      await waitFor(()=>expect(view.getByTestId('camera')).toBeTruthy());
      await act(async()=>view.getByTestId('camera').props.onCameraReady());
      await fireEvent.press(view.getByText('Take picture'));
      await waitFor(()=>expect(view.getByText('Retake')).toBeTruthy());
      await fireEvent.press(view.getByText(i===5?'Review photos':'Next'));
    }
    expect(mockExport).not.toHaveBeenCalled();
    mockExport.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('library unavailable'));
    await fireEvent.press(view.getByText('Save photos to library'));
    await waitFor(()=>expect(view.getByText('Save remaining photos')).toBeTruthy());
    await fireEvent.press(view.getByText('Save remaining photos'));
    await waitFor(()=>expect(view.getByText('Picture taking complete')).toBeTruthy());
    expect(mockExport).toHaveBeenCalledTimes(7);
    await fireEvent.press(view.getByText('Back to Track'));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/track');
  });
});
