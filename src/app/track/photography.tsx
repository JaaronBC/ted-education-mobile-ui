import { CameraView, type CameraType, useCameraPermissions } from 'expo-camera';
import * as MediaLibrary from 'expo-media-library';
import * as FileSystem from 'expo-file-system/legacy';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Image, Linking, Platform, StyleSheet, View } from 'react-native';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppButton from '@/components/ui/app-button';
import { TrackPage, TrackTitle, TrackText, trackPath } from '@/features/track/TrackUI';
import { useLanguage } from '@/i18n/LanguageContext';
import { theme } from '@/constants/theme';

const photoCriteria = ["Upgaze", "Right Gaze", "Left Gaze", "Down Gaze", "Straight Ahead", "Worm's Eye View"];
const photoGuides = [
  require("../../../assets/images/photoguide1.png"),
  require("../../../assets/images/photoguide2.png"),
  require("../../../assets/images/photoguide3.png"),
  require("../../../assets/images/photoguide4.png"),
  require("../../../assets/images/photoguide5.png"),
  require("../../../assets/images/photoguide6.png"),
];
const photographyTips = [
  "Use a smartphone with good lighting.",
  "Keep your head facing forward and hold the camera at eye level (1-2 feet away).",
  "Move only your eyes, not your head.",
];

