import { useLanguage as useLocale10 } from "@/i18n/LanguageContext";
import { useMemo } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/ui/AppText";
import AppButton from "@/components/ui/app-button";
import {
  getTreatmentDefinitionById,
  getTreatmentStatusLabel,
  type HistoricalTreatmentNote,
  type HistoricalTreatmentRecord,
} from "@/features/health/constants/treatments";
import { theme } from "@/constants/theme";

type TreatmentDetailsModalProps = {
  visible: boolean;
  treatment: HistoricalTreatmentRecord;
  notes: HistoricalTreatmentNote[];
  onClose: () => void;
  onEditTreatment: (treatmentRecordId: string) => void;
  onEndTreatment: (treatmentRecordId: string) => void;
  onAddNote: (treatmentRecordId: string) => void;
  onEditNote: (noteId: string) => void;
  onDeleteNote?: (noteId: string) => void;
  onDeleteTreatment?: (id: string) => void;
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

export default function TreatmentDetailsModal({
  visible,
  treatment,
  notes,
  onClose,
  onEditTreatment,
  onEndTreatment,
  onAddNote,
  onEditNote,
  onDeleteNote,
  onDeleteTreatment,
}: TreatmentDetailsModalProps) {
  const { tr: tr10 } = useLocale10();
  const treatmentName = safeTreatmentName(treatment.treatmentTypeId);
  const startedOn = treatment.startedOn ?? treatment.lastTreatmentOn;

  const orderedNotes = useMemo(() => {
    return [...notes].sort((left, right) =>
      right.notedOn.localeCompare(left.notedOn),
    );
  }, [notes]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.surface}>
          <Text style={styles.title}>{tr10("Treatment Details")}</Text>

          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.heading}>{treatmentName}</Text>
            <Text
              style={styles.meta}
            >{`Status: ${getTreatmentStatusLabel(treatment.status)}`}</Text>
            {startedOn ? (
              <Text
                style={styles.meta}
              >{`Date started: ${formatDateForDisplay(startedOn)}`}</Text>
            ) : null}
            {treatment.endedOn ? (
              <Text
                style={styles.meta}
              >{`Date ended: ${formatDateForDisplay(treatment.endedOn)}`}</Text>
            ) : null}
            {treatment.lastTreatmentOn ? (
              <Text
                style={styles.meta}
              >{`Last treatment date: ${formatDateForDisplay(treatment.lastTreatmentOn)}`}</Text>
            ) : null}
            {typeof treatment.treatmentsCompleted === "number" ? (
              <Text
                style={styles.meta}
              >{`Treatments completed: ${treatment.treatmentsCompleted}`}</Text>
            ) : null}
            {typeof treatment.treatmentWeek === "number" ? (
              <Text
                style={styles.meta}
              >{`Treatment week: ${treatment.treatmentWeek}`}</Text>
            ) : null}
            {typeof treatment.startingDose === "number" ? (
              <Text
                style={styles.meta}
              >{`Starting dose: ${treatment.startingDose}${treatment.doseUnit ? ` ${treatment.doseUnit}` : ""}`}</Text>
            ) : null}
            {typeof treatment.currentDose === "number" ? (
              <Text
                style={styles.meta}
              >{`Current dose: ${treatment.currentDose}${treatment.doseUnit ? ` ${treatment.doseUnit}` : ""}`}</Text>
            ) : null}
            {treatment.surgeonName ? (
              <Text
                style={styles.meta}
              >{`Surgeon: ${treatment.surgeonName}`}</Text>
            ) : null}
            {treatment.otherSurgeryName ? (
              <Text
                style={styles.meta}
              >{`Other surgery: ${treatment.otherSurgeryName}`}</Text>
            ) : null}
            {treatment.notes ? (
              <Text
                style={styles.meta}
              >{`General notes: ${treatment.notes}`}</Text>
            ) : null}
            {treatment.sideEffectNotes ? (
              <Text
                style={styles.meta}
              >{`Side effect notes: ${treatment.sideEffectNotes}`}</Text>
            ) : null}

            <View style={styles.notesSection}>
              <Text style={styles.notesHeading}>Treatment notes</Text>

              {orderedNotes.length === 0 ? (
                <Text style={styles.meta}>No side effect notes recorded.</Text>
              ) : (
                orderedNotes.map((note) => (
                  <View key={note.id} style={styles.noteRow}>
                    <View style={styles.noteHeader}>
                      <Text style={styles.noteDate}>
                        {formatDateForDisplay(note.notedOn)}
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Edit side effect note"
                        onPress={() => onEditNote(note.id)}
                        style={styles.noteAction}
                      >
                        <Text style={styles.noteActionText}>Edit Note</Text>
                      </Pressable>
                    </View>
                    <Text style={styles.noteText}>
                      {note.kind === "general" ? "General" : "Side effect"}
                    </Text>
                    <Text style={styles.noteText}>{note.text}</Text>
                    {onDeleteNote && (
                      <AppButton
                        title="Delete note"
                        variant="secondary"
                        onPress={() => onDeleteNote(note.id)}
                      />
                    )}
                  </View>
                ))
              )}
            </View>
          </ScrollView>

          <View style={styles.actionsColumn}>
            <AppButton
              title="Edit Treatment"
              onPress={() => onEditTreatment(treatment.id)}
            />
            <AppButton
              title="Add Note"
              onPress={() => onAddNote(treatment.id)}
            />
            {treatment.status === "ongoing" ? (
              <AppButton
                title="End Treatment"
                variant="secondary"
                onPress={() => onEndTreatment(treatment.id)}
              />
            ) : null}
            {onDeleteTreatment && (
              <AppButton
                title="Delete treatment record"
                variant="secondary"
                onPress={() => onDeleteTreatment(treatment.id)}
              />
            )}
            <AppButton
              title={tr10("Close")}
              variant="secondary"
              onPress={onClose}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(31,41,51,0.4)",
    justifyContent: "flex-end",
  },
  surface: {
    maxHeight: "92%",
    backgroundColor: theme.colors.background,
    borderTopLeftRadius: theme.borderRadius.xl,
    borderTopRightRadius: theme.borderRadius.xl,
    paddingHorizontal: theme.layout.screenPadding,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  title: {
    ...theme.typography.heading,
    color: theme.colors.primaryText,
  },
  content: {
    gap: theme.spacing.xs,
    paddingBottom: theme.spacing.md,
  },
  heading: {
    ...theme.typography.subheading,
    color: theme.colors.primaryText,
  },
  meta: {
    ...theme.typography.body,
    color: theme.colors.secondaryText,
  },
  notesSection: {
    gap: theme.spacing.sm,
    marginTop: theme.spacing.sm,
  },
  notesHeading: {
    ...theme.typography.heading,
    color: theme.colors.primaryText,
  },
  noteRow: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.sm,
    gap: theme.spacing.xs,
  },
  noteHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: theme.spacing.sm,
  },
  noteDate: {
    ...theme.typography.caption,
    color: theme.colors.primaryBlue,
  },
  noteText: {
    ...theme.typography.body,
    color: theme.colors.primaryText,
  },
  noteAction: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.full,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
  },
  noteActionText: {
    ...theme.typography.caption,
    color: theme.colors.primaryText,
  },
  actionsColumn: {
    gap: theme.spacing.sm,
  },
});
