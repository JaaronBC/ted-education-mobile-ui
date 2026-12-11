/* global jest, describe, test, expect, beforeEach, afterEach */

const mockRouter = { replace: jest.fn() };
const mockTakePictureAsync = jest.fn();
const mockCreateAsset = jest.fn();
const mockRequestCameraPermission = jest.fn();
const mockRequestMediaPermission = jest.fn();
let mockAttachCameraRef = true;
let mockCameraPermission;
let mockMediaPermission;

const React = require('react');
const ReactNative = require('react-native');
const mockCameraView = React.forwardRef((props, ref) => {
  React.useImperativeHandle(
    ref,
    () => mockAttachCameraRef
      ? { takePictureAsync: mockTakePictureAsync }
      : null
  );

  return React.createElement(ReactNative.View, {
    testID: 'camera-view',
    facing: props.facing,
    mirror: props.mirror,
    onCameraReady: props.onCameraReady,
  });
});

jest.mock('expo-router', () => ({
  router: mockRouter,
}));

jest.mock('expo-camera', () => ({
  CameraView: mockCameraView,
  useCameraPermissions: () => mockCameraPermission,
}));

jest.mock('expo-media-library', () => ({
  Asset: { create: mockCreateAsset },
  usePermissions: () => [mockMediaPermission, mockRequestMediaPermission],
}));

jest.mock('../src/components/ui/app-icon', () => ({
  __esModule: true,
  default: () => null,
}));

const { Alert, Platform } = ReactNative;
const { act, fireEvent, render, waitFor } = require('@testing-library/react-native');
const Photography = require('../src/app/track/photography').default;
const originalPlatform = Platform.OS;

beforeEach(() => {
  jest.clearAllMocks();
  Platform.OS = 'ios';
  mockAttachCameraRef = true;
  mockCameraPermission = [
    { granted: true },
    mockRequestCameraPermission,
  ];
  mockMediaPermission = { granted: true };
  mockRequestCameraPermission.mockResolvedValue({ granted: true });
  mockRequestMediaPermission.mockResolvedValue({ granted: true });
  mockTakePictureAsync.mockResolvedValue({ uri: 'file://eye-photo.jpg' });
  mockCreateAsset.mockResolvedValue({});
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
  Platform.OS = originalPlatform;
});

