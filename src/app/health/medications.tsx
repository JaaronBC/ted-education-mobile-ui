import { useLanguage as useLocale10 } from '@/i18n/LanguageContext';
import { useEffect, useMemo, useState } from "react";
import { Alert, AppState, Pressable, ScrollView, StyleSheet, View } from "react-native";
import MedicationCard from "@/features/health/components/medications/medication-card";
import MedicationDoseCard from "@/features/health/components/medications/medication-dose-card";
import MedicationFormModal from "@/features/health/components/medications/medication-form-modal";
import MedicationHistory from "@/features/health/components/medications/medication-history";
import MedicationLogModal from "@/features/health/components/medications/medication-log-modal";
import AppButton from "@/components/ui/app-button";
import AppCard from "@/components/ui/app-card";
import ScreenContainer from "@/components/ui/screen-container";
import {
  medicationDefinitions,
  type MedicationLog,
  type PatientMedication,
} from "@/features/health/constants/medications";
import { theme } from "@/constants/theme";
import { useHealthCollection, useHealthWorkspace } from "@/features/health/storage/HealthWorkspace";
import { newHealthId } from "@/features/health/storage/healthRepository";
import { AppText as Text } from "@/components/ui/AppText";
import {
  getCandidateOccurrencesForMedicationDate,
  getScheduledOccurrencesForDate,
  getTodayOverview,
  hasLogForOccurrence,
  toLocalDateKey,
} from "@/features/health/utils/medication-schedule";

type MedicationsView = "today" | "my-medications" | "history";

