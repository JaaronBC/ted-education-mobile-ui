import { useLanguage as useLocale10 } from '@/i18n/LanguageContext';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';

import { AppText as Text } from '../../../components/ui/AppText';
import { useSession } from '../../../contexts/SessionContext';
import { avatarApi } from '../api/avatarApi';
import { sessionGeneration } from '../../../services/sessionTokens';
import { theme } from '../../../constants/theme';

const C = theme.colors;

type SelectedPhoto = {
  uri: string;
  mimeType: string;
};

export default function AvatarEditor() {
  const { user } = useSession();

  if (!user) return null;

  const epoch = sessionGeneration();

  return (
    <AvatarEditorSession
      key={user.id + ':' + epoch}
      epoch={epoch}
    />
  );
}

function AvatarEditorSession({
  epoch,
}: {
  epoch: number;
}) {
  const { tr: tr10 } = useLocale10();
  const { getToken } = useSession();

  const [url, setUrl] = useState<string | null>(null);
  const [preview, setPreview] = useState<SelectedPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const mounted = useRef(false);
  const locked = useRef(false);
  const revision = useRef({ value: 0 });

  useEffect(() => {
    const cleanupCounter = revision.current;

    mounted.current = true;

    return () => {
      mounted.current = false;
      cleanupCounter.value++;
    };
  }, []);

  function isCurrent() {
    return mounted.current && epoch === sessionGeneration();
  }

  function assertCurrent() {
    if (!isCurrent()) {
      throw Error('Session changed.');
    }
  }

  function beginOperation() {
    if (!isCurrent() || locked.current) {
      return false;
    }

    locked.current = true;
    revision.current.value++;
    setBusy(true);
    setMessage('');
    return true;
  }

  function endOperation() {
    locked.current = false;

    if (isCurrent()) {
      setBusy(false);
    }
  }

  useFocusEffect(
    useCallback(() => {
      let active = true;
      let reading = false;

      async function loadAvatar() {
        if (
          !active ||
          reading ||
          locked.current ||
          epoch !== sessionGeneration()
        ) {
          return;
        }

        reading = true;
        const requestRevision = revision.current.value;

        function current() {
          return (
            active &&
            mounted.current &&
            epoch === sessionGeneration() &&
            requestRevision === revision.current.value
          );
        }

        try {
          const token = await getToken();

          if (!current() || !token) return;

          const result = await avatarApi.get(token);

          if (current()) {
            setUrl(result.url);
          }
        } catch {
          if (current()) {
            setUrl(null);
            setMessage('Profile photo unavailable.');
          }
        } finally {
          reading = false;
        }
      }

      void loadAvatar();

      const timer = setInterval(() => {
        void loadAvatar();
      }, 240000);

      const appStateSubscription = AppState.addEventListener(
        'change',
        state => {
          if (state === 'active') {
            void loadAvatar();
          }
        },
      );

      return () => {
        active = false;
        clearInterval(timer);
        appStateSubscription.remove();
      };
    }, [epoch, getToken]),
  );

  async function chooseAndUpload() {
    if (!beginOperation()) return;

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      assertCurrent();

      if (result.canceled || !result.assets[0]) {
        return;
      }

      const photo = result.assets[0];

      if (
        photo.fileSize !== undefined &&
        photo.fileSize > 3 * 1024 * 1024
      ) {
        setMessage('Photo exceeds 3 MB.');
        return;
      }

      const mimeType = photo.mimeType ?? 'image/jpeg';

      if (
        !['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)
      ) {
        setMessage('Use JPEG, PNG or WebP.');
        return;
      }

      const selectedPhoto = {
        uri: photo.uri,
        mimeType,
      };

      setPreview(selectedPhoto);

      const token = await getToken();

      assertCurrent();

      if (!token) {
        throw Error('Sign in again.');
      }

      const uploadResult = await avatarApi.upload(
        token,
        selectedPhoto.uri,
        selectedPhoto.mimeType,
      );

      assertCurrent();

      setUrl(uploadResult.url);
      setPreview(null);
      setMessage('Profile photo updated.');
    } catch (error) {
      if (isCurrent()) {
        setPreview(null);
        setMessage(
          error instanceof Error
            ? error.message
            : 'Upload could not be confirmed.',
        );
      }
    } finally {
      endOperation();
    }
  }

  async function remove() {
    if (!beginOperation()) return;

    try {
      const token = await getToken();

      assertCurrent();

      if (!token) throw Error('Sign in again.');

      await avatarApi.remove(token);

      assertCurrent();

      setPreview(null);
      setUrl(null);
      setMessage('Profile photo removed.');
    } catch (error) {
      if (isCurrent()) {
        setMessage(
          error instanceof Error
            ? error.message
            : 'Removal could not be confirmed.',
        );
      }
    } finally {
      endOperation();
    }
  }

  const displayUri = preview?.uri || url || null;

  return (
    <View style={styles.wrapper}>
      <View style={styles.avatarShell}>
        <View style={styles.avatar}>
          {displayUri ? (
            <Image
              source={{ uri: displayUri }}
              style={styles.photo}
              accessibilityLabel={tr10('Profile photo')}
              cachePolicy="none"
            />
          ) : (
            <Text style={styles.placeholder}>{tr10('Profile photo')}</Text>
          )}
          {busy ? (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator color={C.background} />
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.buttonRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: Boolean(busy) }}
          disabled={busy}
          style={[styles.primaryAction, busy && styles.disabledAction]}
          onPress={() => {
            void chooseAndUpload();
          }}
        >
          <Text style={styles.primaryActionText}>{tr10('Choose photo')}</Text>
        </Pressable>

        {url ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: Boolean(busy) }}
            disabled={busy}
            style={[styles.secondaryAction, busy && styles.disabledAction]}
            onPress={() =>
              Alert.alert(
                tr10('Remove profile photo?'),
                'Your default avatar will be restored.',
                [
                  { text: tr10('Cancel'), style: 'cancel' },
                  {
                    text: tr10('Remove'),
                    style: 'destructive',
                    onPress: () => {
                      void remove();
                    },
                  },
                ],
              )
            }
          >
            <Text style={styles.secondaryActionText}>
              {tr10('Remove photo')}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {message ? (
        <Text accessibilityLiveRegion="polite" style={styles.message}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  avatarShell: {
    padding: 4,
    borderRadius: 60,
    backgroundColor: '#F3F7F9',
  },
  avatar: {
    width: 112,
    height: 112,
    borderRadius: 56,
    overflow: 'hidden',
    backgroundColor: C.lightBlue,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    color: C.darkBlue,
    fontSize: 13,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(31, 41, 51, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  primaryAction: {
    minHeight: 44,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: C.lightBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryActionText: {
    color: C.darkBlue,
    fontSize: 14,
    fontWeight: '600',
  },
  secondaryAction: {
    minHeight: 44,
    paddingHorizontal: 8,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionText: {
    color: C.error,
    fontSize: 14,
    fontWeight: '500',
  },
  disabledAction: {
    opacity: 0.65,
  },
  message: {
    color: C.secondaryText,
    fontSize: 12,
    textAlign: 'center',
    maxWidth: 260,
  },
});
