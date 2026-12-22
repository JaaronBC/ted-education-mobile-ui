import { AccessibleInput } from "@/components/ui/AccessibleInput";
import { useLanguage as useLocale10 } from "@/i18n/LanguageContext";
import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/ui/AppText";
import AppButton from "@/components/ui/app-button";
import TreatmentSelector from "@/features/health/components/treatments/treatment-selector";
import {
  treatmentStatusOptions,
  type TreatmentFieldStructure,
  type HistoricalTreatmentNote,
  type HistoricalTreatmentRecord,
  type HistoricalTreatmentRecordDraft,
  type TreatmentDefinition,
  type TreatmentStatus,
} from "@/features/health/constants/treatments";
import { validateHistoricalTreatmentRecordDraft } from "@/features/health/validation/treatmentFormValidation";
import { theme } from "@/constants/theme";

export type TreatmentFormMode = "create" | "edit" | "end";

export type TreatmentFormSubmission = {
  draft: HistoricalTreatmentRecordDraft;
  initialNote?: {
    notedOn: string;
    text: string;
    kind: "general" | "side-effect";
  };
};

type TreatmentFormModalProps = {
  visible: boolean;
  mode: TreatmentFormMode;
  treatmentDefinitions: TreatmentDefinition[];
  relatedNotes: HistoricalTreatmentNote[];
  initialRecord?: HistoricalTreatmentRecord;
  initialTreatmentTypeId?: string;
  onCancel: () => void;
  onSave: (value: TreatmentFormSubmission) => void;
};

type FormState = {
  selectedTreatmentTypeId: string | null;
  status: TreatmentStatus | "";
  startedOn: string;
  endedOn: string;
  lastTreatmentOn: string;
  treatmentsCompleted: string;
  treatmentWeek: string;
  startingDose: string;
  currentDose: string;
  doseUnit: string;
  surgeonName: string;
  otherSurgeryName: string;
  notes: string;
  sideEffectNotes: string;
  initialNoteDate: string;
  initialNoteText: string;
};

type FormErrors = {
  treatmentTypeId?: string;
  status?: string;
  startedOn?: string;
  endedOn?: string;
  initialNote?: string;
  draft?: string;
};

