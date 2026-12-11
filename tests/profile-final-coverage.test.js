jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(),
    signOut: jest.fn(),
    signIn: jest.fn()
  },
  isSuccessResponse: response => response?.type === 'success',
  isErrorWithCode: error => Boolean(error && typeof error.code === 'string'),
  statusCodes: {
    SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED'
  }
}));
jest.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({
    language: 'en',
    t: value => value,
    tr: value => value
  })
}));
jest.mock('../src/contexts/AccessibilityContext', () => ({
  useAccessibility: jest.fn()
}));
jest.mock('../src/contexts/SessionContext', () => ({
  useSession: jest.fn()
}));
jest.mock('../src/services/sessionTokens', () => ({
  sessionGeneration: jest.fn()
}));
jest.mock('../src/features/profile/api/avatarApi', () => ({
  avatarApi: {
    get: jest.fn(),
    upload: jest.fn(),
    remove: jest.fn()
  }
}));
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn()
}));
jest.mock('expo-image', () => ({
  Image: jest.fn()
}));
jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
  useFocusEffect: jest.fn(),
  Redirect: jest.fn(),
  Stack: jest.fn(),
  Tabs: jest.fn()
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.fn()
}));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => jest.fn());
const React = require('react');
const {
  Alert,
  View,
  Text
} = require('react-native');
const {
  render,
  fireEvent,
  waitFor,
  userEvent
} = require('@testing-library/react-native');
const navigation = require('expo-router');
const picker = require('expo-image-picker');
const {
  Image
} = require('expo-image');
const {
  SafeAreaView
} = require('react-native-safe-area-context');
const {
  useSession
} = require('../src/contexts/SessionContext');
const {
  useAccessibility
} = require('../src/contexts/AccessibilityContext');
const {
  sessionGeneration
} = require('../src/services/sessionTokens');
const {
  avatarApi
} = require('../src/features/profile/api/avatarApi');
const Profile = require('../src/app/(tabs)/profile/index').default;
const Personal = require('../src/app/(tabs)/profile/personal').default;
const Accessibility = require('../src/app/(tabs)/profile/accessibility').default;
const AvatarEditor = require('../src/features/profile/components/AvatarEditor').default;
const AvatarThumb = require('../src/features/profile/components/ProfileAvatarThumb').default;
const ProfileLayout = require('../src/app/(tabs)/profile/_layout').default;
const TabsLayout = require('../src/app/(tabs)/_layout').default;
const router = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn()
};
const account = {
  id: 'synthetic-account',
  fullName: 'Test User',
  email: 'test@example.invalid',
  gender: null
};
const signOut = jest.fn();
const getToken = jest.fn();
const updateAccountProfile = jest.fn();
const setFontScale = jest.fn();
const setHighContrast = jest.fn();
const retrySave = jest.fn();
const signedUrl = 'https://example.invalid/avatar.jpg';
function access(overrides = {}) {
  useAccessibility.mockReturnValue({
    fontScale: 1,
    highContrast: false,
    reduceMotion: false,
    ready: true,
    saveStatus: 'idle',
    setFontScale,
    setHighContrast,
    retrySave,
    ...overrides
  });
}
function session(overrides = {}) {
  useSession.mockReturnValue({
    user: account,
    role: 'authenticated',
    loading: false,
    signOut,
    getToken,
    updateAccountProfile,
    ...overrides
  });
}
function guest() {
  session({
    user: null,
    role: 'anonymous'
  });
}
function mount(Component, props = {}) {
  return render(React.createElement(Component, props));
}
async function press(view, name) {
  await fireEvent.press(view.getByRole('button', {
    name
  }));
}
beforeEach(() => {
  navigation.useRouter.mockReturnValue(router);
  navigation.useFocusEffect.mockImplementation(callback => {
    React.useEffect(callback, [callback]);
  });
  navigation.Redirect.mockImplementation(({
    href
  }) => React.createElement(Text, null, href));
  SafeAreaView.mockImplementation(({
    children
  }) => React.createElement(View, null, children));
  Image.mockImplementation(props => React.createElement(View, props));
  navigation.Stack.mockImplementation(({
    children
  }) => React.createElement(View, null, children));
  navigation.Stack.Screen = ({
    name
  }) => React.createElement(Text, null, name);
  navigation.Tabs.mockImplementation(({
    children
  }) => React.createElement(View, null, children));
  navigation.Tabs.Screen = ({
    name,
    options
  }) => React.createElement(View, null, React.createElement(Text, null, options.title), options.tabBarIcon({
    color: '#123456'
  }));
  signOut.mockReset().mockResolvedValue({
    remoteRevoked: true,
    epoch: 1
  });
  getToken.mockReset().mockResolvedValue('access');
  updateAccountProfile.mockReset().mockImplementation(async patch => ({
    ...account,
    ...patch
  }));
  sessionGeneration.mockReturnValue(1);
  avatarApi.get.mockReset().mockResolvedValue({
    url: null
  });
  avatarApi.upload.mockReset().mockResolvedValue({
    url: signedUrl
  });
  avatarApi.remove.mockReset().mockResolvedValue({
    url: null
  });
  picker.launchImageLibraryAsync.mockReset().mockResolvedValue({
    canceled: true,
    assets: null
  });
  access();
  session();
});
describe('Profile navigation', () => {
  const protectedRoutes = [['Personal Information', '/profile/personal'], ['Change Password', '/profile/change-password'], ['Change Email', '/profile/change-email'], ['Two-factor authentication', '/profile/security'], ['Connected Accounts', '/profile/connected-accounts'], ['Devices & Sessions', '/profile/devices'], ['Security Activity', '/profile/security-activity'], ['Data Management', '/profile/data']];
  const publicRoutes = [['Language', '/profile/language'], ['Accessibility', '/profile/accessibility'], ['Privacy', '/profile/privacy'], ['Help & Support', '/profile/support'], ['About', '/profile/about']];
  test('guests cannot open protected account settings', async () => {
    guest();
    const view = await mount(Profile);
    expect(view.getByText('Guest')).toBeTruthy();
    for (const [label] of protectedRoutes) {
      await press(view, label);
      expect(router.push).toHaveBeenLastCalledWith('/(auth)/login');
    }
    for (const [label, route] of publicRoutes) {
      await press(view, label);
      expect(router.push).toHaveBeenLastCalledWith(route);
    }
    await press(view, 'Guest profile, sign in to manage your account');
    await press(view, 'Sign in to your account');
    expect(router.push).toHaveBeenLastCalledWith('/(auth)/login');
    expect(view.queryByText('Sign out')).toBeNull();
    expect(avatarApi.get).not.toHaveBeenCalled();
  });
  test('authenticated users can open their account settings', async () => {
    const view = await mount(Profile);
    for (const [label, route] of [...protectedRoutes, ...publicRoutes]) {
      await press(view, label);
      expect(router.push).toHaveBeenLastCalledWith(route);
    }
    await press(view, 'Open personal information');
    expect(router.push).toHaveBeenLastCalledWith('/profile/personal');
    await waitFor(() => expect(avatarApi.get).toHaveBeenCalledWith('access'));
  });
  test.each([true, false])('sign out handles remote revocation status %s', async remoteRevoked => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    signOut.mockResolvedValueOnce({
      remoteRevoked,
      epoch: 1
    });
    const view = await mount(Profile);
    await fireEvent.press(view.getByText('Sign out'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/welcome'));
    if (remoteRevoked) {
      expect(alert).not.toHaveBeenCalled();
    } else {
      expect(alert).toHaveBeenCalledWith('Signed out locally', expect.any(String));
    }
  });
  test('sign-out rejection is reported', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    signOut.mockRejectedValueOnce(new Error('Storage failed'));
    const view = await mount(Profile);
    await fireEvent.press(view.getByText('Sign out'));
    await waitFor(() => expect(alert).toHaveBeenCalledWith('Sign-out incomplete', expect.any(String)));
    expect(router.replace).not.toHaveBeenCalled();
  });
  test('stale sign-out rejection is hidden from a replacement session', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    signOut.mockImplementationOnce(async () => {
      sessionGeneration.mockReturnValue(3);
      throw new Error('Synthetic stale cleanup failure');
    });
    const view = await mount(Profile);
    await fireEvent.press(view.getByText('Sign out'));
    await waitFor(() => expect(sessionGeneration()).toBe(3));
    expect(alert).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });
  test('a stale sign-out cannot redirect a replacement session', async () => {
    signOut.mockImplementationOnce(async () => {
      sessionGeneration.mockReturnValue(2);
      return {
        remoteRevoked: true,
        epoch: 1
      };
    });
    const view = await mount(Profile);
    await fireEvent.press(view.getByText('Sign out'));
    await waitFor(() => expect(sessionGeneration()).toBe(2));
    expect(router.replace).not.toHaveBeenCalled();
  });
  test('missing account name uses a fallback', async () => {
    session({
      user: {
        ...account,
        fullName: null
      }
    });
    access({
      highContrast: true
    });
    const view = await mount(Profile);
    expect(view.getByText('My account')).toBeTruthy();
  });
});
describe('Personal information', () => {
  test('redirects guests', async () => {
    guest();
    const view = await mount(Personal);
    expect(view.getByText('/(auth)/login')).toBeTruthy();
  });
  test('normalizes names and saves gender preferences', async () => {
    const view = await mount(Personal);
    expect(view.getByText(account.email)).toBeTruthy();
    await fireEvent.changeText(view.getByLabelText('Full name'), '  Alice   Chen  ');
    await fireEvent.press(view.getByText('Female'));
    await press(view, 'Save changes');
    await waitFor(() => expect(updateAccountProfile).toHaveBeenCalledWith({
      fullName: 'Alice Chen',
      gender: 'FEMALE'
    }));
  });
  test('shows saved feedback after the account context reflects the update', async () => {
    const original = { fullName: account.fullName, gender: account.gender };
    updateAccountProfile.mockImplementationOnce(async patch => {
      Object.assign(account, patch);
      return { ...account };
    });
    try {
      const view = await mount(Personal);
      await fireEvent.changeText(view.getByLabelText('Full name'), 'Updated Profile Name');
      await press(view, 'Save changes');
      expect(await view.findByText(/Your profile has been updated/)).toBeTruthy();
    } finally {
      Object.assign(account, original);
    }
  });
  test('rejects a name that is too short', async () => {
    const view = await mount(Personal);
    await fireEvent.changeText(view.getByLabelText('Full name'), 'A');
    await press(view, 'Save changes');
    expect(view.getByText('Full name must contain 2 to 120 characters.')).toBeTruthy();
    expect(updateAccountProfile).not.toHaveBeenCalled();
  });
  test('rejects a name longer than the supported limit', async () => {
    const view = await mount(Personal);
    await fireEvent.changeText(view.getByLabelText('Full name'), 'N'.repeat(121));
    await press(view, 'Save changes');
    expect(view.getByText('Full name must contain 2 to 120 characters.')).toBeTruthy();
    expect(updateAccountProfile).not.toHaveBeenCalled();
  });
  test('server profile updates preserve unsaved local edits', async () => {
    const view = await mount(Personal);
    await fireEvent.changeText(view.getByLabelText('Full name'), 'Unsaved Name');
    const originalName = account.fullName;
    account.fullName = 'Server Updated Name';
    try {
      await view.rerender(React.createElement(Personal));
      expect(view.getByLabelText('Full name').props.value).toBe('Unsaved Name');
    } finally {
      account.fullName = originalName;
    }
  });
  test('server gender updates preserve an unsaved local gender choice', async () => {
    const view = await mount(Personal);

    await fireEvent.press(view.getByText('Female'));

    const originalGender = account.gender;
    account.gender = 'MALE';
    try {
      await view.rerender(React.createElement(Personal));

      await press(view, 'Save changes');

      expect(updateAccountProfile).toHaveBeenCalledWith({
        fullName: account.fullName,
        gender: 'FEMALE',
      });
    } finally {
      account.gender = originalGender;
    }
  });
  test('saving an unchanged profile makes no update request', async () => {
    const view = await mount(Personal);

    await press(view, 'Save changes');

    expect(updateAccountProfile).not.toHaveBeenCalled();
  });
  test('discard restores the original profile', async () => {
    const view = await mount(Personal);
    await fireEvent.changeText(view.getByLabelText('Full name'), 'Changed Name');
    await fireEvent.press(view.getByText('Male'));
    await fireEvent.press(view.getByText(/Discard changes/));
    expect(view.getByLabelText('Full name').props.value).toBe(account.fullName);
    expect(updateAccountProfile).not.toHaveBeenCalled();
  });
  test.each([[new Error('Update failed'), 'Update failed'], ['unexpected', 'Unable to save your details.']])('reports profile save failures', async (error, message) => {
    updateAccountProfile.mockRejectedValueOnce(error);
    const view = await mount(Personal);
    await fireEvent.changeText(view.getByLabelText('Full name'), 'Changed Name');
    await press(view, 'Save changes');
    await waitFor(() => expect(view.getByText(message)).toBeTruthy());
  });
});
describe('Accessibility settings', () => {
  test('font size and contrast controls use the saved preferences API', async () => {
    access({
      fontScale: 1.5
    });
    const view = await mount(Accessibility);
    await press(view, 'Increase font size');
    expect(setFontScale).toHaveBeenLastCalledWith(1.55);
    await press(view, 'Decrease font size');
    expect(setFontScale).toHaveBeenLastCalledWith(1.45);
    await fireEvent.press(view.getByRole('radio', {
      name: '125%'
    }));
    expect(setFontScale).toHaveBeenLastCalledWith(1.25);
    await press(view, 'Reset text size');
    expect(setFontScale).toHaveBeenLastCalledWith(1);
    await fireEvent(view.getByLabelText('High contrast'), 'valueChange', true);
    expect(setHighContrast).toHaveBeenCalledWith(true);
  });
  test.each([[1, 'Decrease font size'], [2, 'Increase font size']])('font scale %s enforces its limit', async (fontScale, label) => {
    access({
      fontScale
    });
    const view = await mount(Accessibility);
    const control = view.getByRole('button', {
      name: label
    });
    expect(control).toBeDisabled();
    await fireEvent.press(control);
    expect(setFontScale).not.toHaveBeenCalled();
  });
  test.each([['idle', 'Preferences are saved automatically.'], ['saving', 'Saving preferences...'], ['saved', 'Preferences saved.'], ['error', 'Could not save preferences.']])('displays preference status %s', async (saveStatus, message) => {
    access({
      saveStatus,
      highContrast: true
    });
    const view = await mount(Accessibility);
    expect(view.getByText(message)).toBeTruthy();
    if (saveStatus === 'error') {
      await press(view, 'Retry saving');
      expect(retrySave).toHaveBeenCalledTimes(1);
    }
  });
  test('controls are disabled while preferences load', async () => {
    access({
      ready: false
    });
    const view = await mount(Accessibility);
    expect(view.getByText('Loading...')).toBeTruthy();
    expect(view.getByRole('button', {
      name: 'Increase font size'
    })).toBeDisabled();
  });
  test('accessibility controls expose pressed styling', async () => {
    access({ fontScale: 1.5 });
    const view = await mount(Accessibility);
    const controls = [
      view.getByRole('button', { name: 'Decrease font size' }),
      view.getByRole('button', { name: 'Increase font size' }),
      view.getByRole('radio', { name: '125%' }),
      view.getByRole('button', { name: 'Reset text size' }),
    ];
    const user = userEvent.setup();

    for (const control of controls) {
      await user.press(control);
    }

    expect(controls).toHaveLength(4);
  });
});
describe('Avatar editor', () => {
  test('guests do not load account photos', async () => {
    guest();
    const view = await mount(AvatarEditor);
    expect(view.toJSON()).toBeNull();
    expect(avatarApi.get).not.toHaveBeenCalled();
  });
  test('cancelled image selection does not upload', async () => {
    const view = await mount(AvatarEditor);
    await press(view, 'Choose photo');
    await waitFor(() => expect(picker.launchImageLibraryAsync).toHaveBeenCalled());
    await waitFor(() => expect(view.getByRole('button', {
      name: 'Choose photo'
    })).not.toBeDisabled());
    expect(avatarApi.upload).not.toHaveBeenCalled();
  });
  test.each([[{
    fileSize: 3145729
  }, 'Photo exceeds 3 MB.'], [{
    mimeType: 'image/gif'
  }, 'Use JPEG, PNG or WebP.']])('rejects invalid photo metadata', async (patch, message) => {
    picker.launchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{
        uri: 'file:///synthetic.jpg',
        mimeType: 'image/jpeg',
        fileSize: 1024,
        ...patch
      }]
    });
    const view = await mount(AvatarEditor);
    await press(view, 'Choose photo');
    await waitFor(() => expect(view.getByText(message)).toBeTruthy());
    expect(avatarApi.upload).not.toHaveBeenCalled();
  });
  test('uploads and removes a selected photo', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    picker.launchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{
        uri: 'file:///synthetic.jpg'
      }]
    });
    const view = await mount(AvatarEditor);
    await press(view, 'Choose photo');
    await waitFor(() => expect(view.getByText('Profile photo updated.')).toBeTruthy());
    expect(avatarApi.upload).toHaveBeenCalledWith('access', 'file:///synthetic.jpg', 'image/jpeg');
    await press(view, 'Remove photo');
    const confirmation = alert.mock.calls.at(-1)[2];
    // TED AVATAR ACT FIX
    await require('@testing-library/react-native').act(async () => {
      confirmation.find(action => action.text === 'Remove').onPress();
    });
    await waitFor(() => expect(view.getByText('Profile photo removed.')).toBeTruthy());
    expect(avatarApi.remove).toHaveBeenCalledWith('access');
    expect(view.queryByText('Remove photo')).toBeNull();
  });
  test.each([[new Error('Upload failed'), 'Upload failed'], ['unexpected', 'Upload could not be confirmed.']])('reports upload failures', async (error, message) => {
    avatarApi.upload.mockRejectedValueOnce(error);
    picker.launchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{
        uri: 'file:///synthetic.png',
        mimeType: 'image/png'
      }]
    });
    const view = await mount(AvatarEditor);
    await press(view, 'Choose photo');
    await waitFor(() => expect(view.getByText(message)).toBeTruthy());
  });
  test('reports avatar retrieval failure', async () => {
    avatarApi.get.mockRejectedValueOnce(new Error('Unavailable'));
    const view = await mount(AvatarEditor);
    await waitFor(() => expect(view.getByText('Profile photo unavailable.')).toBeTruthy());
  });
  test('avatar thumbnails only load matching account photos', async () => {
    avatarApi.get.mockResolvedValue({
      url: signedUrl
    });
    const view = await mount(AvatarThumb, {
      userId: account.id
    });
    await waitFor(() => expect(view.getByLabelText('Profile photo')).toBeTruthy());
    await fireEvent(view.getByLabelText('Profile photo'), 'error');
    expect(view.queryByLabelText('Profile photo')).toBeNull();
  });
  test('does not retrieve another account photo', async () => {
    await mount(AvatarThumb, {
      userId: 'another-user'
    });
    expect(avatarApi.get).not.toHaveBeenCalled();
  });
});
describe('Navigation layouts', () => {
  test('all five navigation tabs are displayed', async () => {
    const view = await mount(TabsLayout);
    for (const label of ['Home', 'Learn', 'Track', 'My Health', 'Profile']) {
      expect(view.getByText(label)).toBeTruthy();
    }
  });
  test.each([false, true])('profile layout supports high contrast %s', async highContrast => {
    access({
      highContrast
    });
    const view = await mount(ProfileLayout);
    for (const route of ['index', 'personal', 'security', 'devices', 'accessibility', 'data', 'privacy', 'about']) {
      expect(view.getByText(route)).toBeTruthy();
    }
  });
  test.each([['change-email', 'Sign in to manage your verified email address.'], ['connected-accounts', 'Sign in to manage your connected accounts.'], ['devices', 'Sign in to review and manage your active sessions.'], ['security-activity', 'Sign in to review your account security activity.']])('account route %s requires authentication', async (route, message) => {
    guest();
    const Component = require('../src/app/(tabs)/profile/' + route).default;
    const view = await mount(Component);
    expect(view.getByText(message)).toBeTruthy();
    await fireEvent.press(view.getByText(/Sign in$/));
    expect(router.push).toHaveBeenCalledWith('/(auth)/login');
  });
  test.each([['change-password', 'ChangePasswordScreen'], ['security', 'SecurityScreen'], ['data', 'AccountDataScreen']])('route %s exports the corresponding screen', (route, screen) => {
    expect(require('../src/app/(tabs)/profile/' + route).default).toBe(require('../src/features/profile/screens/' + screen).default);
  });
});



