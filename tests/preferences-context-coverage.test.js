/* global jest, test, expect, beforeEach, afterEach */

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(),
    setItem: jest.fn(),
  },
}));

jest.mock('../src/contexts/SessionContext', () => ({
  useSession: jest.fn(),
}));

jest.mock('../src/services/sessionTokens', () => ({
  sessionGeneration: jest.fn(),
}));

const React = require('react');

const {
  renderHook,
  act,
  waitFor,
} = require('@testing-library/react-native');

const {
  AccessibilityInfo,
} = require('react-native');

const storage = require(
  '@react-native-async-storage/async-storage'
).default;

const {
  useSession,
} = require('../src/contexts/SessionContext');

const {
  sessionGeneration,
} = require('../src/services/sessionTokens');

const {
  LanguageProvider,
  useLanguage,
  LANGUAGES,
} = require('../src/i18n/LanguageContext');

const {
  translate,
  translateKey,
} = require('../src/i18n/translations');

const {
  AccessibilityProvider,
  useAccessibility,
} = require('../src/contexts/AccessibilityContext');

let state;
let epoch;
let motionListener;
let removeListener;

const user = {
  id: 'test-owner',
  preferredLanguage: 'es',
  onboardingCompletedAt: '2026-12-01',
  fontScale: 1.25,
  highContrast: true,
};

