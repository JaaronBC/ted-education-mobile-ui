import type { PropsWithChildren, ReactNode } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useSession } from '@/contexts/SessionContext';
import { sessionGeneration } from '@/services/sessionTokens';
import { AppText as Text } from '@/components/ui/AppText';
import AppButton from '@/components/ui/app-button';
import { theme } from '@/constants/theme';
export const trackPath = '/(tabs)/track' as const;
export const historyPath = '/track/storage/review' as const;
export function TrackPage({ children }: PropsWithChildren) {
  return <SafeAreaView edges={['top', 'bottom']} style={styles.page}><ScrollView contentContainerStyle={styles.content}>{children}</ScrollView></SafeAreaView>;
}
export function TrackTitle({ children }: PropsWithChildren) { return <Text accessibilityRole="header" style={styles.title}>{children}</Text>; }
export function TrackText({ children }: PropsWithChildren) { return <Text style={styles.text}>{children}</Text>; }
export function AccountGate({ children }: { children: (owner: string, epoch: number) => ReactNode }) {
  const { user, loading, isAuthenticated } = useSession();
  const router = useRouter();
  const epoch = sessionGeneration();
  if (loading) return <TrackPage><ActivityIndicator accessibilityLabel="Loading account" /></TrackPage>;
  if (!user || !isAuthenticated) return <TrackPage><TrackTitle>Sign in to track your health</TrackTitle><TrackText>Assessment records are separated by account on this device.</TrackText><AppButton title="Sign in" onPress={() => router.push('/(auth)/login')} /><AppButton title="Back to Track" variant="secondary" onPress={() => router.dismissTo(trackPath)} /></TrackPage>;
  return <View key={user.id + ':' + epoch} style={styles.fill}>{children(user.id, epoch)}</View>;
}
const styles = StyleSheet.create({
  fill: { flex: 1 }, page: { flex: 1, backgroundColor: theme.colors.background },
  content: { padding: 20, gap: 16, paddingBottom: 32 },
  title: { ...theme.typography.heading, fontSize: 26, color: theme.colors.primaryText },
  text: { ...theme.typography.body, color: theme.colors.primaryText },
});
