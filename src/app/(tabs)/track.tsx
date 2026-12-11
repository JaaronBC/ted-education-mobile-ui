import { StyleSheet, View, ScrollView } from 'react-native';
import { AppText as Text } from '../../components/ui/AppText';
import TrackCard from '@/components/track/TrackCard';
import DisclaimerCard from '@/components/track/DisclaimerCard';
import SectionHeader from '@/components/ui/section-header';
import ScreenContainer from '@/components/ui/screen-container';
import { theme } from '@/constants/theme';

export default function TrackScreen() {
  return (
    <View style={styles.screen}>
      <ScreenContainer>
        <ScrollView contentContainerStyle={styles.container}>
          <SectionHeader title="Track" />

          <View style={styles.content}>
            <Text className="text-left text-[18px] leading-[25px] text-[#618FA7]"
              style={{
                fontFamily: 'Georgia',
                fontWeight: '200',
              }}
            >
              Track your symptoms, complete self-assessments and take guided photos.
            </Text>
            <TrackCard
              icon="Test"
              name="CAS Assessment"
              accessibilityLabel="CAS Assessment"
              description="Take CAS assessments on TED-related symptoms."
              link="/track/assessment/casland"
            />
            <TrackCard
              icon="SymptomTest"
              name="Symptom Assessment"
              accessibilityLabel="Symptom Assessment"
              description="Take an assessment to evaluate and track your symptoms."
              link="/track/sassessment/symptomland"
            />
            <TrackCard
              icon="Camera"
              name="Photography"
              accessibilityLabel="Photography"
              description="Take guided photos for documentation."
              link="/track/photography"
            />
            <TrackCard
              icon="Results"
              name="View Results"
              accessibilityLabel="Results"
              description="View your CAS and symptom assessment history."
              link="/track/storage/review"
            />
            <DisclaimerCard
              name="Disclaimer:"
              accessibilityLabel="Disclaimer"
              description="This section is not meant to be a replacement for clinicians. Results and photographs should be used for discussion with clinicians and physicians."
            />
          </View>
        </ScrollView>
      </ScreenContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  container: {
    paddingBottom: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  content: {
    gap: theme.spacing.sm,
  },
});