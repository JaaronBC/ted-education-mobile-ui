import { useLanguage as useLocale10 } from '@/i18n/LanguageContext';
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import LabHistoryCard from "@/features/health/components/labs/lab-history-card";
import LabMeasurementSelector from "@/features/health/components/labs/lab-measurement-selector";
import LabPdfUpload from "@/features/health/components/labs/lab-pdf-upload";
import LabResultRow from "@/features/health/components/labs/lab-result-row";
import LabReviewModal from "@/features/health/components/labs/lab-review-modal";
import LabTrendCard from "@/features/health/components/labs/lab-trend-card";
import AppCard from "@/components/ui/app-card";
import ScreenContainer from "@/components/ui/screen-container";
import {
  formatCollectionDate,
  getMeasurementDefinition,
  labMeasurementIds,
  labMeasurementDefinitions,
  sortReportsByCollectionDate,
  type LabMeasurementId,
  type LabReport,
} from "@/features/health/constants/lab-measurements";
import {
  type LabUploadMeasurement,
  type LabUploadResponse,
} from "@/features/health/api/apiLabs";
import type { LabReviewDraftInput } from "@/features/health/components/labs/lab-review-form";
import { theme } from "@/constants/theme";
import {
  addLabReport,
  getLabReports,
} from "@/features/health/mockdata/lab-reports";

type LabsView = "trends" | "history";