describe('photography capture flow', () => {
  test('handles missing and denied camera permissions', async () => {
    mockCameraPermission = [null, mockRequestCameraPermission];
    const loading = await render(React.createElement(Photography));
    expect(loading.queryByText('Grant camera permission')).toBeNull();

    mockCameraPermission = [
      { granted: false },
      mockRequestCameraPermission,
    ];
    const denied = await render(React.createElement(Photography));
    expect(denied.getByText('We need your permission to use the camera.')).toBeTruthy();
    await fireEvent.press(denied.getByText('Grant camera permission'));
    expect(mockRequestCameraPermission).toHaveBeenCalledTimes(1);
  });

  test('shows tips and instructions, flips the camera, and guards capture until ready', async () => {
    const view = await render(React.createElement(Photography));
    expect(view.getByText('Before Taking Photos:')).toBeTruthy();
    expect(view.getByText('Use a smartphone with good lighting.')).toBeTruthy();

    await fireEvent.press(view.getByText('Continue'));
    expect(view.getByText('Photo 1 of 6')).toBeTruthy();
    expect(view.getByLabelText('Upgaze photography guide')).toBeTruthy();
    await fireEvent.press(view.getByText('Open Camera'));
    expect(view.getByTestId('camera-view').props.facing).toBe('back');

    await fireEvent.press(view.getByLabelText('Flip camera'));
    expect(view.getByTestId('camera-view').props.facing).toBe('front');
    expect(view.getByTestId('camera-view').props.mirror).toBe(true);
    await fireEvent.press(view.getByLabelText('Flip camera'));
    expect(view.getByTestId('camera-view').props.facing).toBe('back');

    expect(
      view.getByLabelText('Take picture').props.accessibilityState.disabled
    ).toBe(true);
    await fireEvent.press(view.getByLabelText('Take picture'));
    expect(mockTakePictureAsync).not.toHaveBeenCalled();

    await act(async () => view.getByTestId('camera-view').props.onCameraReady());
    await fireEvent.press(view.getByLabelText('Take picture'));
    await waitFor(() => expect(view.getByText('Retake')).toBeTruthy());
    expect(view.queryByTestId('camera-view')).toBeNull();
  });

  test('does nothing when the camera ref is unavailable', async () => {
    mockAttachCameraRef = false;
    const view = await render(React.createElement(Photography));
    await fireEvent.press(view.getByText('Continue'));
    await fireEvent.press(view.getByText('Open Camera'));
    await act(async () => view.getByTestId('camera-view').props.onCameraReady());
    await fireEvent.press(view.getByLabelText('Take picture'));
    expect(mockTakePictureAsync).not.toHaveBeenCalled();
  });

  test('reports capture failures and allows retaking a photo', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const view = await enterCamera();
    mockTakePictureAsync.mockRejectedValueOnce(new Error('camera failed'));

    await fireEvent.press(view.getByLabelText('Take picture'));
    await waitFor(() => {
      expect(Alert.alert).toHaveBeenCalledWith(
        'Could not take the picture. Please try again.'
      );
    });

    await act(async () => view.getByTestId('camera-view').props.onCameraReady());
    await fireEvent.press(view.getByLabelText('Take picture'));
    await waitFor(() => expect(view.getByText('Retake')).toBeTruthy());
    await fireEvent.press(view.getByText('Retake'));
    expect(view.getByTestId('camera-view')).toBeTruthy();

    errorSpy.mockRestore();
  });

  test('shows saving states while capture and library writes are pending', async () => {
    const view = await enterCamera();
    let finishCapture;
    mockTakePictureAsync.mockReturnValueOnce(
      new Promise((resolve) => {
        finishCapture = resolve;
      })
    );

    const capture = fireEvent.press(view.getByLabelText('Take picture'));
    await waitFor(() => {
      expect(view.getByLabelText('Saving picture')).toBeTruthy();
    });
    await act(async () => finishCapture({ uri: 'file://pending-photo.jpg' }));
    await capture;
    await waitFor(() => expect(view.getByText('Next')).toBeTruthy());

    let finishSave;
    mockCreateAsset.mockReturnValueOnce(
      new Promise((resolve) => {
        finishSave = resolve;
      })
    );
    const save = fireEvent.press(view.getByText('Next'));
    await waitFor(() => {
      expect(view.getByText('Next').parent.props.accessibilityState.disabled).toBe(true);
    });
    await act(async () => finishSave({}));
    await save;
    expect(view.getByText('Photo 2 of 6')).toBeTruthy();
  });

  test('handles web, denied media permission, and media-library errors', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const view = await captureOnePhoto();

    Platform.OS = 'web';
    await fireEvent.press(view.getByText('Next'));
    expect(Alert.alert).toHaveBeenCalledWith(
      'Not supported',
      'Saving photos to the photo library is only available on iOS and Android.'
    );

    Platform.OS = 'ios';
    mockMediaPermission = { granted: false };
    await view.rerender(React.createElement(Photography));
    mockRequestMediaPermission.mockResolvedValueOnce({ granted: false });
    await fireEvent.press(view.getByText('Next'));
    expect(mockRequestMediaPermission).toHaveBeenCalledTimes(1);
    expect(Alert.alert).toHaveBeenCalledWith(
      'Permission needed',
      'Allow photo access to save pictures to your library.'
    );

    mockRequestMediaPermission.mockResolvedValueOnce({ granted: true });
    mockCreateAsset.mockRejectedValueOnce(new Error('library unavailable'));
    await fireEvent.press(view.getByText('Next'));
    await waitFor(() => {
      expect(Alert.alert).toHaveBeenCalledWith(
        'Unable to save photo. You can try again or retake it.'
      );
    });

    errorSpy.mockRestore();
  });

  test('saves all six photos and returns home after completion', async () => {
    const view = await render(React.createElement(Photography));
    await fireEvent.press(view.getByText('Continue'));

    for (let step = 0; step < 6; step += 1) {
      expect(view.getByText(`Photo ${step + 1} of 6`)).toBeTruthy();
      await fireEvent.press(view.getByText('Open Camera'));
      await act(async () => view.getByTestId('camera-view').props.onCameraReady());
      await fireEvent.press(view.getByLabelText('Take picture'));
      await waitFor(() => expect(view.getByText('Next')).toBeTruthy());
      await fireEvent.press(view.getByText('Next'));
    }

    expect(view.getByText('Picture taking complete')).toBeTruthy();
    await fireEvent.press(view.getByText('Home'));
    expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/home');
    expect(mockCreateAsset).toHaveBeenCalledTimes(6);
  });
});

async function enterCamera() {
  const view = await render(React.createElement(Photography));
  await fireEvent.press(view.getByText('Continue'));
  await fireEvent.press(view.getByText('Open Camera'));
  await act(async () => view.getByTestId('camera-view').props.onCameraReady());
  return view;
}

async function captureOnePhoto() {
  const view = await enterCamera();
  await fireEvent.press(view.getByLabelText('Take picture'));
  await waitFor(() => expect(view.getByText('Next')).toBeTruthy());
  return view;
}

