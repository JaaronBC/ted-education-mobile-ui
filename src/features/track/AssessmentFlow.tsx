import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { AppText as Text } from '@/components/ui/AppText';
import AppButton from '@/components/ui/app-button';
import { theme } from '@/constants/theme';
import { useLanguage } from '@/i18n/LanguageContext';
import { sessionGeneration } from '@/services/sessionTokens';
import { ResultStorage, type Assessments, type Draft } from './resultstorage';
import { makeResult, validDraft, type Question } from './assessmentModel';
import { AccountGate, TrackPage, TrackTitle, TrackText, trackPath } from './TrackUI';

let sequence = 0;
export default function AssessmentFlow({ type, questions }: { type: Assessments; questions: Question[] }) {
  return <AccountGate>{(owner, epoch) => <Flow owner={owner} epoch={epoch} type={type} questions={questions} />}</AccountGate>;
}
function Flow({ owner, epoch, type, questions }: { owner: string; epoch: number; type: Assessments; questions: Question[] }) {
  const router = useRouter();
  const { t } = useLanguage();
  const initial = (): Draft => ({ version: 1, choices: questions.map(() => null), index: 0, reviewing: false });
  const [draft, setDraft] = useState<Draft>(initial);
  const [retry, setRetry] = useState(0);
  const [loadState, setLoadState] = useState<{ attempt: number; status: "ready" | "failed" } | null>(null);
  const ready = loadState?.attempt === retry && loadState.status === "ready";
  const loadError = loadState?.attempt === retry && loadState.status === "failed";
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const mounted = useRef(true);
  const completed = useRef(false);
  const resultId = useRef<string | null>(null);
  const current = useCallback(() => mounted.current && sessionGeneration() === epoch, [epoch]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    let active = true;
    void ResultStorage.getDraft(owner, type).then(saved => {
      if (!active || !current()) return;
      if (saved !== null && !validDraft(saved, questions)) { setLoadState({ attempt: retry, status: "failed" }); return; }
      if (saved !== null) setDraft(saved as Draft);
      else setDraft({version: 1, choices: questions.map(() => null), index: 0, reviewing: false});
      setLoadState({ attempt: retry, status: "ready" });
    }).catch(() => { if (active && current()) setLoadState({ attempt: retry, status: "failed" }); });
    return () => { active = false; };
  }, [owner, type, questions, current, retry]);
  const exit = useCallback(() => {
    if (lock.current) return;
    if (completed.current) { router.dismissTo(trackPath); return; }
    if (!ready) { router.dismissTo(trackPath); return; }
    Alert.alert(t('Leave assessment?'), t('Save your progress on this device or discard the draft.'), [
      { text: t('Keep answering'), style: 'cancel' },
      { text: t('Discard'), style: 'destructive', onPress: () => { void finishExit(false); } },
      { text: t('Save and exit'), onPress: () => { void finishExit(true); } },
    ]);
    async function finishExit(save: boolean) {
      if (!current() || lock.current) return;
      lock.current = true; setBusy(true);
      try {
        if (save) await ResultStorage.saveDraft(owner, type, draft);
        else await ResultStorage.clearDraft(owner, type);
        if (current()) router.dismissTo(trackPath);
      } catch { if (current()) Alert.alert(t('Unable to update draft'), t('Please try again.')); }
      finally { lock.current = false; if (current()) setBusy(false); }
    }
  }, [current, draft, owner, ready, router, t, type]);
  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { exit(); return true; });
    return () => sub.remove();
  }, [exit]));
  async function submit() {
    if (lock.current || completed.current || !current()) return;
    lock.current = true; setBusy(true);
    try {
      const id = resultId.current ?? (resultId.current = `${Date.now()}-${++sequence}-${Math.random().toString(36).slice(2)}`);
      const result = makeResult(type, questions, draft.choices, id, new Date().toISOString());
      await ResultStorage.save(owner, result);
      if (!current()) return;
      completed.current = true;
      router.replace({ pathname: type === 'cas' ? '/track/assessment/casresult' : '/track/sassessment/symptomresult', params: { id } });
    } catch (error) { if (current()) Alert.alert(t('Unable to save assessment'), error instanceof Error ? t(error.message) : t('Please try again.')); }
    finally { lock.current = false; if (current()) setBusy(false); }
  }
  const q = questions[draft.index];
  const selected = draft.choices[draft.index];
  // Save at navigation checkpoints, not on each tap. If saving fails,
  // keep the current question and let the user retry or exit explicitly.
  async function checkpoint(next: Draft) {
    if (!current() || lock.current) return;
    lock.current = true; setBusy(true);
    try { await ResultStorage.saveDraft(owner, type, next); if (current()) setDraft(next); }
    catch (error) { if (current()) Alert.alert(t('Unable to update draft'), error instanceof Error ? t(error.message) : t('Please try again.')); }
    finally { lock.current = false; if (current()) setBusy(false); }
  }
  const move = (index: number) => { void checkpoint({ ...draft, index, reviewing: false }); };
  const review = () => { if (draft.choices.every(v => v !== null)) void checkpoint({ ...draft, reviewing: true }); };
  return <><Stack.Screen options={{ gestureEnabled: false }} /><TrackPage>
    <AppButton title="Exit assessment" variant="secondary" onPress={exit} disabled={busy} />
    {!ready ? loadError ? <><TrackText>Unable to load the saved draft.</TrackText><AppButton title="Retry" onPress={() => setRetry(n => n + 1)} /><AppButton title="Discard saved draft" variant="secondary" onPress={() => Alert.alert(t('Discard saved draft?'), t('This cannot be undone.'), [{ text: t('Cancel'), style: 'cancel' }, { text: t('Discard'), style: 'destructive', onPress: () => { void ResultStorage.clearDraft(owner, type).then(() => { if (current()) { setDraft({ version: 1, choices: questions.map(() => null), index: 0, reviewing: false }); setRetry(n => n + 1); } }).catch(() => Alert.alert(t('Unable to update draft'))); } }])} /></> : <ActivityIndicator accessibilityLabel="Loading assessment" /> : draft.reviewing ? <>
      <TrackTitle>Review answers</TrackTitle>
      {questions.map((question, i) => <View style={styles.card} key={question.component}><TrackText>{question.question}</TrackText><TrackText>{draft.choices[i]}</TrackText><AppButton title="Edit answer" variant="secondary" disabled={busy} onPress={() => move(i)} /></View>)}
      <TrackText>This is a self-reported assessment, not a diagnosis.</TrackText>
      <AppButton title={busy ? 'Saving...' : 'Submit'} onPress={() => { void submit(); }} disabled={busy} />
      <AppButton title="Previous" variant="secondary" onPress={() => move(questions.length - 1)} disabled={busy} />
    </> : <>
      <TrackTitle>{`${t('Question')} ${draft.index + 1}/${questions.length}`}</TrackTitle>
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: questions.length, now: draft.choices.filter(v => v !== null).length }} style={styles.progress}><View style={[styles.progressFill, { width: `${100 * draft.choices.filter(v => v !== null).length / questions.length}%` }]} /></View>
      <TrackTitle>{q.question}</TrackTitle>
      {q.options.map(option => <Pressable key={option} accessibilityRole="radio" accessibilityState={{ checked: selected === option, disabled: busy }} disabled={busy} style={[styles.option, selected === option && styles.selected]} onPress={() => { if (lock.current) return; setDraft(d => ({ ...d, choices: d.choices.map((v, i) => i === d.index ? option : v) })); }}><Text style={styles.optionText}>{option}</Text></Pressable>)}
      <AppButton title="Previous" variant="secondary" disabled={draft.index === 0 || busy} onPress={() => move(draft.index - 1)} />
      <AppButton title={draft.index === questions.length - 1 ? 'Review answers' : 'Next'} disabled={selected === null || busy} onPress={() => { if (draft.index === questions.length - 1) review(); else move(draft.index + 1); }} />
      {draft.index < questions.length - 1 && draft.choices.every(v => v !== null) && <AppButton title="Review answers" variant="secondary" onPress={review} disabled={busy} />}
    </>}
  </TrackPage></>;
}
const styles = StyleSheet.create({ card: { padding: 12, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, gap: 8 }, progress: { height: 8, backgroundColor: theme.colors.border, borderRadius: 4, overflow: 'hidden' }, progressFill: { height: 8, backgroundColor: theme.colors.darkBlue }, option: { minHeight: 48, padding: 15, borderWidth: 2, borderColor: theme.colors.border, borderRadius: 12 }, selected: { borderColor: theme.colors.darkBlue, backgroundColor: '#d4e6ff' }, optionText: { ...theme.typography.body, color: theme.colors.primaryText } });
