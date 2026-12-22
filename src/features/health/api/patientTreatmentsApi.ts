import { apiRequest } from "@/services/apiClient";
import type {
  HistoricalTreatmentRecord,
  HistoricalTreatmentRecordDraft,
  HistoricalTreatmentNote,
  TreatmentResponseAnswer,
  TreatmentTypeId,
} from "@/features/health/constants/treatments";

export type ApiCalendarDate = string;

export type PatientTreatmentRecordPayload = {
  treatmentTypeId: TreatmentTypeId;
  status: "ongoing" | "completed" | "discontinued";
  startedOn?: ApiCalendarDate;
  endedOn?: ApiCalendarDate;
  lastTreatmentOn?: ApiCalendarDate;
  treatmentsCompleted?: number;
  treatmentWeek?: number;
  startingDose?: number;
  currentDose?: number;
  doseUnit?: string;
  surgeonName?: string;
  otherSurgeryName?: string;
  notes?: string;
  sideEffectNotes?: string;
};

export type PatientTreatmentRecordDto = PatientTreatmentRecordPayload & {
  id: string;
  createdAt: string;
  updatedAt: string;
};

export type PatientTreatmentNoteDto = {
  id: string;
  patientTreatmentRecordId: string;
  notedOn: ApiCalendarDate;
  kind: "general" | "side-effect";
  text: string;
  createdAt: string;
  updatedAt: string;
};

export type TreatmentTypeResponseDto = {
  treatmentTypeId: TreatmentTypeId;
  answer: TreatmentResponseAnswer;
  updatedOn: ApiCalendarDate;
};

export type EffectiveTreatmentResponseDto = {
  treatmentTypeId: TreatmentTypeId;
  explicitAnswer?: TreatmentResponseAnswer;
  historicalRecordCount: number;
  effectiveAnswer: "yes" | "no" | "unanswered";
  source: "explicit" | "historical" | "none";
};

export function mapDraftToPatientTreatmentRecordPayload(
  draft: HistoricalTreatmentRecordDraft,
): PatientTreatmentRecordPayload {
  return {
    treatmentTypeId: draft.treatmentTypeId,
    status: draft.status,
    startedOn: draft.startedOn,
    endedOn: draft.endedOn,
    lastTreatmentOn: draft.lastTreatmentOn,
    treatmentsCompleted: draft.treatmentsCompleted,
    treatmentWeek: draft.treatmentWeek,
    startingDose: draft.startingDose,
    currentDose: draft.currentDose,
    doseUnit: draft.doseUnit,
    surgeonName: draft.surgeonName,
    otherSurgeryName: draft.otherSurgeryName,
    notes: draft.notes,
    sideEffectNotes: draft.sideEffectNotes,
  };
}

export function mapPatientTreatmentRecordDtoToDomain(
  dto: PatientTreatmentRecordDto,
): HistoricalTreatmentRecord {
  return {
    id: dto.id,
    treatmentTypeId: dto.treatmentTypeId,
    status: dto.status,
    startedOn: dto.startedOn,
    endedOn: dto.endedOn,
    lastTreatmentOn: dto.lastTreatmentOn,
    treatmentsCompleted: dto.treatmentsCompleted,
    treatmentWeek: dto.treatmentWeek,
    startingDose: dto.startingDose,
    currentDose: dto.currentDose,
    doseUnit: dto.doseUnit,
    surgeonName: dto.surgeonName,
    otherSurgeryName: dto.otherSurgeryName,
    notes: dto.notes,
    sideEffectNotes: dto.sideEffectNotes,
  };
}

export function mapPatientTreatmentNoteDtoToDomain(
  dto: PatientTreatmentNoteDto,
): HistoricalTreatmentNote {
  return {
    id: dto.id,
    patientTreatmentRecordId: dto.patientTreatmentRecordId,
    notedOn: dto.notedOn,
    kind: dto.kind,
    text: dto.text,
  };
}

export const patientTreatmentsApi = {
  list: (token: string) =>
    apiRequest<PatientTreatmentRecordDto[]>("/health/treatments", { token }),
  create: (token: string, body: PatientTreatmentRecordPayload) =>
    apiRequest<PatientTreatmentRecordDto>("/health/treatments", {
      method: "POST",
      token,
      body,
    }),
  update: (
    token: string,
    id: string,
    body: Partial<PatientTreatmentRecordPayload>,
  ) =>
    apiRequest<PatientTreatmentRecordDto>(`/health/treatments/${id}`, {
      method: "PATCH",
      token,
      body,
    }),
  remove: (token: string, id: string) =>
    apiRequest<{ deleted: true }>(`/health/treatments/${id}`, {
      method: "DELETE",
      token,
    }),
  listNotes: (token: string, treatmentRecordId: string) =>
    apiRequest<PatientTreatmentNoteDto[]>(
      `/health/treatments/${treatmentRecordId}/notes`,
      { token },
    ),
  listResponses: (token: string) =>
    apiRequest<TreatmentTypeResponseDto[]>("/health/treatment-responses", {
      token,
    }),
  putResponse: (
    token: string,
    treatmentTypeId: TreatmentTypeId,
    answer: TreatmentResponseAnswer,
  ) =>
    apiRequest<TreatmentTypeResponseDto>(
      `/health/treatment-responses/${treatmentTypeId}`,
      {
        method: "PATCH",
        token,
        body: { answer },
      },
    ),
};
