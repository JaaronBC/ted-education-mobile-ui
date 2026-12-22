/* global test, expect, jest, beforeEach */

jest.mock("@/services/apiClient", () => ({
  apiRequest: jest.fn(() => Promise.resolve({})),
}));

const {
  mapDraftToPatientTreatmentRecordPayload,
  mapPatientTreatmentRecordDtoToDomain,
  mapPatientTreatmentNoteDtoToDomain,
  patientTreatmentsApi,
} = require("../src/features/health/api/patientTreatmentsApi");
const { apiRequest } = require("@/services/apiClient");

beforeEach(() => {
  apiRequest.mockClear();
});

test("maps treatment draft to API payload preserving YYYY-MM-DD fields", () => {
  const payload = mapDraftToPatientTreatmentRecordPayload({
    treatmentTypeId: "orbital-radiation",
    status: "ongoing",
    startedOn: "2026-12-01",
    endedOn: "2026-12-31",
    sideEffectNotes: "Mild dryness",
  });

  expect(payload).toEqual({
    treatmentTypeId: "orbital-radiation",
    status: "ongoing",
    startedOn: "2026-12-01",
    endedOn: "2026-12-31",
    sideEffectNotes: "Mild dryness",
  });
});

test("maps treatment DTO to domain model", () => {
  const result = mapPatientTreatmentRecordDtoToDomain({
    id: "rec-1",
    treatmentTypeId: "teprotumumab",
    status: "completed",
    treatmentsCompleted: 8,
    lastTreatmentOn: "2026-11-15",
    sideEffectNotes: "Hearing changes noted",
    createdAt: "2026-12-21T00:00:00.000Z",
    updatedAt: "2026-12-21T00:00:00.000Z",
  });

  expect(result).toEqual({
    id: "rec-1",
    treatmentTypeId: "teprotumumab",
    status: "completed",
    treatmentsCompleted: 8,
    lastTreatmentOn: "2026-11-15",
    sideEffectNotes: "Hearing changes noted",
  });
});

test("maps note DTO to domain contract", () => {
  const result = mapPatientTreatmentNoteDtoToDomain({
    id: "note-1",
    patientTreatmentRecordId: "rec-1",
    notedOn: "2026-11-10",
    kind: "side-effect",
    text: "Nausea for two days",
    createdAt: "2026-12-21T00:00:00.000Z",
    updatedAt: "2026-12-21T00:00:00.000Z",
  });

  expect(result).toEqual({
    id: "note-1",
    patientTreatmentRecordId: "rec-1",
    notedOn: "2026-11-10",
    kind: "side-effect",
    text: "Nausea for two days",
  });
});

test("calls list/create/update/remove treatment endpoints", async () => {
  const token = "token-1";
  const payload = {
    treatmentTypeId: "orbital-radiation",
    status: "ongoing",
  };

  await patientTreatmentsApi.list(token);
  await patientTreatmentsApi.create(token, payload);
  await patientTreatmentsApi.update(token, "rec-1", { status: "completed" });
  await patientTreatmentsApi.remove(token, "rec-1");

  expect(apiRequest).toHaveBeenNthCalledWith(1, "/health/treatments", {
    token,
  });
  expect(apiRequest).toHaveBeenNthCalledWith(2, "/health/treatments", {
    method: "POST",
    token,
    body: payload,
  });
  expect(apiRequest).toHaveBeenNthCalledWith(3, "/health/treatments/rec-1", {
    method: "PATCH",
    token,
    body: { status: "completed" },
  });
  expect(apiRequest).toHaveBeenNthCalledWith(4, "/health/treatments/rec-1", {
    method: "DELETE",
    token,
  });
});

test("calls notes and response endpoints", async () => {
  const token = "token-2";

  await patientTreatmentsApi.listNotes(token, "rec-22");
  await patientTreatmentsApi.listResponses(token);
  await patientTreatmentsApi.putResponse(token, "teprotumumab", "yes");

  expect(apiRequest).toHaveBeenNthCalledWith(
    1,
    "/health/treatments/rec-22/notes",
    { token },
  );
  expect(apiRequest).toHaveBeenNthCalledWith(2, "/health/treatment-responses", {
    token,
  });
  expect(apiRequest).toHaveBeenNthCalledWith(
    3,
    "/health/treatment-responses/teprotumumab",
    {
      method: "PATCH",
      token,
      body: { answer: "yes" },
    },
  );
});
