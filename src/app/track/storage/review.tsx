import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { AppText as Text } from "@/components/ui/AppText";
import AppButton from "@/components/ui/app-button";
import ScreenContainer from "@/components/ui/screen-container";
import SectionHeader from "@/components/ui/section-header";
import { theme } from "@/constants/theme";
import { type Results, type Result, ResultStorage } from "@/features/track/resultstorage";

function ResultSection({
  title,
  results,
}: {
  title: string;
  results: Result[];
}) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>

      {results.length === 0 ? (
        <Text style={styles.emptyText}>No saved results yet.</Text>
      ) : (
        [...results].reverse().map((result, resultIndex) => (
          <View
            key={`${result.date}-${resultIndex}`}
            style={styles.resultCard}
          >
            <Text style={styles.dateText}>
              Completed {new Date(result.date).toLocaleString()}
            </Text>

            {result.score !== undefined && (
              <Text style={styles.score}>Score: {result.score}</Text>
            )}

            {result.answers.map((answer, answerIndex) => (
              <View
                key={`${answer.component}-${answerIndex}`}
                style={styles.answer}
              >
                <Text style={styles.component}>{answer.component}</Text>
                <Text style={styles.answerText}>
                  Q{answerIndex + 1}: {answer.question}
                  {"\n"}A: {answer.answer}
                </Text>
              </View>
            ))}
          </View>
        ))
      )}
    </View>
  );
}

export default function ResultScreen() {
  const [results, setResults] = useState<Results | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isClearing, setIsClearing] = useState(false);

  const handleClearAll = () => {
    Alert.alert(
      "Clear all results?",
      "This will permanently remove all saved results.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear all",
          style: "destructive",
          onPress: async () => {
            setIsClearing(true);
            try {
              await ResultStorage.clearAll();
              setResults({ cas: [], symptom: [] });
            } catch (clearError: unknown) {
              Alert.alert(
                "Unable to clear results",
                clearError instanceof Error
                  ? clearError.message
                  : "Please try again.",
              );
            } finally {
              setIsClearing(false);
            }
          },
        },
      ],
    );
  };

  useFocusEffect(
    useCallback(() => {
      let isActive = true;
      setResults(null);
      setError(null);

      ResultStorage
        .getAll()
        .then((savedResults) => {
          if (isActive) setResults(savedResults);
        })
        .catch((loadError: unknown) => {
          if (isActive) {
            setError(
              loadError instanceof Error
                ? loadError.message
                : "Unable to load saved results.",
            );
          }
        });

      return () => {
        isActive = false;
      };
    }, []),
  );

  return (
    <View style={styles.screen}>
      <ScreenContainer>
        <ScrollView contentContainerStyle={styles.container}>
          <SectionHeader title="Results" BackButton />
          <View style={styles.content}>
            {error ? (
              <Text style={styles.error}>{error}</Text>
            ) : results === null ? (
              <View style={styles.stateContainer}>
                <ActivityIndicator
                  accessibilityLabel="Loading results"
                  color={theme.colors.primaryBlue}
                />
                <Text style={styles.dateText}>Loading results...</Text>
              </View>
            ) : (
              <>
                {(results.cas.length > 0 || results.symptom.length > 0) && (
                  <AppButton
                    title={isClearing ? "Clearing..." : "Clear All Results"}
                    variant="secondary"
                    disabled={isClearing}
                    onPress={handleClearAll}
                  />
                )}
                <ResultSection title="CAS Assessment" results={results.cas} />
                <ResultSection
                  title="Symptom Assessment"
                  results={results.symptom}
                />
              </>
            )}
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
    flexGrow: 1,
    paddingBottom: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  content: {
    gap: theme.spacing.lg,
  },
  section: {
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    gap: theme.spacing.sm,
  },
  sectionTitle: {
    ...theme.typography.heading,
  },
  resultCard: {
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    paddingTop: theme.spacing.sm,
    gap: theme.spacing.xs,
  },
  dateText: {
    ...theme.typography.caption,
  },
  emptyText: {
    ...theme.typography.body,
    color: theme.colors.secondaryText,
  },
  score: {
    ...theme.typography.subheading,
    fontWeight: "600",
    color: theme.colors.darkBlue,
  },
  answer: {
    paddingVertical: theme.spacing.xs,
  },
  component: {
    ...theme.typography.subheading,
    fontWeight: "600",
    color: theme.colors.darkBlue,
  },
  answerText: {
    ...theme.typography.body,
  },
  error: {
    ...theme.typography.body,
    color: theme.colors.error,
  },
  stateContainer: {
    alignItems: "center",
    paddingVertical: theme.spacing.xl,
    gap: theme.spacing.sm,
  },
});