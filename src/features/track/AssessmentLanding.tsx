import { useRouter } from 'expo-router';
import AppButton from '@/components/ui/app-button';
import { AccountGate, TrackPage, TrackTitle, TrackText, trackPath } from './TrackUI';
import type { Assessments } from './resultstorage';
export default function AssessmentLanding({ type }: { type: Assessments }) {
  const router = useRouter();
  return <AccountGate>{() => <TrackPage><TrackTitle>{type === 'cas' ? 'TED CAS Assessment' : 'Symptom Assessment'}</TrackTitle><TrackText>{type === 'cas' ? '10 questions for self-monitoring.' : '12 questions about symptoms and changes over time.'}</TrackText><TrackText>This is a self-reported assessment, not a diagnosis. Discuss the result with your clinician.</TrackText><TrackText>Results and saved drafts stay on this device and are separated by account. They do not sync to other devices. Records use the device protected storage on supported phones.</TrackText><TrackText>Progress is saved when you move between questions. You can review your answers before submitting, or save a draft and exit.</TrackText><AppButton title="Begin or resume assessment" onPress={() => router.push(type === 'cas' ? '/track/assessment/castest' : '/track/sassessment/symptomtest')} /><AppButton title="Back to Track" variant="secondary" onPress={() => router.dismissTo(trackPath)} /></TrackPage>}</AccountGate>;
}