beforeEach(() => {
  jest.resetAllMocks();

  epoch = 1;

  state = {
    user: null,
    loading: false,
    updateAccountProfile: jest.fn().mockResolvedValue(user),
  };

  useSession.mockImplementation(() => state);
  sessionGeneration.mockImplementation(() => epoch);

  storage.getItem.mockResolvedValue(null);
  storage.setItem.mockResolvedValue(undefined);

  removeListener = jest.fn();

  jest.spyOn(
    AccessibilityInfo,
    'addEventListener'
  ).mockImplementation((_event, fn) => {
    motionListener = fn;
    return { remove: removeListener };
  });

  jest.spyOn(
    AccessibilityInfo,
    'isReduceMotionEnabled'
  ).mockResolvedValue(false);
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

async function invoke(fn) {
  let result;
  let error;

  await act(async () => {
    try {
      result = await fn();
    } catch (caught) {
      error = caught;
    }
  });

  if (error) throw error;

  return result;
}

async function language() {
  return await renderHook(
    () => useLanguage(),
    { wrapper: LanguageProvider }
  );
}

async function accessibility() {
  const hook = await renderHook(
    () => useAccessibility(),
    { wrapper: AccessibilityProvider }
  );

  await waitFor(() => {
    expect(hook.result.current.ready).toBe(true);
  });

  return hook;
}

test('registers the five supported languages', () => {
  expect(LANGUAGES.map(item => item.code))
    .toEqual(['en', 'zh', 'ja', 'ko', 'es']);
});

test('guest language defaults to English', async () => {
  const { result } = await language();

  expect(result.current.language).toBe('en');

  expect(result.current.t('Cancel'))
    .toBe(translate('en', 'Cancel'));

  expect(result.current.tr('Cancel'))
    .toBe(translateKey('en', 'Cancel'));
});

test('language hook requires its provider', () => {
  const useContext = jest.spyOn(React, 'useContext')
    .mockReturnValue(null);
  expect(() => useLanguage()).toThrow('LanguageProvider missing');
  useContext.mockRestore();
});

test('restores the saved device language', async () => {
  storage.getItem.mockResolvedValue('ja');

  const { result } = await language();

  await waitFor(() => {
    expect(result.current.language).toBe('ja');
  });

  expect(storage.getItem)
    .toHaveBeenCalledWith('@ted/language/v1');
});

test('failed language storage read preserves English fallback',
  async () => {
    storage.getItem.mockRejectedValue(Error('read failed'));

    const { result } = await language();

    expect(result.current.language).toBe('en');
  }
);

test.each(['zh', 'ja', 'ko', 'es', 'en'])(
  'guest language selection persists %s',
  async next => {
    const { result } = await language();

    await invoke(() => result.current.setLanguage(next));

    expect(result.current.language).toBe(next);

    expect(storage.setItem)
      .toHaveBeenCalledWith('@ted/language/v1', next);

    expect(state.updateAccountProfile).not.toHaveBeenCalled();
  }
);

test('guest language persistence is abandoned after the session changes',
  async () => {
    const { result } = await language();
    await act(async () => {
      const selection = result.current.setLanguage('zh');
      ++epoch;
      await selection;
    });

    expect(storage.setItem).not.toHaveBeenCalled();
  }
);

test('rejects unsupported language selections', async () => {
  const { result } = await language();

  await expect(invoke(
    () => result.current.setLanguage('unsupported')
  )).rejects.toThrow('Session changed');

  expect(storage.setItem).not.toHaveBeenCalled();
});

test('failed guest persistence does not block future selections',
  async () => {
    const { result } = await language();

    storage.setItem.mockRejectedValueOnce(Error('disk failure'));

    await expect(invoke(
      () => result.current.setLanguage('zh')
    )).rejects.toThrow('disk failure');

    await invoke(() => result.current.setLanguage('ja'));

    expect(result.current.language).toBe('ja');
    expect(storage.setItem).toHaveBeenCalledTimes(2);
  }
);

test('completed accounts prefer server language over guest storage',
  async () => {
    state.user = user;
    storage.getItem.mockResolvedValue('ja');

    const { result } = await language();

    expect(result.current.language).toBe('es');

    await invoke(() => result.current.setLanguage('zh'));

    expect(state.updateAccountProfile)
      .toHaveBeenCalledWith({ preferredLanguage: 'zh' });

    expect(storage.setItem).not.toHaveBeenCalled();
  }
);

test('onboarding keeps the newly selected language', async () => {
  state.user = {
    ...user,
    onboardingCompletedAt: null,
  };

  const { result } = await language();

  await invoke(() => result.current.setLanguage('ko'));

  expect(result.current.language).toBe('ko');

  expect(state.updateAccountProfile)
    .toHaveBeenCalledWith({ preferredLanguage: 'ko' });
});

test('pending account language and out-of-order writes keep the newest choice',
  async () => {
    state.user = user;
    const resolves = [];
    state.updateAccountProfile.mockImplementation(patch => new Promise(resolve => {
      resolves.push(() => {
        state.user = { ...state.user, ...patch };
        resolve(state.user);
      });
    }));

    const { result } = await language();
    let first;
    let second;

    await act(async () => {
      first = result.current.setLanguage('ja');
      await Promise.resolve();
    });
    expect(result.current.language).toBe('ja');

    await act(async () => {
      second = result.current.setLanguage('zh');
      await Promise.resolve();
    });
    expect(result.current.language).toBe('zh');

    await act(async () => resolves[0]());
    await first;
    expect(result.current.language).toBe('zh');

    await act(async () => resolves[1]());
    await second;
    expect(result.current.language).toBe('zh');
  }
);

test('stale account language writes do not update the current selection',
  async () => {
    let finishUpdate;
    state.user = user;
    state.updateAccountProfile.mockImplementation(() => new Promise(resolve => {
      finishUpdate = resolve;
    }));

    const { result } = await language();
    await act(async () => {
      const selection = result.current.setLanguage('zh');
      ++epoch;
      finishUpdate(user);
      await selection;
    });

    expect(result.current.language).toBe('es');
  }
);

test('account language update failure restores server preference',
  async () => {
    state.user = user;

    state.updateAccountProfile.mockRejectedValue(
      Error('server unavailable')
    );

    const { result } = await language();

    await expect(invoke(
      () => result.current.setLanguage('zh')
    )).rejects.toThrow('server unavailable');

    expect(result.current.language).toBe('es');
  }
);

test('stale language handler cannot update another session',
  async () => {
    const { result } = await language();

    const oldHandler = result.current.setLanguage;

    ++epoch;

    await expect(
      oldHandler('zh')
    ).rejects.toThrow('Session changed');

    expect(storage.setItem).not.toHaveBeenCalled();
  }
);

test('guest accessibility defaults are safe', async () => {
  const { result } = await accessibility();

  expect(result.current).toMatchObject({
    fontScale: 1,
    highContrast: false,
    reduceMotion: false,
    ready: true,
    saveStatus: 'idle',
  });
});

test.each([
  [{ fontScale: 1.52, highContrast: true }, 1.5, true],
  [{ fontScale: 4, highContrast: false }, 2, false],
  [{ fontScale: 0.5, highContrast: true }, 1, true],
  [{ fontScale: 'bad', highContrast: 'bad' }, 1, false],
  [null, 1, false],
  ['bad', 1, false],
])('restores and validates preferences %j',
  async (stored, fontScale, highContrast) => {
    storage.getItem.mockResolvedValue(
      JSON.stringify(stored)
    );

    const { result } = await accessibility();

    expect(result.current.fontScale).toBe(fontScale);
    expect(result.current.highContrast).toBe(highContrast);
  }
);

test('malformed stored preferences retain defaults', async () => {
  storage.getItem.mockResolvedValue('{invalid');

  const { result } = await accessibility();

  expect(result.current.fontScale).toBe(1);
  expect(result.current.highContrast).toBe(false);
});

test('system reduce motion events update accessibility state',
  async () => {
    const hook = await accessibility();

    await invoke(() => motionListener(true));

    expect(hook.result.current.reduceMotion).toBe(true);

    await invoke(() => motionListener(false));

    expect(hook.result.current.reduceMotion).toBe(false);

    await hook.unmount();

    expect(removeListener).toHaveBeenCalled();
  }
);

test('initial reduce motion setting is respected', async () => {
  AccessibilityInfo.isReduceMotionEnabled.mockResolvedValue(true);

  const { result } = await accessibility();

  await waitFor(() => {
    expect(result.current.reduceMotion).toBe(true);
  });
});

test('guest preferences persist after the debounce interval',
  async () => {
    const { result } = await accessibility();

    await invoke(() => {
      result.current.setFontScale(1.7);
      result.current.setHighContrast(true);
    });

    expect(result.current.fontScale).toBeCloseTo(1.7);
    expect(result.current.highContrast).toBe(true);

    await waitFor(() => {
      expect(result.current.saveStatus).toBe('saved');
    }, { timeout: 3000 });

    expect(storage.setItem).toHaveBeenCalledWith(
      '@ted/accessibility/v1',
      JSON.stringify({
        fontScale: 1.7,
        highContrast: true,
      })
    );

    expect(state.updateAccountProfile).not.toHaveBeenCalled();
  }
);

test('failed guest preferences can be retried', async () => {
  const { result } = await accessibility();

  storage.setItem.mockRejectedValueOnce(Error('disk failure'));

  await invoke(() => result.current.setFontScale(1.5));

  await waitFor(() => {
    expect(result.current.saveStatus).toBe('error');
  }, { timeout: 3000 });

  await invoke(() => result.current.retrySave());

  await waitFor(() => {
    expect(result.current.saveStatus).toBe('saved');
  }, { timeout: 3000 });

  expect(storage.setItem).toHaveBeenCalledTimes(2);
});

test('reset restores accessibility defaults', async () => {
  storage.getItem.mockResolvedValue(
    '{"fontScale":1.8,"highContrast":true}'
  );

  const { result } = await accessibility();

  await invoke(() => result.current.resetPreferences());

  expect(result.current.fontScale).toBe(1);
  expect(result.current.highContrast).toBe(false);

  await waitFor(() => {
    expect(result.current.saveStatus).toBe('saved');
  }, { timeout: 3000 });
});

test('authenticated preferences come from the account',
  async () => {
    state.user = user;

    const { result } = await accessibility();

    expect(result.current.fontScale).toBe(1.25);
    expect(result.current.highContrast).toBe(true);

    await invoke(() => result.current.setFontScale(1.8));

    await waitFor(() => {
      expect(result.current.saveStatus).toBe('saved');
    }, { timeout: 3000 });

    expect(state.updateAccountProfile)
      .toHaveBeenCalledWith({
        fontScale: 1.8,
        highContrast: true,
      });

    expect(storage.setItem).not.toHaveBeenCalled();
  }
);

test('account save failure is visible and retryable', async () => {
  state.user = user;

  state.updateAccountProfile.mockRejectedValueOnce(
    Error('temporary failure')
  );

  const { result } = await accessibility();

  await invoke(() => result.current.setHighContrast(false));

  await waitFor(() => {
    expect(result.current.saveStatus).toBe('error');
  }, { timeout: 3000 });

  await invoke(() => result.current.retrySave());

  await waitFor(() => {
    expect(result.current.saveStatus).toBe('saved');
  }, { timeout: 3000 });

  expect(state.updateAccountProfile).toHaveBeenCalledTimes(2);
});

test('incomplete onboarding defers automatic account persistence',
  async () => {
    jest.useFakeTimers();

    state.user = {
      ...user,
      onboardingCompletedAt: null,
    };

    const { result } = await accessibility();

    await invoke(() => result.current.setFontScale(1.5));

    expect(result.current.fontScale).toBe(1.5);
    expect(result.current.saveStatus).toBe('idle');

    await act(async () => {
      await jest.advanceTimersByTimeAsync(1000);
    });

    expect(state.updateAccountProfile).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
  }
);

test('stale accessibility handler cannot save into a new account',
  async () => {
    const { result } = await accessibility();

    const oldSetter = result.current.setFontScale;

    ++epoch;

    await invoke(() => oldSetter(2));

    expect(result.current.fontScale).toBe(1);
    expect(storage.setItem).not.toHaveBeenCalled();
  }
);

test('non-finite font size is normalized to one', async () => {
  state.user = {
    ...user,
    fontScale: Infinity,
  };

  const { result } = await accessibility();

  expect(result.current.fontScale).toBe(1);
});



// TED_BATCH06_PREFERENCES

describe('Accessibility persistence edge cases', () => {
  test('accessibility hook requires its provider', async () => {
    await expect(
      renderHook(() => useAccessibility())
    ).rejects.toThrow('AccessibilityProvider is required');
  });

  test('retry without a pending draft does not write preferences', async () => {
    const { result } = await accessibility();

    await invoke(() => result.current.retrySave());

    expect(result.current.saveStatus).toBe('idle');
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(state.updateAccountProfile).not.toHaveBeenCalled();
  });

  test('device reduce motion lookup failure preserves a safe default', async () => {
    AccessibilityInfo.isReduceMotionEnabled
      .mockRejectedValue(new Error('Unavailable'));

    const { result } = await accessibility();

    expect(result.current.reduceMotion).toBe(false);
  });

  test('reduce motion event wins over a late initial device lookup', async () => {
    let finish;

    AccessibilityInfo.isReduceMotionEnabled
      .mockImplementation(() => new Promise(resolve => {
        finish = resolve;
      }));

    const { result } = await accessibility();

    await invoke(() => motionListener(true));

    await act(async () => {
      finish(false);
    });

    expect(result.current.reduceMotion).toBe(true);
  });

  test('stale accessibility debounce cannot save into another session', async () => {
    jest.useFakeTimers();

    const { result } = await accessibility();

    await invoke(() => result.current.setFontScale(1.8));

    ++epoch;

    await act(async () => {
      await jest.advanceTimersByTimeAsync(1000);
    });

    expect(storage.setItem).not.toHaveBeenCalled();
    expect(state.updateAccountProfile).not.toHaveBeenCalled();
  });

  test('unmount cancels pending accessibility writes', async () => {
    jest.useFakeTimers();

    const hook = await accessibility();

    await invoke(() =>
      hook.result.current.setHighContrast(true)
    );

    await hook.unmount();

    await act(async () => {
      await jest.advanceTimersByTimeAsync(1000);
    });

    expect(storage.setItem).not.toHaveBeenCalled();
  });

  test('drafts from the previous owner are discarded after an account switch', async () => {
    const hook = await accessibility();
    await invoke(() => hook.result.current.setFontScale(1.25));

    state.user = user;
    await act(async () => hook.rerender());

    expect(hook.result.current.fontScale).toBe(user.fontScale);
    expect(state.updateAccountProfile).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
  });
});



// TED_BATCH09_PREFERENCES

describe('TED Batch09 accessibility isolation', () => {

  test('account replacement discards an unsaved guest draft', async () => {
    jest.useFakeTimers();

    const h = await accessibility();

    await invoke(() =>
      h.result.current.setFontScale(1.8)
    );

    expect(h.result.current.fontScale)
      .toBeCloseTo(1.8);

    state.user = user;
    ++epoch;

    await h.rerender();

    expect(h.result.current.fontScale)
      .toBeCloseTo(user.fontScale);

    expect(h.result.current.highContrast)
      .toBe(user.highContrast);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(1000);
    });

    expect(storage.setItem).not.toHaveBeenCalled();

    expect(state.updateAccountProfile)
      .not.toHaveBeenCalled();

    expect(h.result.current.saveStatus)
      .toBe('idle');
  });

  test.each([false, true])(
    'obsolete preference save result cannot affect replacement account, rejection=%s',
    async reject => {
      jest.useFakeTimers();

      state.user = user;

      let finish;
      let fail;

      state.updateAccountProfile
        .mockImplementationOnce(() =>
          new Promise((resolve, rejectPromise) => {
            finish = resolve;
            fail = rejectPromise;
          })
        );

      const h = await accessibility();

      await invoke(() =>
        h.result.current.setFontScale(1.8)
      );

      await act(async () => {
        await jest.advanceTimersByTimeAsync(500);
      });

      expect(state.updateAccountProfile)
        .toHaveBeenCalledTimes(1);

      expect(typeof finish).toBe('function');

      state.user = {
        ...user,
        id: 'replacement-synthetic-owner',
        fontScale: 1.5,
        highContrast: false,
      };

      ++epoch;

      await h.rerender();

      await act(async () => {
        if (reject) {
          fail(Error('Obsolete account save'));
        } else {
          finish({
            ...user,
            fontScale: 1.8,
          });
        }
      });

      expect(h.result.current.fontScale)
        .toBeCloseTo(1.5);

      expect(h.result.current.highContrast)
        .toBe(false);

      expect(h.result.current.saveStatus)
        .toBe('idle');

      expect(storage.setItem).not.toHaveBeenCalled();
    }
  );

  test('obsolete queued guest preference write is discarded', async () => {
    jest.useFakeTimers();

    let finishFirst;

    storage.setItem.mockImplementationOnce(() =>
      new Promise(resolve => {
        finishFirst = resolve;
      })
    );

    const h = await accessibility();

    await invoke(() =>
      h.result.current.setFontScale(1.2)
    );

    await act(async () => {
      await jest.advanceTimersByTimeAsync(500);
    });

    expect(storage.setItem).toHaveBeenCalledTimes(1);

    await invoke(() =>
      h.result.current.setFontScale(1.5)
    );

    await act(async () => {
      await jest.advanceTimersByTimeAsync(500);
    });

    expect(storage.setItem).toHaveBeenCalledTimes(1);

    await invoke(() =>
      h.result.current.setFontScale(1.8)
    );

    await act(async () => {
      await jest.advanceTimersByTimeAsync(500);
    });

    await act(async () => {
      finishFirst();
    });

    await waitFor(() => {
      expect(storage.setItem).toHaveBeenCalledTimes(2);

      expect(h.result.current.saveStatus)
        .toBe('saved');
    });

    expect(storage.setItem).toHaveBeenLastCalledWith(
      '@ted/accessibility/v1',
      JSON.stringify({
        fontScale: 1.8,
        highContrast: false,
      })
    );

    expect(h.result.current.fontScale)
      .toBeCloseTo(1.8);
  });

  test('late preference restoration after unmount does not persist data', async () => {
    let finish;

    storage.getItem.mockImplementationOnce(() =>
      new Promise(resolve => {
        finish = resolve;
      })
    );

    const h = await renderHook(
      () => useAccessibility(),
      { wrapper: AccessibilityProvider }
    );

    expect(typeof finish).toBe('function');

    await h.unmount();

    await act(async () => {
      finish(JSON.stringify({
        fontScale: 1.8,
        highContrast: true,
      }));
    });

    expect(storage.setItem).not.toHaveBeenCalled();

    expect(state.updateAccountProfile)
      .not.toHaveBeenCalled();

    expect(removeListener).toHaveBeenCalled();
  });

  test('reduce motion event after provider cleanup has no side effects', async () => {
    const h = await accessibility();

    const listener = motionListener;

    await h.unmount();

    await act(async () => {
      listener(true);
    });

    expect(removeListener).toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();

    expect(state.updateAccountProfile)
      .not.toHaveBeenCalled();
  });
});


// TED_BATCH12R_PREFERENCES

test('TED Batch12R preference completion discards only its own draft', () => {
  const { discardPreferenceDraft } = require(
    '../src/contexts/AccessibilityContext'
  );

  const draft = {
    scope: 'guest:1',
    revision: 2,
    fontScale: 1.5,
    highContrast: true
  };

  expect(
    discardPreferenceDraft(draft, 2)
  ).toBeNull();

  expect(
    discardPreferenceDraft(draft, 1)
  ).toBe(draft);

  expect(
    discardPreferenceDraft(null, 1)
  ).toBeNull();
});