export default function LabsScreen() {
  const { tr: tr10 } = useLocale10();

  const [reports, setReports] = useState<LabReport[]>(() => getLabReports());
  const [view, setView] = useState<LabsView>("trends");
  const [selectedMeasurementId, setSelectedMeasurementId] =
    useState<LabMeasurementId>("tsh");
  const [expandedReportIds, setExpandedReportIds] = useState<
    Record<string, boolean>
  >({});
  const [reviewDraft, setReviewDraft] =
    useState<LabReviewDraftInput | null>(null);
  const [reviewVersion, setReviewVersion] = useState(0);
  const [savingReport, setSavingReport] = useState(false);

  const sortedReports = useMemo(
    () => sortReportsByCollectionDate(reports, "desc"),
    [reports],
  );

  const latestReport = sortedReports[0] ?? null;
  const mostRecentDate = latestReport
    ? formatCollectionDate(latestReport.collectedAt)
    : "No reports";

  const selectedMeasurement = getMeasurementDefinition(selectedMeasurementId);

  const latestResults = labMeasurementDefinitions.map((measurement) => ({
    definition: measurement,
    result: latestReport ? latestReport.measurements[measurement.id] : null,
  }));

  function toggleHistoryCard(reportId: string) {
    setExpandedReportIds((current) => ({
      ...current,
      [reportId]: !current[reportId],
    }));
  }

  function toDraftMeasurement(
    measurement: LabUploadMeasurement | null,
  ): {
    value: string;
    unit: string;
    low: string;
    high: string;
  } {
    return {
      value:
        typeof measurement?.value === "number"
          ? String(measurement.value)
          : "",
      unit: typeof measurement?.unit === "string" ? measurement.unit : "",
      low:
        typeof measurement?.referenceRange?.low === "number"
          ? String(measurement.referenceRange.low)
          : "",
      high:
        typeof measurement?.referenceRange?.high === "number"
          ? String(measurement.referenceRange.high)
          : "",
    };
  }

  function mapUploadResponseToReviewDraft(
    response: LabUploadResponse,
  ): LabReviewDraftInput {
    const measurements = labMeasurementIds.reduce(
      (result: LabReviewDraftInput["measurements"], id: LabMeasurementId) => {
        result[id] = toDraftMeasurement(response.measurements[id]);
        return result;
      },
      {} as LabReviewDraftInput["measurements"],
    );

    return {
      pdfFileName: response.filename,
      collectedAt: response.collectedAt ?? "",
      measurements,
    };
  }

  function onUploadSuccess(response: LabUploadResponse) {
    const draft = mapUploadResponseToReviewDraft(response);
    setReviewDraft(draft);
    setReviewVersion((current) => current + 1);
  }

  async function saveReviewedReport(report: LabReport) {
    if (savingReport) {
      return;
    }

    setSavingReport(true);

    try {
      addLabReport(report);
      setReports(getLabReports());
      setReviewDraft(null);
    } finally {
      setSavingReport(false);
    }

    setView("history");
  }

  function cancelReview() {
    setReviewDraft(null);
  }

  return (
    <ScreenContainer>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.headerBlock}>
          <Text style={styles.description}>
            Track and compare thyroid-related laboratory results across your
            reports.
          </Text>
          <LabPdfUpload
            disabled={savingReport}
            onUploadSuccess={onUploadSuccess}
          />
        </View>
        <View style={styles.toggleRow}>
          <Pressable
            style={[
              styles.toggleButton,
              view === "trends" && styles.toggleButtonActive,
            ]}
            onPress={() => setView("trends")}
            accessibilityRole="button"
          >
            <Text
              style={[
                styles.toggleText,
                view === "trends" && styles.toggleTextActive,
              ]}
            >{tr10("Lab Trends")} </Text>
          </Pressable>
          <Pressable
            style={[
              styles.toggleButton,
              view === "history" && styles.toggleButtonActive,
            ]}
            onPress={() => setView("history")}
            accessibilityRole="button"
          >
            <Text
              style={[
                styles.toggleText,
                view === "history" && styles.toggleTextActive,
              ]}
            >{tr10("Lab History")} </Text>
          </Pressable>
        </View>

        {view === "trends" ? (
          <View style={styles.sectionStack}>
            <LabTrendCard
              reports={sortedReports}
              measurementId={selectedMeasurementId}
              selector={
                <LabMeasurementSelector
                  measurements={labMeasurementDefinitions}
                  selectedMeasurementId={selectedMeasurementId}
                  onSelectMeasurement={setSelectedMeasurementId}
                />
              }
            />

            <AppCard style={styles.latestResultsCard}>
              <Text style={styles.sectionTitle}>{tr10("Latest Lab Results")}</Text>
              <Text style={styles.caption}>
                From {mostRecentDate}. Tap a row to update the trend graph.
              </Text>

              {latestResults.map(({ definition, result }) => (
                <LabResultRow
                  key={definition.id}
                  measurementId={definition.id}
                  measurementName={definition.name}
                  result={result}
                  selected={definition.id === selectedMeasurement.id}
                  onPress={setSelectedMeasurementId}
                />
              ))}
            </AppCard>
          </View>
        ) : (
          <View style={styles.sectionStack}>
            {sortedReports.map((report) => (
              <LabHistoryCard
                key={report.id}
                report={report}
                expanded={Boolean(expandedReportIds[report.id])}
                onToggle={() => toggleHistoryCard(report.id)}
              />
            ))}
          </View>
        )}
      </ScrollView>

      {reviewDraft && (
        <LabReviewModal
          key={`lab-review-${reviewVersion}`}
          visible
          initialDraft={reviewDraft}
          onCancel={cancelReview}
          onSave={saveReviewedReport}
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: theme.spacing.sm,
    paddingBottom: theme.spacing.lg,
  },
  headerBlock: {
    gap: theme.spacing.sm,
  },
  description: {
    ...theme.typography.body,
  },
  caption: {
    ...theme.typography.caption,
  },
  sectionTitle: {
    ...theme.typography.heading,
    color: theme.colors.primaryText,
  },
  toggleRow: {
    flexDirection: "row",
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.full,
    padding: theme.spacing.xs,
    gap: theme.spacing.xs,
  },
  toggleButton: {
    flex: 1,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: theme.borderRadius.full,
  },
  toggleButtonActive: {
    backgroundColor: theme.colors.primaryBlue,
  },
  toggleText: {
    ...theme.typography.body,
    color: theme.colors.primaryText,
  },
  toggleTextActive: {
    color: theme.colors.background,
  },
  sectionStack: {
    gap: theme.spacing.sm,
  },
  latestResultsCard: {
    gap: theme.spacing.sm,
  },
});
