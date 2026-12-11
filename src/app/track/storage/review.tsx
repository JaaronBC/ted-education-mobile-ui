import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, FlatList, Share, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import AppButton from '@/components/ui/app-button';
import { theme } from '@/constants/theme';
import { sessionGeneration } from '@/services/sessionTokens';
import { useLanguage } from '@/i18n/LanguageContext';
import { AccountGate, TrackTitle, TrackText, trackPath } from '@/features/track/TrackUI';
import { ResultAnswers } from '@/features/track/AssessmentResult';
import { ResultStorage, type Assessments, type Result, type Results } from '@/features/track/resultstorage';
export default function ResultScreen() { return <AccountGate>{(owner, epoch) => <History owner={owner} epoch={epoch} />}</AccountGate>; }
function History({ owner, epoch }: { owner: string; epoch: number }) {
  const router = useRouter();
  const { t } = useLanguage();
  const [type, setType] = useState<Assessments>('cas');
  const [recentCutoff, setRecentCutoff] = useState<number | null>(null);
  const recentOnly = recentCutoff !== null;
  const [results, setResults] = useState<Results | null>(null);
  const [failedAttempt, setFailedAttempt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const error = failedAttempt === retry;
  const [expanded, setExpanded] = useState<string | null>(null);
  const lock = useRef(false);
  const active = useRef(false);
  const current = useCallback(() => active.current && sessionGeneration() === epoch, [epoch]);
  useFocusEffect(useCallback(() => {
    let valid = true; active.current = true;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { router.dismissTo(trackPath); return true; });
    setResults(null); setFailedAttempt(null); setExpanded(null);
    void ResultStorage.getAll(owner).then(r => { if (valid && current()) setResults(r); }).catch(() => { if (valid && current()) setFailedAttempt(retry); });
    return () => { valid = false; active.current = false; sub.remove(); };
  }, [owner, retry, current, router]));
  function confirmRemove(id?: string) {
    const target = type;
    Alert.alert(t(id ? 'Delete this result?' : 'Delete results of this type?'), t('This cannot be undone.'), [{ text: t('Cancel'), style: 'cancel' }, { text: t('Delete'), style: 'destructive', onPress: () => { void remove(target, id); } }]);
  }
  async function remove(target: Assessments, id?: string) {
    if (!current() || lock.current) return;
    lock.current = true; setBusy(true);
    try { await ResultStorage.remove(owner, target, id); const r = await ResultStorage.getAll(owner); if (current()) { setResults(r); setExpanded(null); } }
    catch (error) { if (current()) { Alert.alert(t('Unable to delete results'), error instanceof Error ? t(error.message) : t('Please try again.')); setRetry(n => n + 1); } }
    finally { lock.current = false; if (current()) setBusy(false); }
  }
  function share(result: Result) {
    Alert.alert(t('Share health information?'), t('Only share with someone you trust. Other apps may keep a copy.'), [{ text: t('Cancel'), style: 'cancel' }, { text: t('Share'), onPress: () => {
      if (!current()) return;
      const message = [result.type === 'cas' ? 'TED CAS self-report' : 'TED symptom self-report', new Date(result.date).toLocaleString(), ...(result.score === undefined ? [] : [`Self-reported score: ${result.score}/${result.answers.length}`]), 'Not a diagnosis.', ...result.answers.map(a => `${a.component}: ${a.answer}`)].join('\n');
      void Share.share({ message }).catch(() => { if (current()) Alert.alert(t('Unable to share result')); });
    } }]);
  }
  const records = [...(results?.[type] ?? [])].filter(r => recentCutoff === null || Date.parse(r.date) >= recentCutoff).sort((a,b) => Date.parse(b.date) - Date.parse(a.date));
  const trend = records.slice(0, 5);
  function resetDamaged() {
    Alert.alert(t('Delete all local assessments and drafts?'), t('This cannot be undone.'), [{text:t('Cancel'), style:'cancel'}, {text:t('Delete'), style:'destructive', onPress:()=> {
      if (!current() || lock.current) return;
      lock.current = true; setBusy(true);
      void ResultStorage.clearAll(owner).then(() => { if(current()) setRetry(n=>n+1); }).catch(() => { if(current()) Alert.alert(t('Unable to delete results')); }).finally(() => { lock.current=false; if(current()) setBusy(false); });
    }}]);
  }
  return <SafeAreaView style={styles.page} edges={['top','bottom']}>
    <FlatList data={records} keyExtractor={r => r.id} contentContainerStyle={styles.content}
      ListHeaderComponent={<View style={styles.header}><TrackTitle>Assessment History</TrackTitle><AppButton title="Back to Track" variant="secondary" onPress={() => router.dismissTo(trackPath)} /><TrackText>Only records saved by this account on this device are shown. Older unassigned records are not displayed.</TrackText><View style={styles.header}><AppButton title="CAS Assessment" variant={type === 'cas' ? 'primary' : 'secondary'} onPress={() => { setType('cas'); setExpanded(null); }} disabled={busy}/><AppButton title="Symptom Assessment" variant={type === 'symptom' ? 'primary' : 'secondary'} onPress={() => { setType('symptom'); setExpanded(null); }} disabled={busy}/></View><AppButton title={recentOnly ? 'Show all dates' : 'Show last 30 days'} variant="secondary" disabled={busy} onPress={() => {setRecentCutoff(recentOnly ? null : Date.now() - 30 * 86400000); setExpanded(null);}} />{type === 'cas' && trend.length > 1 && <View style={styles.card}><TrackTitle>Recent self-reported scores</TrackTitle>{trend.map(r=><TrackText key={r.id}>{`${new Date(r.date).toLocaleDateString()}: ${r.score}/${r.answers.length}`}</TrackText>)}</View>}{(results?.[type].length ?? 0) > 0 && <AppButton title="Delete results of this type" variant="secondary" disabled={busy} onPress={() => confirmRemove()} />}</View>}
      ListEmptyComponent={error ? <View style={styles.header}><TrackText>Unable to load saved results.</TrackText><AppButton title="Retry" onPress={() => setRetry(n => n+1)} /><AppButton title="Delete all local assessments and drafts" variant="secondary" disabled={busy} onPress={resetDamaged} /></View> : results === null ? <ActivityIndicator accessibilityLabel="Loading results" /> : <TrackText>No saved results yet.</TrackText>}
      renderItem={({ item }) => <View style={styles.card}><TrackText>{new Date(item.date).toLocaleString()}</TrackText>{item.score !== undefined && <TrackText>{`Self-reported score: ${item.score}/${item.answers.length}`}</TrackText>}<AppButton title={expanded === item.id ? 'Hide answers' : 'View answers'} variant="secondary" onPress={() => setExpanded(expanded === item.id ? null : item.id)} />{expanded === item.id && <><ResultAnswers result={item}/><AppButton title="Share result" onPress={() => share(item)} disabled={busy}/><AppButton title="Delete this result" variant="secondary" onPress={() => confirmRemove(item.id)} disabled={busy}/></>}</View>}/>
  </SafeAreaView>;
}
const styles = StyleSheet.create({ page: { flex: 1, backgroundColor: theme.colors.background }, content: { padding: 20, gap: 14, paddingBottom: 32 }, header: { gap: 12 }, card: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, padding: 12, gap: 12 } });
