import { useLanguage as useLocale10 } from "@/i18n/LanguageContext";
import { useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import TreatmentCard from "@/features/health/components/treatments/treatment-card";
import TreatmentDetailsModal from "@/features/health/components/treatments/treatment-details-modal";
import TreatmentFormModal, {
  type TreatmentFormMode,
  type TreatmentFormSubmission,
} from "@/features/health/components/treatments/treatment-form-modal";
import TreatmentNoteModal from "@/features/health/components/treatments/treatment-note-modal";
import AppButton from "@/components/ui/app-button";
import AppCard from "@/components/ui/app-card";
import ScreenContainer from "@/components/ui/screen-container";
import {
  getTreatmentDefinitionById,
  treatmentDefinitions,
  type HistoricalTreatmentRecord,
  type HistoricalTreatmentNote,
} from "@/features/health/constants/treatments";
import { theme } from "@/constants/theme";
import {
  useHealthCollection,
  useHealthWorkspace,
} from "@/features/health/storage/HealthWorkspace";
import { newHealthId } from "@/features/health/storage/healthRepository";
import { AppText as Text } from "@/components/ui/AppText";
import {
  createHistoricalTreatmentRecord,
  createTreatmentNote,
  deleteTreatmentNote,
  deleteTreatmentRecord,
  updateHistoricalTreatmentRecord,
  updateTreatmentNote,
} from "@/features/health/utils/treatmentMutations";

type TreatmentsView = "current" | "history";
type ActiveModal = "none" | "form" | "details" | "note";
type NoteMode = "create" | "edit";

function sortByDateDescending(left: string, right: string): number {
  return right.localeCompare(left);
}

function todayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function safeTreatmentName(treatmentTypeId: string): string {
  return getTreatmentDefinitionById(treatmentTypeId as never).name;
}

export default function TreatmentsScreen() {
  const { t: tr10 } = useLocale10();

  const [treatments] = useHealthCollection("treatments");
  const [treatmentNotes] = useHealthCollection("notes");
  const [treatmentTypeResponses] = useHealthCollection(
    "treatmentTypeResponses",
  );
  const { update } = useHealthWorkspace();
  const [selectedView, setSelectedView] = useState<TreatmentsView>("current");

  const [selectedTreatmentId, setSelectedTreatmentId] = useState<string | null>(
    null,
  );
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);

  const [activeModal, setActiveModal] = useState<ActiveModal>("none");
  const [formMode, setFormMode] = useState<TreatmentFormMode>("create");
  const [noteMode, setNoteMode] = useState<NoteMode>("create");

  const currentTreatments = useMemo(() => {
    return treatments
      .filter((item) => item.status === "ongoing")
      .sort((left, right) =>
        sortByDateDescending(
          left.startedOn ?? left.lastTreatmentOn ?? "",
          right.startedOn ?? right.lastTreatmentOn ?? "",
        ),
      );
  }, [treatments]);

  const historicalTreatments = useMemo(() => {
    return treatments
      .filter((item) => item.status !== "ongoing")
      .sort((left, right) => {
        const leftDate =
          left.endedOn || left.startedOn || left.lastTreatmentOn || "";
        const rightDate =
          right.endedOn || right.startedOn || right.lastTreatmentOn || "";
        return sortByDateDescending(leftDate, rightDate);
      });
  }, [treatments]);

  const selectedTreatment = useMemo<HistoricalTreatmentRecord | null>(() => {
    if (!selectedTreatmentId) {
      return null;
    }

    return treatments.find((item) => item.id === selectedTreatmentId) ?? null;
  }, [selectedTreatmentId, treatments]);

  const selectedTreatmentNotes = useMemo<HistoricalTreatmentNote[]>(() => {
    if (!selectedTreatmentId) {
      return [];
    }

    return treatmentNotes.filter(
      (note) => note.patientTreatmentRecordId === selectedTreatmentId,
    );
  }, [selectedTreatmentId, treatmentNotes]);

  const selectedNote = useMemo(() => {
    if (!selectedNoteId) {
      return null;
    }

    return (
      selectedTreatmentNotes.find((note) => note.id === selectedNoteId) ?? null
    );
  }, [selectedNoteId, selectedTreatmentNotes]);

  function getTreatmentNoteCount(patientTreatmentId: string): number {
    return treatmentNotes.filter(
      (note) => note.patientTreatmentRecordId === patientTreatmentId,
    ).length;
  }

  function closeAllModals() {
    setActiveModal("none");
    setSelectedNoteId(null);
  }

  function openCreateTreatmentModal() {
    setFormMode("create");
    setSelectedTreatmentId(null);
    setActiveModal("form");
  }

  function openDetails(patientTreatmentId: string) {
    setSelectedTreatmentId(patientTreatmentId);
    setSelectedNoteId(null);
    setActiveModal("details");
  }

  function openEditTreatment(patientTreatmentId: string) {
    setFormMode("edit");
    setSelectedTreatmentId(patientTreatmentId);
    setActiveModal("form");
  }

  function openEndTreatment(patientTreatmentId: string) {
    setFormMode("end");
    setSelectedTreatmentId(patientTreatmentId);
    setActiveModal("form");
  }

  function openAddNote(patientTreatmentId: string) {
    setSelectedTreatmentId(patientTreatmentId);
    setSelectedNoteId(null);
    setNoteMode("create");
    setActiveModal("note");
  }

  function openEditNote(noteId: string) {
    setSelectedNoteId(noteId);
    setNoteMode("edit");
    setActiveModal("note");
  }

  async function saveTreatment(submission: TreatmentFormSubmission) {
    if (formMode === "create") {
      const nextTreatmentId = newHealthId("pt");

      const attemptCreate = async (confirmedNoToYesTransition: boolean) => {
        const saved = await update((old) => {
          const record: HistoricalTreatmentRecord = {
            id: nextTreatmentId,
            ...submission.draft,
          };

          let next = createHistoricalTreatmentRecord(old, {
            record,
            confirmedNoToYesTransition,
            responseUpdatedOn: submission.draft.startedOn ?? todayDate(),
          });

          if (submission.initialNote) {
            next = createTreatmentNote(next, {
              id: newHealthId("tn"),
              patientTreatmentRecordId: nextTreatmentId,
              notedOn: submission.initialNote.notedOn,
              kind: submission.initialNote.kind,
              text: submission.initialNote.text,
            });
          }

          return next;
        });

        if (!saved) {
          return;
        }

        closeAllModals();
      };

      {
        const explicitResponse = treatmentTypeResponses.find(
          (response) =>
            response.treatmentTypeId === submission.draft.treatmentTypeId,
        );

        if (explicitResponse?.answer === "no") {
          Alert.alert(
            "Confirm treatment response change",
            "This treatment currently has an explicit No response. Adding a historical record will update that response to Yes.",
            [
              { text: "Cancel", style: "cancel" },
              {
                text: "Confirm",
                onPress: () => {
                  void attemptCreate(true);
                },
              },
            ],
          );
          return;
        }
      }

      await attemptCreate(false);

      return;
    }

    // Edit forms are opened only from a selected treatment's detail view.
    const treatmentId = selectedTreatmentId!;

    if (
      !(await update((old) => {
        const selected = old.treatments.find(
          (record) => record.id === treatmentId,
        );
        if (!selected) {
          throw new Error("Treatment record not found.");
        }

        return updateHistoricalTreatmentRecord(old, {
          recordId: treatmentId,
          patch: {
            status: submission.draft.status,
            startedOn: submission.draft.startedOn ?? null,
            endedOn: submission.draft.endedOn ?? null,
            lastTreatmentOn: submission.draft.lastTreatmentOn ?? null,
            treatmentsCompleted: submission.draft.treatmentsCompleted ?? null,
            treatmentWeek: submission.draft.treatmentWeek ?? null,
            startingDose: submission.draft.startingDose ?? null,
            currentDose: submission.draft.currentDose ?? null,
            doseUnit: submission.draft.doseUnit ?? null,
            surgeonName: submission.draft.surgeonName ?? null,
            otherSurgeryName: submission.draft.otherSurgeryName ?? null,
            notes: submission.draft.notes ?? null,
            sideEffectNotes: submission.draft.sideEffectNotes ?? null,
          },
        });
      }))
    )
      return;

    closeAllModals();
  }

  async function saveNote(value: {
    notedOn: string;
    text: string;
    kind: "general" | "side-effect";
  }) {
    // Note editors are rendered only while their treatment is selected.
    const treatmentId = selectedTreatmentId!;

    if (noteMode === "create") {
      if (
        !(await update((old) =>
          createTreatmentNote(old, {
            id: newHealthId("tn"),
            patientTreatmentRecordId: treatmentId,
            notedOn: value.notedOn,
            kind: value.kind,
            text: value.text,
          }),
        ))
      )
        return;
      closeAllModals();
      return;
    }

    const noteId = selectedNoteId!;

    if (
      !(await update((old) =>
        updateTreatmentNote(old, {
          noteId,
          patch: {
            notedOn: value.notedOn,
            text: value.text,
            kind: value.kind,
          },
        }),
      ))
    )
      return;

    closeAllModals();
  }

  let formInitialRecord: HistoricalTreatmentRecord | undefined;
  if (formMode !== "create" && selectedTreatment) {
    formInitialRecord = selectedTreatment;
  }

  return (
    <ScreenContainer>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.headerBlock}>
          <Text style={styles.description}>
            Track ongoing and previous treatments, plus personal side effect
            experiences.
          </Text>
          <AppButton
            title={tr10("Add Treatment")}
            onPress={openCreateTreatmentModal}
          />
        </View>

        <AppCard style={styles.overviewCard}>
          <Text style={styles.sectionTitle}>{tr10("Treatment Overview")}</Text>
          <Text
            style={styles.overviewText}
          >{`Current records: ${currentTreatments.length}`}</Text>
          <Text
            style={styles.overviewText}
          >{`Previous records: ${historicalTreatments.length}`}</Text>
        </AppCard>

        <View style={styles.segmentRow}>
          {(
            [
              { id: "current", label: "Current Treatments" },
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
                onPress={() => setSelectedView(segment.id)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <Text
                  style={[
                    styles.segmentText,
                    selected && styles.segmentTextActive,
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {segment.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {selectedView === "current" ? (
          <View style={styles.sectionStack}>
            {currentTreatments.length === 0 ? (
              <AppCard>
                <Text style={styles.emptyTitle}>No current treatments.</Text>
                <Text style={styles.emptyText}>
                  Add a treatment record to track ongoing care.
                </Text>
                <AppButton
                  title={tr10("Add Treatment")}
                  onPress={openCreateTreatmentModal}
                />
              </AppCard>
            ) : (
              currentTreatments.map((treatment) => (
                <TreatmentCard
                  key={treatment.id}
                  treatment={treatment}
                  noteCount={getTreatmentNoteCount(treatment.id)}
                  onViewDetails={openDetails}
                />
              ))
            )}
          </View>
        ) : null}

        {selectedView === "history" ? (
          <View style={styles.sectionStack}>
            {historicalTreatments.length === 0 ? (
              <AppCard>
                <Text style={styles.emptyTitle}>No treatment history yet.</Text>
                <Text style={styles.emptyText}>
                  Completed and discontinued treatments will appear here.
                </Text>
              </AppCard>
            ) : (
              historicalTreatments.map((treatment) => (
                <TreatmentCard
                  key={treatment.id}
                  treatment={treatment}
                  noteCount={getTreatmentNoteCount(treatment.id)}
                  onViewDetails={openDetails}
                />
              ))
            )}
          </View>
        ) : null}
      </ScrollView>

      {activeModal === "details" && selectedTreatment ? (
        <TreatmentDetailsModal
          visible
          treatment={selectedTreatment}
          notes={selectedTreatmentNotes}
          onClose={closeAllModals}
          onEditTreatment={openEditTreatment}
          onEndTreatment={openEndTreatment}
          onAddNote={openAddNote}
          onEditNote={openEditNote}
          onDeleteNote={(id) =>
            Alert.alert("Delete note?", "This cannot be undone.", [
              { text: "Cancel", style: "cancel" },
              {
                text: "Delete",
                style: "destructive",
                onPress: () => {
                  void update((old) => deleteTreatmentNote(old, id));
                },
              },
            ])
          }
          onDeleteTreatment={(id) =>
            Alert.alert(
              "Delete treatment record?",
              "Associated notes will also be deleted.",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Delete",
                  style: "destructive",
                  onPress: () => {
                    void update((old) => deleteTreatmentRecord(old, id)).then(
                      (ok) => {
                        if (ok) closeAllModals();
                      },
                    );
                  },
                },
              ],
            )
          }
        />
      ) : null}

      {activeModal === "form" && (formMode === "create" || selectedTreatment) ? (
        <TreatmentFormModal
          visible
          mode={formMode}
          treatmentDefinitions={treatmentDefinitions}
          initialRecord={formInitialRecord}
          relatedNotes={formMode === "create" ? [] : selectedTreatmentNotes}
          onCancel={closeAllModals}
          onSave={saveTreatment}
        />
      ) : null}

      {activeModal === "note" && selectedTreatment ? (
        <TreatmentNoteModal
          visible
          mode={noteMode}
          treatmentName={safeTreatmentName(selectedTreatment.treatmentTypeId)}
          treatmentStartDate={selectedTreatment.startedOn}
          initialNote={
            noteMode === "edit" && selectedNote ? selectedNote : undefined
          }
          onCancel={() => {
            setSelectedNoteId(null);
            setActiveModal("details");
          }}
          onSave={saveNote}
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
    minHeight: 40,
    borderRadius: theme.borderRadius.full,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: theme.spacing.xs,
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