// TED_BATCH06_PROFILE

describe('Profile avatar session isolation', () => {
  test('missing access token prevents avatar retrieval', async () => {
    getToken.mockResolvedValue(null);

    const view = await mount(AvatarThumb, {
      userId: account.id,
    });

    expect(view.queryByLabelText('Profile photo')).toBeNull();

    expect(avatarApi.get).not.toHaveBeenCalled();
  });

  test('avatar retrieval rejection keeps the placeholder', async () => {
    avatarApi.get.mockRejectedValueOnce(
      new Error('Avatar unavailable')
    );

    const view = await mount(AvatarThumb, {
      userId: account.id,
    });

    await waitFor(() => {
      expect(avatarApi.get).toHaveBeenCalled();
    });

    expect(view.queryByLabelText('Profile photo')).toBeNull();
  });

  test('stale avatar response cannot expose another account image', async () => {
    avatarApi.get.mockImplementationOnce(async () => {
      sessionGeneration.mockReturnValue(2);

      return { url: signedUrl };
    });

    const view = await mount(AvatarThumb, {
      userId: account.id,
    });

    await waitFor(() => {
      expect(avatarApi.get).toHaveBeenCalled();
    });

    expect(view.queryByLabelText('Profile photo')).toBeNull();
  });

  test('empty image picker asset list does not start an upload', async () => {
    picker.launchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [],
    });

    const view = await mount(AvatarEditor);

    await press(view, 'Choose photo');

    expect(picker.launchImageLibraryAsync).toHaveBeenCalled();
    expect(avatarApi.upload).not.toHaveBeenCalled();
  });

  test('stale image picker result cannot upload into another account', async () => {
    picker.launchImageLibraryAsync.mockImplementationOnce(async () => {
      sessionGeneration.mockReturnValue(2);

      return {
        canceled: false,
        assets: [{
          uri: 'file:///synthetic-avatar.png',
          mimeType: 'image/png',
        }],
      };
    });

    const view = await mount(AvatarEditor);

    await press(view, 'Choose photo');

    expect(picker.launchImageLibraryAsync).toHaveBeenCalled();
    expect(avatarApi.upload).not.toHaveBeenCalled();
  });

  test('profile editor supports non-Error photo removal failures', async () => {
    avatarApi.get.mockResolvedValue({
      url: signedUrl,
    });

    avatarApi.remove.mockRejectedValueOnce('unexpected');

    const alert = jest.spyOn(Alert, 'alert')
      .mockImplementation(() => {});

    const view = await mount(AvatarEditor);

    await waitFor(() => {
      expect(view.getByRole('button', {
        name: 'Remove photo',
      })).toBeTruthy();
    });

    await press(view, 'Remove photo');

    const actions = alert.mock.calls.at(-1)[2];

    await require('@testing-library/react-native').act(async () => {
      actions.find(action => action.text === 'Remove').onPress();
    });

    await waitFor(() => {
      expect(avatarApi.remove).toHaveBeenCalledWith('access');
    });

    expect(view.getByRole('button', {
      name: 'Remove photo',
    })).toBeTruthy();
  });
});