// Temporary capture files are not stored in assessment history. Only an explicit
// export copies them into the device-wide photo library.
async function discardCache(uri: string) {
  if (FileSystem.cacheDirectory && uri.startsWith(FileSystem.cacheDirectory)) {
    try { await FileSystem.deleteAsync(uri, { idempotent: true }); } catch { /* OS cache can be reclaimed later */ }
  }
}
export default function ImagingScreen() {
  const router = useRouter();
  const { t } = useLanguage();
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [mediaPermission, requestMediaPermission] = MediaLibrary.usePermissions({ writeOnly: true, granularPermissions: ['photo'] });
  const [stage, setStage] = useState<'overview' | 'guide' | 'camera' | 'review' | 'complete'>('overview');
  const [facing, setFacing] = useState<CameraType>('back');
  const [index, setIndex] = useState(0);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [cameraKey, setCameraKey] = useState(0);
  const [focused, setFocused] = useState(false);
  const [saving, setSaving] = useState(false);
  const [photos, setPhotos] = useState<(string | null)[]>(() => photoCriteria.map(() => null));
  const [exported, setExported] = useState<number[]>([]);
  const photosRef = useRef(photos);
  const exportedRef = useRef<number[]>([]);
  const lock = useRef(false);
  const mounted = useRef(true);
  const cameraRef = useRef<CameraView>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; for (const uri of photosRef.current) if (uri) void discardCache(uri); }; }, []);
  const exit = useCallback(() => {
    if (lock.current) return;
    if (stage === 'overview' || stage === 'complete') { router.dismissTo(trackPath); return; }
    Alert.alert(t('Leave photo session?'), t(exportedRef.current.length ? 'Photos already saved to the device library will remain there. Unsaved photos will be discarded.' : 'Unsaved photos will be discarded.'), [{ text: t('Cancel'), style: 'cancel' }, { text: t('Leave'), style: 'destructive', onPress: () => { if (mounted.current && !lock.current) router.dismissTo(trackPath); } }]);
  }, [router, stage, t]);
  useFocusEffect(useCallback(() => { setFocused(true); const sub = BackHandler.addEventListener('hardwareBackPress', () => { exit(); return true; }); return () => { setFocused(false); setCameraReady(false); sub.remove(); }; }, [exit]));
  function openCamera() { setCameraReady(false); setCameraError(false); setCameraKey(n => n + 1); setStage('camera'); }
  function flip() { if (lock.current) return; setCameraReady(false); setCameraError(false); setFacing(f => f === 'back' ? 'front' : 'back'); setCameraKey(n => n + 1); }
  async function capture() {
    if (lock.current || !cameraReady || !cameraRef.current) return;
    lock.current = true; setSaving(true);
    try {
      const photo = await cameraRef.current.takePictureAsync();
      if (!mounted.current) { if (photo?.uri) void discardCache(photo.uri); return; }
      if (!photo?.uri) throw new Error('No photo');
      const old = photosRef.current[index];
      const next = [...photosRef.current]; next[index] = photo.uri; photosRef.current = next; setPhotos(next);
      if (old && old !== photo.uri) void discardCache(old);
      setCameraReady(false); setStage('guide');
    } catch { if (mounted.current) Alert.alert(t('Could not take the picture. Please try again.')); }
    finally { lock.current = false; if (mounted.current) setSaving(false); }
  }
  function next() { if (index === photoCriteria.length - 1) setStage('review'); else { setIndex(index + 1); setStage('guide'); } }
  async function saveAll() {
    // Freeze the validated angle list before any asynchronous permission or export work.
    const snapshot = photosRef.current.filter((uri): uri is string => Boolean(uri));
    if (lock.current || snapshot.length !== photoCriteria.length) return;
    if (Platform.OS === 'web') { Alert.alert(t('Not supported'), t('Saving photos to the photo library is only available on iOS and Android.')); return; }
    lock.current = true; setSaving(true);
    try {
      const permission = mediaPermission?.granted ? mediaPermission : await requestMediaPermission();
      if (!mounted.current) return;
      if (!permission.granted) {
        Alert.alert(t('Permission needed'), t('Allow photo access to save pictures to your library.'), [{ text: t('Cancel'), style: 'cancel' }, ...(permission.canAskAgain === false ? [{ text: t('Open Settings'), onPress: () => { void Linking.openSettings().catch(() => Alert.alert(t('Unable to open settings'))); } }] : [])]);
        return;
      }
      for (let i = 0; i < snapshot.length; i++) {
        if (!mounted.current) return;
        if (exportedRef.current.includes(i)) continue;
        await MediaLibrary.Asset.create(snapshot[i]);
        exportedRef.current = [...exportedRef.current, i];
        if (mounted.current) setExported(exportedRef.current);
      }
      if (mounted.current) setStage('complete');
    } catch { if (mounted.current) Alert.alert(t('Unable to save all photos'), t('Previously saved photos are kept. Retry to save the remaining photos.')); }
    finally { lock.current = false; if (mounted.current) setSaving(false); }
  }
  const exitButton = <AppButton title="Back to Track" variant="secondary" disabled={saving} onPress={exit} />;
  if (stage === 'camera' && focused && cameraPermission?.granted) return <><Stack.Screen options={{ gestureEnabled: false }} /><SafeAreaView style={styles.cameraPage} edges={['top','bottom']}>
    <View style={styles.controls}><TrackTitle>{photoCriteria[index]}</TrackTitle>{exitButton}</View>
    {cameraError ? <View style={styles.controls}><TrackText>Camera could not be opened.</TrackText><AppButton title="Retry" onPress={openCamera} /><AppButton title="Back to instructions" variant="secondary" onPress={() => setStage('guide')} /></View> : <CameraView key={cameraKey} ref={cameraRef} style={styles.camera} facing={facing} mirror={facing === 'front'} onCameraReady={() => setCameraReady(true)} onMountError={() => { setCameraReady(false); setCameraError(true); }} />}
    {!cameraError && <View style={styles.controls}><AppButton title="Flip camera" onPress={flip} disabled={saving} variant="secondary"/><AppButton title={saving ? 'Taking picture...' : 'Take picture'} disabled={!cameraReady || saving} onPress={() => { void capture(); }}/><AppButton title="Back to instructions" variant="secondary" disabled={saving} onPress={() => { setCameraReady(false); setStage('guide'); }}/></View>}
  </SafeAreaView></>;
  return <><Stack.Screen options={{ gestureEnabled: false }} /><TrackPage>
    {exitButton}
    {stage === 'overview' ? <><TrackTitle>Before Taking Photos:</TrackTitle>{photographyTips.map(tip => <TrackText key={tip}>{tip}</TrackText>)}<TrackText>Photos remain temporary until you choose to save them. Saved photos go to your device-wide photo library and may sync through your phone settings. They are not private account records in TED.</TrackText><AppButton title="Continue" onPress={() => setStage('guide')}/></> : stage === 'complete' ? <><TrackTitle>Picture taking complete</TrackTitle><TrackText>All photos were saved to your device photo library. Share them directly with your clinician if you choose.</TrackText></> : stage === 'review' ? <><TrackTitle>Review photos</TrackTitle><TrackText>Confirm the angles before saving. Photos already exported cannot be changed here.</TrackText>{photos.map((uri, i) => <View key={photoCriteria[i]} style={styles.card}><TrackTitle>{photoCriteria[i]}</TrackTitle>{uri && <Image source={{ uri }} style={styles.preview} resizeMode="contain" accessibilityLabel={t(photoCriteria[i])} />}{exported.includes(i) ? <TrackText>Saved to photo library</TrackText> : <AppButton title="Retake or review" variant="secondary" disabled={saving} onPress={() => { setIndex(i); setStage('guide'); }}/>}</View>)}<AppButton title={saving ? 'Saving photos...' : exported.length ? 'Save remaining photos' : 'Save photos to library'} disabled={saving} onPress={() => { void saveAll(); }}/></> : <>
      <TrackTitle>{`${t('Photo')} ${index+1} ${t('of')} ${photoCriteria.length}`}</TrackTitle><TrackTitle>{photoCriteria[index]}</TrackTitle>
      {photos[index] ? <Image source={{ uri: photos[index]! }} style={styles.preview} resizeMode="contain" accessibilityLabel={t(photoCriteria[index])} /> : <Image source={photoGuides[index]} style={styles.preview} resizeMode="contain" accessibilityLabel={`${t(photoCriteria[index])} ${t('photography guide')}`} />}
      {!cameraPermission ? <ActivityIndicator accessibilityLabel="Checking camera permission" /> : !cameraPermission.granted ? <><TrackText>We need your permission to use the camera.</TrackText><AppButton title={cameraPermission.canAskAgain === false ? 'Open Settings' : 'Grant camera permission'} onPress={() => { void (cameraPermission.canAskAgain === false ? Linking.openSettings() : requestCameraPermission()).catch(() => Alert.alert(t('Unable to access camera permission'))); }}/></> : !exported.includes(index) && <AppButton title={photos[index] ? 'Retake' : 'Open Camera'} onPress={openCamera}/>}
      <AppButton title="Previous" variant="secondary" disabled={index === 0 || saving} onPress={() => setIndex(i => i-1)}/><AppButton title={index === photoCriteria.length-1 ? 'Review photos' : 'Next'} disabled={!photos[index] || saving} onPress={next}/>{photos.every(Boolean) && index < photoCriteria.length - 1 && <AppButton title="Review photos" variant="secondary" onPress={() => setStage('review')}/>}
    </>}
  </TrackPage></>;
}
const styles = StyleSheet.create({ cameraPage: { flex: 1, backgroundColor: theme.colors.background }, camera: { flex: 1 }, controls: { padding: 12, gap: 8, backgroundColor: theme.colors.background }, preview: { width: '100%', height: 230 }, card: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, padding: 12, gap: 8 } });
