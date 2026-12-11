import { useLanguage as useLocale10 } from '@/i18n/LanguageContext';
import { Pressable, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/ui/AppText";
import AppCard from "@/components/ui/app-card";
import type {
  MedicationLog,
  PatientMedication,
} from "@/features/health/constants/medications";
import { theme } from "@/constants/theme";
import {
  formatDateForDisplay,
  formatTimeForDisplay,
  groupLogsByLocalDate,
} from "@/features/health/utils/medication-schedule";

type MedicationHistoryProps = {
  logs: MedicationLog[];
  medications: PatientMedication[];
  selectedMedicationId: string | "all";
  onChangeSelectedMedicationId: (value: string | "all") => void;
  filterMenuOpen: boolean;
  onToggleFilterMenu: () => void;
  onDeleteLog?: (id: string) => void;
};

export default function MedicationHistory({
  logs,
  medications,
  selectedMedicationId,
  onChangeSelectedMedicationId,
  filterMenuOpen,
  onToggleFilterMenu,
  onDeleteLog,
}: MedicationHistoryProps) {
  const { tr: tr10 } = useLocale10();

  const filteredLogs =
    selectedMedicationId === "all"
      ? logs
      : logs.filter((log) => log.patientMedicationId === selectedMedicationId);

  const groupedLogs = groupLogsByLocalDate(filteredLogs);

  const selectedLabel =
    selectedMedicationId === "all"
      ? "All medications"
      : (medications.find(
          (medication) => medication.id === selectedMedicationId,
        )?.name ?? "Medication");

  return (
    <View style={styles.container}>
      <View style={styles.filterContainer}>
        <Text style={styles.sectionTitle}>{tr10("Medication History")}</Text>
        <View style={styles.filterMenuContainer}>
          <Pressable accessibilityRole="button" style={styles.filterTrigger} onPress={onToggleFilterMenu}>
            <Text
              style={styles.filterTriggerText}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {selectedLabel}
            </Text>
          </Pressable>

          {filterMenuOpen ? (
            <View style={styles.filterMenu}>
              <Pressable accessibilityRole="button"
                style={styles.filterOption}
                onPress={() => onChangeSelectedMedicationId("all")}
              >
                <Text style={styles.filterOptionText}>All medications</Text>
              </Pressable>

              {medications.map((medication) => (
                <Pressable accessibilityRole="button"
                  key={medication.id}
                  style={styles.filterOption}
                  onPress={() => onChangeSelectedMedicationId(medication.id)}
                >
                  <Text style={styles.filterOptionText}>{medication.name}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      </View>

      {groupedLogs.length === 0 ? (
        <AppCard>
          <Text style={styles.emptyText}>No medication logs available.</Text>
        </AppCard>
      ) : (
        groupedLogs.map((group) => (
          <View key={group.dateKey} style={styles.group}>
            <Text style={styles.groupDate}>
              {formatDateForDisplay(group.dateKey)}
            </Text>

            {group.logs.map((log) => {
              const medication = medications.find(
                (item) => item.id === log.patientMedicationId,
              );

              const parsed = new Date(log.takenAt);
              const time = Number.isFinite(parsed.getTime()) ? `${String(parsed.getHours()).padStart(2,"0")}:${String(parsed.getMinutes()).padStart(2,"0")}` : "";

              return (
                <AppCard key={log.id} style={styles.logCard}>
                  <Text style={styles.logName}>
                    {medication?.name ?? "Medication"}
                  </Text>
                  <Text
                    style={styles.logMeta}
                  >{`Taken: ${time ? formatTimeForDisplay(time) : "—"}`}</Text>
                  <Text
                    style={styles.logMeta}
                  >{`Dose: ${log.dose} ${log.unit}`}</Text>
                  {log.notes ? (
                    <Text style={styles.logMeta}>{`Notes: ${log.notes}`}</Text>
                  ) : null}
                  {onDeleteLog && <Pressable accessibilityRole="button" onPress={()=>onDeleteLog(log.id)}><Text>Delete dose log</Text></Pressable>}
                </AppCard>
              );
            })}
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: theme.spacing.sm,
  },
  filterContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: theme.spacing.sm,
  },
  sectionTitle: {
    ...theme.typography.heading,
    color: theme.colors.primaryText,
  },
  filterMenuContainer: {
    width: 170,
    maxWidth: "55%",
    alignItems: "stretch",
    flexShrink: 0,
    position: "relative",
  },
  filterTrigger: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.background,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.sm,
  },
  filterTriggerText: {
    ...theme.typography.caption,
    color: theme.colors.primaryText,
    textAlign: "center",
  },
  filterMenu: {
    position: "absolute",
    top: "100%",
    right: 0,
    marginTop: theme.spacing.xs,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.background,
    width: 170,
    maxWidth: "100%",
    overflow: "hidden",
    zIndex: 20,
  },
  filterOption: {
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.sm,
  },
  filterOptionText: {
    ...theme.typography.caption,
    color: theme.colors.primaryText,
    flexShrink: 1,
  },
  emptyText: {
    ...theme.typography.body,
    color: theme.colors.secondaryText,
  },
  group: {
    gap: theme.spacing.xs,
  },
  groupDate: {
    ...theme.typography.subheading,
    color: theme.colors.primaryText,
  },
  logCard: {
    gap: theme.spacing.xs,
  },
  logName: {
    ...theme.typography.body,
    color: theme.colors.primaryText,
  },
  logMeta: {
    ...theme.typography.caption,
    color: theme.colors.secondaryText,
  },
});