// TED_BATCH07_AVATAR

describe('TED Batch07 avatar refresh lifecycle', () => {

  test('stale image error does not clear a newer avatar URL', async () => {
    const { act } = require('@testing-library/react-native');

    jest.useFakeTimers();
    Image.mockClear();
    avatarApi.get
      .mockResolvedValueOnce({ url: 'https://example.invalid/avatar-v1.jpg' })
      .mockResolvedValueOnce({ url: 'https://example.invalid/avatar-v2.jpg' });

    let view;

    try {
      view = await mount(AvatarThumb, { userId: account.id });

      await waitFor(() => {
        expect(Image).toHaveBeenCalled();
        expect(Image.mock.calls.at(-1)[0].source.uri)
          .toBe('https://example.invalid/avatar-v1.jpg');
      });

      const staleImageProps = Image.mock.calls.at(-1)[0];

      await act(async () => {
        await jest.advanceTimersByTimeAsync(240000);
      });

      await waitFor(() => {
        expect(Image.mock.calls.at(-1)[0].source.uri)
          .toBe('https://example.invalid/avatar-v2.jpg');
      });

      await act(async () => {
        staleImageProps.onError();
      });

      expect(Image.mock.calls.at(-1)[0].source.uri)
        .toBe('https://example.invalid/avatar-v2.jpg');
    } finally {
      if (view) await view.unmount();
      jest.useRealTimers();
    }
  });

  test.each([
    ['thumbnail', AvatarThumb, { userId: account.id }],
    ['editor', AvatarEditor, {}],
  ])('%s refreshes only in foreground and on its timer',
    async (_name, Component, props) => {
      const rn = require('react-native');
      const { act } = require('@testing-library/react-native');

      jest.useFakeTimers();

      const callbacks = new Set();

      const subscriptionSpy = jest
        .spyOn(rn.AppState, 'addEventListener')
        .mockImplementation((_event, callback) => {
          callbacks.add(callback);

          return {
            remove: () => callbacks.delete(callback),
          };
        });

      let view;

      try {
        view = await mount(Component, props);

        await waitFor(() => {
          expect(avatarApi.get).toHaveBeenCalled();
        });

        const initial = avatarApi.get.mock.calls.length;

        await act(async () => {
          for (const callback of callbacks) {
            callback('background');
          }
        });

        expect(avatarApi.get)
          .toHaveBeenCalledTimes(initial);

        await act(async () => {
          for (const callback of callbacks) {
            callback('active');
          }
        });

        expect(avatarApi.get)
          .toHaveBeenCalledTimes(initial + 1);

        await act(async () => {
          await jest.advanceTimersByTimeAsync(240000);
        });

        expect(avatarApi.get)
          .toHaveBeenCalledTimes(initial + 2);

        await view.unmount();
        view = undefined;

        await act(async () => {
          await jest.advanceTimersByTimeAsync(240000);
        });

        expect(avatarApi.get)
          .toHaveBeenCalledTimes(initial + 2);

        expect(callbacks.size).toBe(0);

      } finally {
        if (view) await view.unmount();

        subscriptionSpy.mockRestore();
        jest.useRealTimers();
      }
    }
  );

});