function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isValidDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00`);

  if (Number.isNaN(parsed.getTime())) {
    return false;
  }

  return toLocalDateKey(parsed) === value;
}

function parseOptionalInteger(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const number = Number(trimmed);
  return Number.isInteger(number) ? number : Number.NaN;
}

function parseOptionalNumber(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const number = Number(trimmed);
  return Number.isFinite(number) ? number : Number.NaN;
}

function createInitialState(
  mode: TreatmentFormMode,
  initialTreatmentTypeId?: string,
  initialRecord?: HistoricalTreatmentRecord,
): FormState {
  const today = toLocalDateKey(new Date());

  if (!initialRecord) {
    return {
      selectedTreatmentTypeId: initialTreatmentTypeId ?? null,
      status: "ongoing",
      startedOn: "",
      endedOn: "",
      lastTreatmentOn: "",
      treatmentsCompleted: "",
      treatmentWeek: "",
      startingDose: "",
      currentDose: "",
      doseUnit: "",
      surgeonName: "",
      otherSurgeryName: "",
      notes: "",
      sideEffectNotes: "",
      initialNoteDate: today,
      initialNoteText: "",
    };
  }

  return {
    selectedTreatmentTypeId: initialRecord.treatmentTypeId,
    status: mode === "end" ? "completed" : initialRecord.status,
    startedOn: initialRecord.startedOn ?? "",
    endedOn: initialRecord.endedOn ?? "",
    lastTreatmentOn: initialRecord.lastTreatmentOn ?? "",
    treatmentsCompleted:
      typeof initialRecord.treatmentsCompleted === "number"
        ? String(initialRecord.treatmentsCompleted)
        : "",
    treatmentWeek:
      typeof initialRecord.treatmentWeek === "number"
        ? String(initialRecord.treatmentWeek)
        : "",
    startingDose:
      typeof initialRecord.startingDose === "number"
        ? String(initialRecord.startingDose)
        : "",
    currentDose:
      typeof initialRecord.currentDose === "number"
        ? String(initialRecord.currentDose)
        : "",
    doseUnit: initialRecord.doseUnit ?? "",
    surgeonName: initialRecord.surgeonName ?? "",
    otherSurgeryName: initialRecord.otherSurgeryName ?? "",
    notes: initialRecord.notes ?? "",
    sideEffectNotes: initialRecord.sideEffectNotes ?? "",
    initialNoteDate: today,
    initialNoteText: "",
  };
}

export default function TreatmentFormModal({
  visible,
  mode,
  treatmentDefinitions,
  relatedNotes,
  initialRecord,
  initialTreatmentTypeId,
  onCancel,
  onSave,
}: TreatmentFormModalProps) {
  const { tr: tr10 } = useLocale10();

  const [values, setValues] = useState<FormState>(() =>
    createInitialState(mode, initialTreatmentTypeId, initialRecord),
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);

  const selectedTreatmentTypeId = values.selectedTreatmentTypeId;

  const selectedDefinition = useMemo(() => {
    if (!selectedTreatmentTypeId) {
      return null;
    }

    return (
      treatmentDefinitions.find(
        (definition) => definition.id === selectedTreatmentTypeId,
      ) ?? null
    );
  }, [selectedTreatmentTypeId, treatmentDefinitions]);

  const fieldStructure: TreatmentFieldStructure | null =
    selectedDefinition?.fieldStructure ?? null;
  const legacyUnstructured = Boolean(selectedDefinition && !fieldStructure);

  const showStartedOn =
    legacyUnstructured ||
    fieldStructure === "event-date-notes" ||
    fieldStructure === "start-end-side-effects" ||
    fieldStructure === "surgery-event";
  const showEndedOn =
    legacyUnstructured || fieldStructure === "start-end-side-effects";
  const showLastTreatmentOn =
    legacyUnstructured || fieldStructure === "count-last-date-side-effects";
  const showTreatmentsCompleted =
    legacyUnstructured || fieldStructure === "count-last-date-side-effects";
  const showTreatmentWeek = legacyUnstructured || fieldStructure === "steroid-course";
  const showStartingDose = legacyUnstructured || fieldStructure === "steroid-course";
  const showCurrentDose = legacyUnstructured || fieldStructure === "steroid-course";
  const showDoseUnit = legacyUnstructured || fieldStructure === "steroid-course";
  const showSurgeonName = legacyUnstructured || fieldStructure === "surgery-event";
  const showOtherSurgeryName =
    legacyUnstructured ||
    (fieldStructure === "surgery-event" &&
      selectedTreatmentTypeId === "other-eyelid-surgeries");
  const showNotes =
    legacyUnstructured ||
    fieldStructure === "event-date-notes" || fieldStructure === "surgery-event";
  const showSideEffectNotes =
    legacyUnstructured ||
    fieldStructure === "count-last-date-side-effects" ||
    fieldStructure === "steroid-course" ||
    fieldStructure === "start-end-side-effects";

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setValues((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function buildDraft(): HistoricalTreatmentRecordDraft {
    const draft: HistoricalTreatmentRecordDraft = {
      treatmentTypeId:
        selectedTreatmentTypeId as HistoricalTreatmentRecordDraft["treatmentTypeId"],
      status: values.status as HistoricalTreatmentRecordDraft["status"],
    };

    const startedOn = values.startedOn.trim();
    const endedOn = values.endedOn.trim();
    const lastTreatmentOn = values.lastTreatmentOn.trim();
    const doseUnit = values.doseUnit.trim();
    const surgeonName = values.surgeonName.trim();
    const otherSurgeryName = values.otherSurgeryName.trim();
    const notes = values.notes.trim();
    const sideEffectNotes = values.sideEffectNotes.trim();

    if (showStartedOn && startedOn) draft.startedOn = startedOn;
    if (showEndedOn && endedOn) draft.endedOn = endedOn;
    if (showLastTreatmentOn && lastTreatmentOn) draft.lastTreatmentOn = lastTreatmentOn;

    const treatmentsCompleted = parseOptionalInteger(
      values.treatmentsCompleted,
    );
    if (showTreatmentsCompleted && treatmentsCompleted !== undefined)
      draft.treatmentsCompleted = treatmentsCompleted;

    const treatmentWeek = parseOptionalInteger(values.treatmentWeek);
    if (showTreatmentWeek && treatmentWeek !== undefined) draft.treatmentWeek = treatmentWeek;

    const startingDose = parseOptionalNumber(values.startingDose);
    if (showStartingDose && startingDose !== undefined) draft.startingDose = startingDose;

    const currentDose = parseOptionalNumber(values.currentDose);
    if (showCurrentDose && currentDose !== undefined) draft.currentDose = currentDose;

    if (showDoseUnit && doseUnit) draft.doseUnit = doseUnit;
    if (showSurgeonName && surgeonName) draft.surgeonName = surgeonName;
    if (showOtherSurgeryName && otherSurgeryName) draft.otherSurgeryName = otherSurgeryName;
    if (showNotes && notes) draft.notes = notes;
    if (showSideEffectNotes && sideEffectNotes) draft.sideEffectNotes = sideEffectNotes;

    return draft;
  }

  function validate(): FormErrors {
    const nextErrors: FormErrors = {};
    const today = toLocalDateKey(new Date());

    if (!selectedTreatmentTypeId) {
      nextErrors.treatmentTypeId = "Select a treatment type.";
      return nextErrors;
    }

    if (!selectedDefinition) {
      nextErrors.treatmentTypeId = "Select a treatment type.";
      return nextErrors;
    }

    if (!values.status) {
      nextErrors.status = "Select a treatment status.";
      return nextErrors;
    }

    if (
      selectedDefinition &&
      (legacyUnstructured ||
        ["event-date-notes", "start-end-side-effects", "surgery-event"].includes(
        selectedDefinition.fieldStructure,
      )) &&
      !values.startedOn.trim()
    ) {
      nextErrors.startedOn = "startedOn is required for this treatment type.";
      return nextErrors;
    }

    if (
      values.startedOn.trim() &&
      (!isValidDateKey(values.startedOn.trim()) ||
        values.startedOn.trim() > today)
    ) {
      nextErrors.startedOn =
        "Enter a valid start date (YYYY-MM-DD) that is not in the future.";
      return nextErrors;
    }

    if (
      showEndedOn &&
      values.endedOn.trim() &&
      (!isValidDateKey(values.endedOn.trim()) || values.endedOn.trim() > today)
    ) {
      nextErrors.endedOn =
        "Enter a valid end date (YYYY-MM-DD) that is not in the future.";
      return nextErrors;
    }

    if (mode !== "create" && values.startedOn.trim()) {
      const hasEarlierNote = relatedNotes.some(
        (note) => note.notedOn < values.startedOn.trim(),
      );
      if (hasEarlierNote) {
        nextErrors.startedOn =
          "Start date cannot be after existing note dates. Update notes first.";
        return nextErrors;
      }
    }

    const draft = buildDraft();

    const issues = validateHistoricalTreatmentRecordDraft(draft);
    if (issues.length > 0) {
      nextErrors.draft = issues[0].message;
      return nextErrors;
    }

    if (mode === "create" && values.initialNoteText.trim()) {
      const noteDate = values.initialNoteDate.trim();
      if (!isValidDateKey(noteDate)) {
        nextErrors.initialNote =
          "Initial note date must be valid (YYYY-MM-DD).";
      } else if (noteDate > today) {
        nextErrors.initialNote = "Initial note date cannot be in the future.";
      } else if (draft.startedOn && noteDate < draft.startedOn) {
        nextErrors.initialNote =
          "Initial note date cannot be earlier than treatment start date.";
      }
    }

    return nextErrors;
  }

  function handleSave() {
    const nextErrors = validate();
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    const draft = buildDraft();

    const submission: TreatmentFormSubmission = {
      draft,
    };

    if (mode === "create" && values.initialNoteText.trim()) {
      submission.initialNote = {
        notedOn: values.initialNoteDate.trim(),
        text: values.initialNoteText.trim(),
        kind: "side-effect",
      };
    }

    onSave(submission);
  }

  const title =
    mode === "create"
      ? "Add Treatment"
      : mode === "edit"
        ? "Edit Treatment"
        : "End Treatment";

  const selectedStatusLabel = values.status
    ? treatmentStatusOptions.find((option) => option.id === values.status)
        ?.label || "Select status"
    : "Select status";

  const disableSelector = mode !== "create" || Boolean(initialTreatmentTypeId);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onCancel}
    >
      <View style={styles.backdrop}>
        <View style={styles.surface}>
          <Text style={styles.title}>{title}</Text>

          <ScrollView contentContainerStyle={styles.content}>
            <TreatmentSelector
              treatments={treatmentDefinitions}
              selectedTreatmentId={values.selectedTreatmentTypeId}
              onSelectTreatmentId={(id) => {
                if (disableSelector) return;
                update("selectedTreatmentTypeId", id);
              }}
            />

            {errors.treatmentTypeId ? (
              <Text style={styles.error}>{errors.treatmentTypeId}</Text>
            ) : null}

            <View style={styles.fieldBlock}>
              <Text style={styles.label}>Treatment status</Text>
              <Pressable
                accessibilityRole="button"
                style={styles.dropdown}
                onPress={() => setStatusMenuOpen((current) => !current)}
              >
                <Text style={styles.dropdownText}>{selectedStatusLabel}</Text>
              </Pressable>
              {statusMenuOpen ? (
                <View style={styles.dropdownMenu}>
                  {(mode === "end"
                    ? treatmentStatusOptions.filter(
                        (option) => option.id !== "ongoing",
                      )
                    : treatmentStatusOptions
                  ).map((option) => (
                    <Pressable
                      accessibilityRole="button"
                      key={option.id}
                      style={styles.dropdownItem}
                      onPress={() => {
                        update("status", option.id);
                        setStatusMenuOpen(false);
                      }}
                    >
                      <Text style={styles.dropdownText}>{option.label}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
              {errors.status ? (
                <Text style={styles.error}>{errors.status}</Text>
              ) : null}
            </View>

            {showStartedOn ? (
              <View style={styles.fieldBlock}>
                <Text style={styles.label}>
                  {fieldStructure === "surgery-event"
                    ? "Date of surgery (YYYY-MM-DD)"
                    : "Date started (YYYY-MM-DD)"}
                </Text>
                <AccessibleInput
                  labelKey="Date started (YYYY-MM-DD)"
                  value={values.startedOn}
                  onChangeText={(text) => update("startedOn", text)}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={theme.colors.secondaryText}
                  style={styles.input}
                />
                {errors.startedOn ? (
                  <Text style={styles.error}>{errors.startedOn}</Text>
                ) : null}
              </View>
            ) : null}

            {showEndedOn ? (
              <View style={styles.fieldBlock}>
                <Text style={styles.label}>Date ended (YYYY-MM-DD)</Text>
                <AccessibleInput
                  labelKey="Actual end date (YYYY-MM-DD)"
                  value={values.endedOn}
                  onChangeText={(text) => update("endedOn", text)}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={theme.colors.secondaryText}
                  style={styles.input}
                />
                {errors.endedOn ? (
                  <Text style={styles.error}>{errors.endedOn}</Text>
                ) : null}
              </View>
            ) : null}

            {showLastTreatmentOn ? (
              <View style={styles.fieldBlock}>
                <Text style={styles.label}>Last treatment date (YYYY-MM-DD)</Text>
                <AccessibleInput
                  labelKey="Last treatment date (YYYY-MM-DD)"
                  value={values.lastTreatmentOn}
                  onChangeText={(text) => update("lastTreatmentOn", text)}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={theme.colors.secondaryText}
                  style={styles.input}
                />
              </View>
            ) : null}

            {showTreatmentsCompleted ? (
              <View style={styles.fieldBlock}>
                <Text style={styles.label}>Treatments completed</Text>
                <AccessibleInput
                  labelKey="Treatments completed"
                  value={values.treatmentsCompleted}
                  onChangeText={(text) => update("treatmentsCompleted", text)}
                  placeholder="0"
                  placeholderTextColor={theme.colors.secondaryText}
                  style={styles.input}
                />
              </View>
            ) : null}

            {showTreatmentWeek ? (
              <View style={styles.fieldBlock}>
                <Text style={styles.label}>Treatment week</Text>
                <AccessibleInput
                  labelKey="Treatment week"
                  value={values.treatmentWeek}
                  onChangeText={(text) => update("treatmentWeek", text)}
                  placeholder="0"
                  placeholderTextColor={theme.colors.secondaryText}
                  style={styles.input}
                />
              </View>
            ) : null}

            {showStartingDose ? (
              <View style={styles.fieldBlock}>
                <Text style={styles.label}>Starting dose</Text>
                <AccessibleInput
                  labelKey="Starting dose"
                  value={values.startingDose}
                  onChangeText={(text) => update("startingDose", text)}
                  placeholder="0"
                  placeholderTextColor={theme.colors.secondaryText}
                  style={styles.input}
                />
              </View>
            ) : null}

            {showCurrentDose ? (
              <View style={styles.fieldBlock}>
                <Text style={styles.label}>Current dose</Text>
                <AccessibleInput
                  labelKey="Current dose"
                  value={values.currentDose}
                  onChangeText={(text) => update("currentDose", text)}
                  placeholder="0"
                  placeholderTextColor={theme.colors.secondaryText}
                  style={styles.input}
                />
              </View>
            ) : null}

            {showDoseUnit ? (
              <View style={styles.fieldBlock}>
                <Text style={styles.label}>Dose unit</Text>
                <AccessibleInput
                  labelKey="Dose unit"
                  value={values.doseUnit}
                  onChangeText={(text) => update("doseUnit", text)}
                  placeholder="mg"
                  placeholderTextColor={theme.colors.secondaryText}
                  style={styles.input}
                />
              </View>
            ) : null}

            {showSurgeonName ? (
              <View style={styles.fieldBlock}>
                <Text style={styles.label}>Surgeon name</Text>
                <AccessibleInput
                  labelKey="Surgeon name"
                  value={values.surgeonName}
                  onChangeText={(text) => update("surgeonName", text)}
                  placeholder="Optional"
                  placeholderTextColor={theme.colors.secondaryText}
                  style={styles.input}
                />
              </View>
            ) : null}

            {showOtherSurgeryName ? (
              <View style={styles.fieldBlock}>
                <Text style={styles.label}>Other surgery name</Text>
                <AccessibleInput
                  labelKey="Other surgery name"
                  value={values.otherSurgeryName}
                  onChangeText={(text) => update("otherSurgeryName", text)}
                  placeholder="Optional"
                  placeholderTextColor={theme.colors.secondaryText}
                  style={styles.input}
                />
              </View>
            ) : null}

            {showNotes ? (
              <View style={styles.fieldBlock}>
                <Text style={styles.label}>General notes</Text>
                <AccessibleInput
                  labelKey="General notes"
                  value={values.notes}
                  onChangeText={(text) => update("notes", text)}
                  placeholder="Optional"
                  placeholderTextColor={theme.colors.secondaryText}
                  style={[styles.input, styles.notesInput]}
                  multiline
                />
              </View>
            ) : null}

            {showSideEffectNotes ? (
              <View style={styles.fieldBlock}>
                <Text style={styles.label}>Side effect notes</Text>
                <AccessibleInput
                  labelKey="Side effect notes"
                  value={values.sideEffectNotes}
                  onChangeText={(text) => update("sideEffectNotes", text)}
                  placeholder="Optional"
                  placeholderTextColor={theme.colors.secondaryText}
                  style={[styles.input, styles.notesInput]}
                  multiline
                />
              </View>
            ) : null}

            {errors.draft ? (
              <Text style={styles.error}>{errors.draft}</Text>
            ) : null}

            {mode === "create" ? (
              <View style={styles.fieldBlock}>
                <Text style={styles.label}>Initial note (optional)</Text>
                <AccessibleInput
                  labelKey="Initial side effect note (optional)"
                  value={values.initialNoteText}
                  onChangeText={(text) => update("initialNoteText", text)}
                  placeholder="Add first treatment note"
                  placeholderTextColor={theme.colors.secondaryText}
                  style={[styles.input, styles.notesInput]}
                  multiline
                />
                <AccessibleInput
                  labelKey="Initial note date (YYYY-MM-DD)"
                  value={values.initialNoteDate}
                  onChangeText={(text) => update("initialNoteDate", text)}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={theme.colors.secondaryText}
                  style={styles.input}
                />
                {errors.initialNote ? (
                  <Text style={styles.error}>{errors.initialNote}</Text>
                ) : null}
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.actionsRow}>
            <AppButton
              title={tr10("Cancel")}
              variant="secondary"
              onPress={onCancel}
            />
            <AppButton
              title={
                mode === "create"
                  ? tr10("Save Treatment")
                  : mode === "edit"
                    ? "Update Treatment"
                    : "Confirm End"
              }
              onPress={handleSave}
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
    gap: theme.spacing.sm,
    paddingBottom: theme.spacing.md,
  },
  fieldBlock: {
    gap: theme.spacing.xs,
  },
  label: {
    ...theme.typography.caption,
    color: theme.colors.secondaryText,
  },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.background,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.sm,
    ...theme.typography.body,
    color: theme.colors.primaryText,
  },
  notesInput: {
    minHeight: 88,
    textAlignVertical: "top",
  },
  dropdown: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.background,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.sm,
  },
  dropdownText: {
    ...theme.typography.body,
    color: theme.colors.primaryText,
  },
  dropdownMenu: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.background,
    overflow: "hidden",
  },
  dropdownItem: {
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.sm,
  },
  error: {
    ...theme.typography.caption,
    color: theme.colors.error,
  },
  actionsRow: {
    flexDirection: "row",
    gap: theme.spacing.sm,
    justifyContent: "space-between",
  },
});
