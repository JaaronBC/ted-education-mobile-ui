import { useCallback, useState } from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, View } from 'react-native';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import AppButton from '@/components/ui/app-button';
import { theme } from '@/constants/theme';
import { ResultStorage, type Assessments, type Result } from './resultstorage';
import { AccountGate, TrackPage, TrackTitle, TrackText, trackPath, historyPath } from './TrackUI';
export function ResultAnswers({ result }: { result: Result }) {
  return <>{result.answers.map((a, index) => <View key={`${index}-${a.component}`} style={styles.card}><TrackText>{a.component}</TrackText><TrackText>{a.question}</TrackText><TrackText>{a.answer}</TrackText></View>)}</>;
}
export default function AssessmentResult({ type }: { type: Assessments }) {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <AccountGate>{owner => <Content key={typeof id === 'string' ? id : ''} owner={owner} type={type} id={typeof id === 'string' ? id : ''} />}</AccountGate>;
}
function Content({ owner, type, id }: { owner: string; type: Assessments; id: string }) {
  const router = useRouter();
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(true);
  const [failedAttempt, setFailedAttempt] = useState<number | null>(null);
  const [retry, setRetry] = useState(0);
  const failed = failedAttempt === retry;
  const back = useCallback(() => router.dismissTo(trackPath), [router]);
  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    let active = true;
    setLoading(true); setFailedAttempt(null); setResult(null);
    void ResultStorage.get(owner, type, id).then(value => { if (active) { setResult(value); setLoading(false); } }).catch(() => { if (active) { setFailedAttempt(retry); setLoading(false); } });
    return () => { active = false; sub.remove(); };
  }, [owner, type, id, retry, back]));
  return <><Stack.Screen options={{ gestureEnabled: false }} /><TrackPage>
    {loading ? <ActivityIndicator accessibilityLabel="Loading result" /> : failed ? <><TrackTitle>Unable to load result</TrackTitle><AppButton title="Retry" onPress={() => setRetry(n => n + 1)} /></> : result ? <>
      <TrackTitle>Assessment Completed</TrackTitle>
      {type === 'cas' && <TrackTitle>{`Self-reported score: ${result.score}/${result.answers.length}`}</TrackTitle>}
      <TrackText>This is a self-reported assessment, not a diagnosis. Discuss the result with your clinician.</TrackText>
      <TrackTitle>Your Answers</TrackTitle><ResultAnswers result={result} />
    </> : <TrackTitle>Result not available</TrackTitle>}
    <AppButton title="Back to Track" onPress={back} />
    <AppButton title="View history" variant="secondary" onPress={() => { router.replace(historyPath); }} />
  </TrackPage></>;
}
const styles = StyleSheet.create({ card: { padding: 12, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 12, gap: 6 } });