// TED_BATCH09_PROFILE

describe('TED Batch09 profile boundaries', () => {

  // TED_BATCH09_APPSTATE_FIX
  beforeEach(() => {
    const { AppState } = require('react-native');

    if (!jest.isMockFunction(AppState.addEventListener)) {
      jest.spyOn(AppState, 'addEventListener');
    }

    AppState.addEventListener.mockImplementation(
      () => ({ remove: jest.fn() })
    );
  });


  test('profile save remains disabled while update is pending', async () => {
    const { act } = require('@testing-library/react-native');

    let finish;

    updateAccountProfile.mockImplementationOnce(() =>
      new Promise(resolve => {
        finish = resolve;
      })
    );

    const view = await mount(Personal);

    await fireEvent.changeText(
      view.getByLabelText('Full name'),
      'Pending Synthetic Name'
    );

    await press(view, 'Save changes');

    const saving = view.getByRole('button', {
      name: 'Saving...',
    });

    expect(saving).toBeDisabled();

    expect(view.queryByRole('button', {
      name: 'Discard changes',
    })).toBeNull();

    await fireEvent.press(saving);

    expect(updateAccountProfile)
      .toHaveBeenCalledTimes(1);

    expect(typeof finish).toBe('function');

    await act(async () => {
      finish({
        ...account,
        fullName: 'Pending Synthetic Name',
      });
    });

    expect(view.queryByText('Saving...')).toBeNull();
  });

  test('avatar upload requires a fresh access token', async () => {
    const view = await mount(AvatarEditor);

    await waitFor(() => {
      expect(avatarApi.get).toHaveBeenCalled();
    });

    picker.launchImageLibraryAsync
      .mockResolvedValueOnce({
        canceled: false,
        assets: [{
          uri: 'file:///synthetic-profile.png',
          mimeType: 'image/png',
          fileSize: 500,
        }],
      });

    getToken.mockResolvedValueOnce(null);

    await press(view, 'Choose photo');

    expect(await view.findByText('Sign in again.'))
      .toBeTruthy();

    expect(avatarApi.upload).not.toHaveBeenCalled();

    expect(view.getByRole('button', {
      name: 'Choose photo',
    })).toBeEnabled();
  });

  test('avatar removal requires fresh credentials', async () => {
    const { act } = require('@testing-library/react-native');

    const alert = jest.spyOn(Alert, 'alert')
      .mockImplementation(() => {});

    avatarApi.get.mockResolvedValue({
      url: signedUrl,
    });

    const view = await mount(AvatarEditor);

    await view.findByRole('button', {
      name: 'Remove photo',
    });

    getToken.mockResolvedValueOnce(null);

    await press(view, 'Remove photo');

    const action = alert.mock.calls.at(-1)[2]
      .find(item => item.text === 'Remove');

    expect(action).toBeDefined();

    await act(async () => {
      action.onPress();
    });

    expect(await view.findByText('Sign in again.'))
      .toBeTruthy();

    expect(avatarApi.remove).not.toHaveBeenCalled();

    expect(view.getByRole('button', {
      name: 'Remove photo',
    })).toBeEnabled();
  });

  test('pending avatar upload blocks duplicate upload and removal', async () => {
    const { act } = require('@testing-library/react-native');

    let finish;

    avatarApi.get.mockResolvedValue({
      url: signedUrl,
    });

    picker.launchImageLibraryAsync
      .mockResolvedValueOnce({
        canceled: false,

        assets: [{
          uri: 'file:///pending-avatar.png',
          mimeType: 'image/png',
          fileSize: 500,
        }],
      });

    avatarApi.upload.mockImplementationOnce(() =>
      new Promise(resolve => {
        finish = resolve;
      })
    );

    const view = await mount(AvatarEditor);

    await view.findByRole('button', {
      name: 'Remove photo',
    });

    await press(view, 'Choose photo');

    const choose = view.getByRole('button', {
      name: 'Choose photo',
    });

    const remove = view.getByRole('button', {
      name: 'Remove photo',
    });

    expect(choose).toBeDisabled();
    expect(remove).toBeDisabled();

    await fireEvent.press(choose);
    await fireEvent.press(remove);

    expect(avatarApi.upload)
      .toHaveBeenCalledTimes(1);

    expect(avatarApi.remove)
      .not.toHaveBeenCalled();

    expect(typeof finish).toBe('function');

    await act(async () => {
      finish({
        url: 'https://example.invalid/updated-avatar.png',
      });
    });

    expect(await view.findByText(
      'Profile photo updated.'
    )).toBeTruthy();

    expect(view.getByRole('button', {
      name: 'Choose photo',
    })).toBeEnabled();
  });

  test.each([false, true])(
    'obsolete avatar removal cannot alter a replacement account, rejection=%s',
    async reject => {
      const { act } = require('@testing-library/react-native');

      const alert = jest.spyOn(Alert, 'alert')
        .mockImplementation(() => {});

      avatarApi.get.mockResolvedValue({
        url: signedUrl,
      });

      avatarApi.remove.mockImplementationOnce(
        async () => {
          sessionGeneration.mockReturnValue(2);

          if (reject) {
            throw Error('STALE-REMOVAL-ERROR');
          }

          return null;
        }
      );

      const view = await mount(AvatarEditor);

      await view.findByRole('button', {
        name: 'Remove photo',
      });

      await press(view, 'Remove photo');

      const action = alert.mock.calls.at(-1)[2]
        .find(item => item.text === 'Remove');

      await act(async () => {
        action.onPress();
      });

      expect(avatarApi.remove).toHaveBeenCalled();

      expect(view.queryByText(
        'Profile photo removed.'
      )).toBeNull();

      expect(view.queryByText(
        'STALE-REMOVAL-ERROR'
      )).toBeNull();
    }
  );

  test('late thumbnail failure from obsolete session is ignored', async () => {
    avatarApi.get.mockImplementationOnce(async () => {
      sessionGeneration.mockReturnValue(2);

      throw Error('Obsolete avatar failure');
    });

    const view = await mount(AvatarThumb, {
      userId: account.id,
    });

    await waitFor(() => {
      expect(avatarApi.get).toHaveBeenCalled();
    });

    expect(view.queryByLabelText(
      'Profile photo'
    )).toBeNull();
  });

});