export default function MedicationsScreen() {
  const { t: tr10 } = useLocale10();

  const [medications, setMedications] = useHealthCollection("medications");
  const [logs, setLogs] = useHealthCollection("logs");
  const { update } = useHealthWorkspace();
  const [selectedView, setSelectedView] = useState<MedicationsView>("today");
  const [historyFilterMedicationId, setHistoryFilterMedicationId] = useState<
    string | "all"
  >("all");
  const [historyFilterOpen, setHistoryFilterOpen] = useState(false);

  const [formVisible, setFormVisible] = useState(false);
  const [formMode, setFormMode] = useState<"create" | "edit">("create");
  const [selectedMedicationId, setSelectedMedicationId] = useState<
    string | null
  >(null);

  const [logModalVisible, setLogModalVisible] = useState(false);

  const [today, setToday] = useState(()=>new Date());
  useEffect(()=>{const refresh=()=>setToday(new Date()); const timer=setInterval(refresh,60000); const sub=AppState.addEventListener("change",state=>{if(state==="active")refresh();}); return ()=>{clearInterval(timer);sub.remove();};},[]);
  const todayKey = toLocalDateKey(today);

  const todayOccurrences = useMemo(
    () => getScheduledOccurrencesForDate(medications, todayKey),
    [medications, todayKey],
  );

  const overview = useMemo(
    () => getTodayOverview(medications, logs, today),
    [medications, logs, today],
  );

  const selectedMedication = useMemo(() => {
    if (!selectedMedicationId) {
      return null;
    }

    return medications.find((item) => item.id === selectedMedicationId) ?? null;
  }, [medications, selectedMedicationId]);

  const activeMedications = medications.filter((item) => item.isActive);
  const inactiveMedications = medications.filter((item) => !item.isActive);

  function openCreateMedication() {
    setFormMode("create");
    setSelectedMedicationId(null);
    setFormVisible(true);
  }

  function openEditMedication(medicationId: string) {
    setFormMode("edit");
    setSelectedMedicationId(medicationId);
    setFormVisible(true);
  }

  function openManualLog(medicationId: string) {
    setSelectedMedicationId(medicationId);
    setLogModalVisible(true);
  }

  async function saveMedication(nextMedication: PatientMedication) {
    nextMedication = {...nextMedication, remindersEnabled:false};
    if (formMode === "edit") {
      if (!await setMedications((current) =>
        current.map((item) =>
          item.id === nextMedication.id ? nextMedication : item,
        ),
      )) return;
      setFormVisible(false);
      return;
    }

    if (!await setMedications((current) => [nextMedication, ...current])) return;
    setFormVisible(false);
  }

  async function saveManualLog(nextLog: MedicationLog) {
    if (!await setLogs(current => { if(nextLog.scheduledOccurrenceId && hasLogForOccurrence(current,nextLog.scheduledOccurrenceId)) return current; return [nextLog,...current]; })) return;
    setLogModalVisible(false);
  }

  function markOccurrenceTaken(occurrenceId: string) {
    const occurrence = todayOccurrences.find(
      (item) => item.id === occurrenceId,
    );

    if (!occurrence) {
      return;
    }

    if (hasLogForOccurrence(logs, occurrenceId)) {
      return;
    }

    const nextLog: MedicationLog = {
      id: newHealthId("log"),
      patientMedicationId: occurrence.patientMedicationId,
      scheduledOccurrenceId: occurrence.id,
      scheduledAt: occurrence.scheduledAt,
      takenAt: new Date().toISOString(),
      dose: occurrence.dose,
      unit: occurrence.unit,
    };

    void setLogs(current => hasLogForOccurrence(current, occurrenceId) ? current : [nextLog, ...current]);
  }

  function undoOccurrenceTaken(occurrenceId: string) {
    setLogs((current) =>
      current.filter((log) => log.scheduledOccurrenceId !== occurrenceId),
    );
  }

  function deleteMedication(id: string) {
    Alert.alert("Delete medication record?", "This removes its recorded dose history. It does not change your medical treatment.", [{text:"Cancel",style:"cancel"},{text:"Delete",style:"destructive",onPress:()=>{void update(old=>({...old,medications:old.medications.filter(m=>m.id!==id),logs:old.logs.filter(l=>l.patientMedicationId!==id)}));}}]);
  }

  function deactivateMedication(medicationId: string) {
    setMedications((current) =>
      current.map((item) =>
        item.id === medicationId ? { ...item, isActive: false } : item,
      ),
    );
  }

  function reactivateMedication(medicationId: string) {
    setMedications((current) =>
      current.map((item) =>
        item.id === medicationId ? { ...item, isActive: true } : item,
      ),
    );
  }

  const progressPercent = Math.round(overview.progressRatio * 100);

  return (
    <ScreenContainer>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.headerBlock}>
          <Text style={styles.description}>
            Manage medications and record doses. No automatic medication reminders are sent.
          </Text>
          <AppButton title={tr10("Add Medication")} onPress={openCreateMedication} />
        </View>

        <AppCard style={styles.overviewCard}>
          <Text style={styles.sectionTitle}>{tr10("Medication Overview")}</Text>
          <Text
            style={styles.overviewText}
          >{`Active medications: ${overview.activeMedicationCount}`}</Text>
          <Text
            style={styles.overviewText}
          >{`Taken today: ${overview.takenCount} of ${overview.scheduledCount}`}</Text>

          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${Math.max(0, Math.min(100, progressPercent))}%` },
              ]}
            />
          </View>
          <Text
            style={styles.progressLabel}
          >{`${progressPercent}% of scheduled doses recorded`}</Text>
        </AppCard>

        <View style={styles.segmentRow}>
          {(
            [
              { id: "today", label: "Today" },
              { id: "my-medications", label: "My Medications" },
              { id: "history", label: "History" },
            ] as const
          ).map((segment) => {
            const selected = selectedView === segment.id;

            return (
              <Pressable
                key={segment.id}
                style={[
                  styles.segmentButton,
                  selected && styles.segmentButtonActive,
                ]}
                onPress={() => {
                  setSelectedView(segment.id);
                  setHistoryFilterOpen(false);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                  style={[
                    styles.segmentText,
                    selected && styles.segmentTextActive,
                  ]}
                >
                  {segment.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {selectedView === "today" ? (
          <View style={styles.sectionStack}>
            {todayOccurrences.length === 0 ? (
              <AppCard>
                <Text style={styles.emptyTitle}>No scheduled doses today.</Text>
                <Text style={styles.emptyText}>
                  Add medications or adjust schedules to populate today&apos;s
                  view.
                </Text>
              </AppCard>
            ) : (
              todayOccurrences.map((occurrence) => {
                const medication = medications.find(
                  (item) => item.id === occurrence.patientMedicationId,
                );

                if (!medication) {
                  return null;
                }

                return (
                  <MedicationDoseCard
                    key={occurrence.id}
                    medication={medication}
                    scheduledOccurrenceId={occurrence.id}
                    scheduledAt={occurrence.scheduledAt}
                    isTaken={hasLogForOccurrence(logs, occurrence.id)}
                    onMarkTaken={markOccurrenceTaken}
                    onUndoTaken={undoOccurrenceTaken}
                  />
                );
              })
            )}
          </View>
        ) : null}

        {selectedView === "my-medications" ? (
          <View style={styles.sectionStack}>
            {activeMedications.length === 0 ? (
              <AppCard>
                <Text style={styles.emptyTitle}>No active medications.</Text>
                <Text style={styles.emptyText}>
                  Add a medication to start tracking doses.
                </Text>
                <AppButton
                  title={tr10("Add Medication")}
                  onPress={openCreateMedication}
                />
              </AppCard>
            ) : (
              activeMedications.map((medication) => (
                <MedicationCard
                  key={medication.id}
                  medication={medication}
                  onEdit={openEditMedication}
                  onManualLog={openManualLog}
                  onDelete={deleteMedication}
                  onDeactivate={deactivateMedication}
                  onReactivate={reactivateMedication}
                />
              ))
            )}

            {inactiveMedications.length > 0 ? (
              <View style={styles.sectionStack}>
                <Text style={styles.sectionTitle}>Inactive Medications</Text>
                {inactiveMedications.map((medication) => (
                  <MedicationCard
                    key={medication.id}
                    medication={medication}
                    onEdit={openEditMedication}
                    onManualLog={openManualLog}
                    onDelete={deleteMedication}
                    onDeactivate={deactivateMedication}
                    onReactivate={reactivateMedication}
                  />
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {selectedView === "history" ? (
          <MedicationHistory
            logs={logs}
            medications={medications}
            onDeleteLog={id=>Alert.alert("Delete dose log?","This cannot be undone.",[{text:"Cancel",style:"cancel"},{text:"Delete",style:"destructive",onPress:()=>{void setLogs(old=>old.filter(l=>l.id!==id));}}])}
            selectedMedicationId={historyFilterMedicationId}
            onChangeSelectedMedicationId={(value) => {
              setHistoryFilterMedicationId(value);
              setHistoryFilterOpen(false);
            }}
            filterMenuOpen={historyFilterOpen}
            onToggleFilterMenu={() =>
              setHistoryFilterOpen((current) => !current)
            }
          />
        ) : null}
      </ScrollView>

      {formVisible ? (
        <MedicationFormModal
          key={formMode === "edit" ? `edit-${selectedMedicationId}` : "create"}
          visible={formVisible}
          mode={formMode}
          medicationDefinitions={medicationDefinitions}
          initialMedication={
            formMode === "edit" && selectedMedication
              ? selectedMedication
              : undefined
          }
          onCancel={() => setFormVisible(false)}
          onSave={saveMedication}
        />
      ) : null}

      {logModalVisible && selectedMedication ? (
        <MedicationLogModal
          visible={logModalVisible}
          medication={selectedMedication}
          existingLogs={logs}
          scheduledOccurrences={getCandidateOccurrencesForMedicationDate(
            medications,
            selectedMedication.id,
            todayKey,
          )}
          onCancel={() => setLogModalVisible(false)}
          onSave={saveManualLog}
        />
      ) : null}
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
  title: {
    ...theme.typography.title,
    color: theme.colors.primaryText,
  },
  description: {
    ...theme.typography.body,
    color: theme.colors.secondaryText,
  },
  overviewCard: {
    gap: theme.spacing.xs,
  },
  sectionTitle: {
    ...theme.typography.heading,
    color: theme.colors.primaryText,
  },
  overviewText: {
    ...theme.typography.body,
    color: theme.colors.secondaryText,
  },
  progressTrack: {
    height: 10,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.border,
    overflow: "hidden",
    marginTop: theme.spacing.xs,
  },
  progressFill: {
    height: "100%",
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.success,
  },
  progressLabel: {
    ...theme.typography.caption,
    color: theme.colors.secondaryText,
  },
  segmentRow: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.full,
    padding: theme.spacing.xs,
    gap: theme.spacing.xs,
    backgroundColor: theme.colors.surface,
  },
  segmentButton: {
    flex: 1,
    borderRadius: theme.borderRadius.full,
    minHeight: 40,
    paddingHorizontal: theme.spacing.xs,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentButtonActive: {
    backgroundColor: theme.colors.primaryBlue,
  },
  segmentText: {
    ...theme.typography.body,
    color: theme.colors.primaryText,
    textAlign: "center",
  },
  segmentTextActive: {
    color: theme.colors.background,
  },
  sectionStack: {
    gap: theme.spacing.sm,
  },
  emptyTitle: {
    ...theme.typography.heading,
    color: theme.colors.primaryText,
  },
  emptyText: {
    ...theme.typography.body,
    color: theme.colors.secondaryText,
  },
});
