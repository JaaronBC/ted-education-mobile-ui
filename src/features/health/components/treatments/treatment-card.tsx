import { Pressable, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/ui/AppText";
import AppCard from "@/components/ui/app-card";
import {
  getTreatmentStatusLabel,
  getTreatmentDefinitionById,
  type HistoricalTreatmentRecord,
} from "@/features/health/constants/treatments";
import { theme } from "@/constants/theme";

type TreatmentCardProps = {
  treatment: HistoricalTreatmentRecord;
  noteCount: number;
  onViewDetails: (treatmentRecordId: string) => void;
};

function formatDateForDisplay(value: string): string {
  const parsed = new Date(`${value}T00:00:00`);

  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function safeTreatmentName(treatmentTypeId: string): string {
  return getTreatmentDefinitionById(treatmentTypeId as never).name;
}

export default function TreatmentCard({
  treatment,
  noteCount,
  onViewDetails,
}: TreatmentCardProps) {
  const treatmentName = safeTreatmentName(treatment.treatmentTypeId);
  const definition = getTreatmentDefinitionById(treatment.treatmentTypeId);
  const startedLabel = treatment.startedOn ?? treatment.lastTreatmentOn ?? "—";
  const statusLabel = getTreatmentStatusLabel(treatment.status);

  const summaryLine = (() => {
    if (definition.fieldStructure === "count-last-date-side-effects") {
      return `Treatments: ${
        typeof treatment.treatmentsCompleted === "number"
          ? treatment.treatmentsCompleted
          : "—"
      } · Last treatment: ${
        treatment.lastTreatmentOn
          ? formatDateForDisplay(treatment.lastTreatmentOn)
          : "—"
      }`;
    }

    if (definition.fieldStructure === "steroid-course") {
      const doseUnit = treatment.doseUnit ? ` ${treatment.doseUnit}` : "";
      const startingDose =
        typeof treatment.startingDose === "number"
          ? `${treatment.startingDose}${doseUnit}`
          : "—";
      const currentDose =
        typeof treatment.currentDose === "number"
          ? `${treatment.currentDose}${doseUnit}`
          : "—";

      return `Week: ${
        typeof treatment.treatmentWeek === "number" ? treatment.treatmentWeek : "—"
      } · Start dose: ${startingDose} · Current dose: ${currentDose}`;
    }

    if (definition.fieldStructure === "start-end-side-effects") {
      return `Started: ${
        treatment.startedOn ? formatDateForDisplay(treatment.startedOn) : "—"
      } · Ended: ${
        treatment.endedOn ? formatDateForDisplay(treatment.endedOn) : "—"
      }`;
    }

    if (definition.fieldStructure === "surgery-event") {
      return `Surgery date: ${
        treatment.startedOn ? formatDateForDisplay(treatment.startedOn) : "—"
      } · Surgeon: ${treatment.surgeonName ?? "—"}`;
    }

    return `Procedure date: ${
      startedLabel === "—" ? "—" : formatDateForDisplay(startedLabel)
    }`;
  })();

  return (
    <AppCard style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.name}>{treatmentName}</Text>
        <Text style={styles.status}>{statusLabel}</Text>
      </View>

      <Text style={styles.meta}>{summaryLine}</Text>

      {treatment.status === "ongoing" ? (
        <Text style={styles.meta}>{`Current status: Ongoing`}</Text>
      ) : (
        <Text style={styles.meta}>{`Date ended: ${
          treatment.endedOn ? formatDateForDisplay(treatment.endedOn) : "—"
        }`}</Text>
      )}

      <Text style={styles.meta}>{`Side effect notes: ${noteCount}`}</Text>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`View treatment details for ${treatmentName}`}
        onPress={() => onViewDetails(treatment.id)}
        style={styles.action}
      >
        <Text style={styles.actionText}>View Treatment Details</Text>
      </Pressable>
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: theme.spacing.xs,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: theme.spacing.sm,
  },
  name: {
    ...theme.typography.heading,
    color: theme.colors.primaryText,
    flex: 1,
  },
  status: {
    ...theme.typography.caption,
    color: theme.colors.primaryBlue,
  },
  meta: {
    ...theme.typography.body,
    color: theme.colors.secondaryText,
  },
  action: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.full,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    marginTop: theme.spacing.xs,
  },
  actionText: {
    ...theme.typography.caption,
    color: theme.colors.primaryText,
  },
});