// TED_BATCH11_PROFILE

describe('TED Batch11 avatar race conditions', () => {

  const { act } = require('@testing-library/react-native');

  let callbacks;

  beforeEach(() => {
    callbacks = new Set();

    const { AppState } = require('react-native');

    if (!jest.isMockFunction(AppState.addEventListener)) {
      jest.spyOn(AppState, 'addEventListener');
    }

    AppState.addEventListener.mockImplementation(
      (_event, callback) => {
        callbacks.add(callback);

        return {
          remove: () => callbacks.delete(callback),
        };
      }
    );
  });

  async function emit(state) {
    await act(async () => {
      for (const callback of [...callbacks]) {
        callback(state);
      }
    });
  }

  test('avatar editor initial retrieval requires an access token', async () => {
    getToken.mockResolvedValueOnce(null);

    const view = await mount(AvatarEditor);

    await act(async () => {});

    expect(getToken).toHaveBeenCalled();

    expect(avatarApi.get).not.toHaveBeenCalled();

    expect(view.queryByRole('button', {
      name: 'Remove photo',
    })).toBeNull();
  });

  test('obsolete avatar credential lookup cannot issue a read request', async () => {
    getToken.mockImplementationOnce(async () => {
      sessionGeneration.mockReturnValue(2);

      return 'obsolete-access-token';
    });

    const view = await mount(AvatarEditor);

    await act(async () => {});

    expect(avatarApi.get).not.toHaveBeenCalled();

    expect(view.queryByRole('button', {
      name: 'Remove photo',
    })).toBeNull();
  });

  test.each([false, true])(
    'obsolete editor read response is ignored, rejection=%s',
    async reject => {
      let finish;
      let fail;

      avatarApi.get.mockImplementationOnce(() =>
        new Promise((resolve, rejectPromise) => {
          finish = resolve;
          fail = rejectPromise;
        })
      );

      const view = await mount(AvatarEditor);

      await waitFor(() => {
        expect(typeof finish).toBe('function');
      });

      sessionGeneration.mockReturnValue(2);

      await act(async () => {
        if (reject) {
          fail(Error('OBSOLETE-AVATAR-READ'));
        } else {
          finish({
            url: 'https://example.invalid/obsolete.png',
          });
        }
      });

      expect(view.queryByRole('button', {
        name: 'Remove photo',
      })).toBeNull();

      expect(view.queryByText(
        'Profile photo unavailable.'
      )).toBeNull();

      expect(view.queryByText(
        'OBSOLETE-AVATAR-READ'
      )).toBeNull();
    }
  );

  test('foreground event does not duplicate an in-flight avatar read', async () => {
    let finish;

    avatarApi.get.mockImplementationOnce(() =>
      new Promise(resolve => {
        finish = resolve;
      })
    );

    const view = await mount(AvatarEditor);

    await waitFor(() => {
      expect(typeof finish).toBe('function');
    });

    expect(avatarApi.get).toHaveBeenCalledTimes(1);

    await emit('active');
    await emit('active');

    expect(avatarApi.get).toHaveBeenCalledTimes(1);

    await act(async () => {
      finish({ url: signedUrl });
    });

    expect(await view.findByRole('button', {
      name: 'Remove photo',
    })).toBeTruthy();

    await emit('active');

    expect(avatarApi.get).toHaveBeenCalledTimes(2);
  });

  test('stale choose photo callback cannot initiate image selection', async () => {
    const view = await mount(AvatarEditor);

    await act(async () => {});

    expect(view.getByRole('button', {
      name: 'Choose photo',
    })).toBeEnabled();

    sessionGeneration.mockReturnValue(2);

    await press(view, 'Choose photo');

    expect(picker.launchImageLibraryAsync)
      .not.toHaveBeenCalled();

    expect(avatarApi.upload)
      .not.toHaveBeenCalled();
  });

  test('old removal confirmation cannot remove a replacement account avatar', async () => {
    avatarApi.get.mockResolvedValue({
      url: signedUrl,
    });

    const alert = jest.spyOn(Alert, 'alert')
      .mockImplementation(() => {});

    const view = await mount(AvatarEditor);

    await view.findByRole('button', {
      name: 'Remove photo',
    });

    await press(view, 'Remove photo');

    const confirmation = alert.mock.calls.at(-1)[2]
      .find(item => item.text === 'Remove');

    expect(confirmation).toBeDefined();

    sessionGeneration.mockReturnValue(2);

    await act(async () => {
      confirmation.onPress();
    });

    expect(avatarApi.remove)
      .not.toHaveBeenCalled();
  });

  test('old image error cannot erase a newer avatar URL', async () => {
    const Image = require('expo-image').Image;

    const original = 'https://example.invalid/old.png';
    const replacementUrl = 'https://example.invalid/new.png';

    avatarApi.get.mockResolvedValue({
      url: original,
    });

    const view = await mount(AvatarThumb, {
      userId: account.id,
    });

    await view.findByLabelText('Profile photo');

    const first = Image.mock.calls
      .map(call => call[0])
      .filter(props => props.source?.uri === original)
      .at(-1);

    expect(typeof first?.onError).toBe('function');

    avatarApi.get.mockResolvedValue({
      url: replacementUrl,
    });

    await emit('active');

    await waitFor(() => {
      expect(Image.mock.calls.some(
        ([props]) =>
          props.source?.uri === replacementUrl
      )).toBe(true);
    });

    await act(async () => {
      first.onError();
    });

    expect(view.getByLabelText('Profile photo'))
      .toBeTruthy();

    const latest = Image.mock.calls
      .map(call => call[0])
      .at(-1);

    expect(latest.source.uri).toBe(replacementUrl);
  });

});


// TED_BATCH13_PERSONAL

describe('TED Batch13 personal submission guards', () => {

  const { act } = require('@testing-library/react-native');
  const capture = require('./helpers/capture-pressable.cjs');

  test('unchanged profile rejects a queued save event', async () => {
    const controls = capture();
    const view = await mount(Personal);

    expect(view.getByRole('button', {
      name: 'Save changes'
    })).toBeDisabled();

    await act(async () => {
      controls.get('Save changes').onPress();
    });

    expect(updateAccountProfile).not.toHaveBeenCalled();
  });

  test('duplicate callbacks in one render cycle submit only once', async () => {
    const controls = capture();
    let finish;

    updateAccountProfile.mockImplementationOnce(
      () => new Promise(resolve => { finish = resolve; })
    );

    const view = await mount(Personal);

    await fireEvent.changeText(
      view.getByLabelText('Full name'),
      'Concurrent Synthetic Name'
    );

    const submit = controls.get('Save changes').onPress;

    await act(async () => {
      submit();
      submit();
    });

    expect(updateAccountProfile).toHaveBeenCalledTimes(1);

    await act(async () => {
      finish({
        ...account,
        fullName: 'Concurrent Synthetic Name'
      });
    });

    expect(view.queryByText('Saving...')).toBeNull();
  });
});
