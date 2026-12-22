/* global test, expect */

const {
  createHistoricalTreatmentRecord,
  updateHistoricalTreatmentRecord,
  deleteTreatmentRecord,
  setExplicitTreatmentResponse,
  clearExplicitTreatmentResponse,
  createTreatmentNote,
  updateTreatmentNote,
  deleteTreatmentNote,
} = require("../src/features/health/utils/treatmentMutations");

function baseState() {
  return {
    version: 2,
    labs: [],
    imaging: [],
    medications: [],
    logs: [],
    treatments: [],
    notes: [],
    treatmentTypeResponses: [],
  };
}

test("creates valid historical record", () => {
  const state = baseState();
  const next = createHistoricalTreatmentRecord(state, {
    record: {
      id: "rec-1",
      treatmentTypeId: "radioactive-iodine",
      status: "completed",
      startedOn: "2026-01-01",
    },
    confirmedNoToYesTransition: false,
    responseUpdatedOn: "2026-01-01",
  });

  expect(next.treatments).toHaveLength(1);
  expect(next.treatments[0]).toMatchObject({ id: "rec-1" });
});

test("rejects invalid historical record creation", () => {
  const state = baseState();
  expect(() =>
    createHistoricalTreatmentRecord(state, {
      record: {
        id: "rec-2",
        treatmentTypeId: "iv-steroids",
        status: "ongoing",
        startedOn: "2026-01-01",
      },
      confirmedNoToYesTransition: false,
      responseUpdatedOn: "2026-01-01",
    }),
  ).toThrow();
});

test("supports multiple records of same treatment type", () => {
  const state = baseState();
  const one = createHistoricalTreatmentRecord(state, {
    record: {
      id: "rec-1",
      treatmentTypeId: "teprotumumab",
      status: "completed",
      treatmentsCompleted: 8,
      lastTreatmentOn: "2026-01-01",
    },
    confirmedNoToYesTransition: false,
    responseUpdatedOn: "2026-01-01",
  });
  const two = createHistoricalTreatmentRecord(one, {
    record: {
      id: "rec-2",
      treatmentTypeId: "teprotumumab",
      status: "completed",
      treatmentsCompleted: 7,
      lastTreatmentOn: "2025-01-01",
    },
    confirmedNoToYesTransition: false,
    responseUpdatedOn: "2025-01-01",
  });

  expect(two.treatments).toHaveLength(2);
});

test("rejects duplicate treatment record IDs", () => {
  const state = baseState();
  const one = createHistoricalTreatmentRecord(state, {
    record: {
      id: "rec-dup",
      treatmentTypeId: "radioactive-iodine",
      status: "completed",
      startedOn: "2026-01-01",
    },
    confirmedNoToYesTransition: false,
    responseUpdatedOn: "2026-01-01",
  });

  expect(() =>
    createHistoricalTreatmentRecord(one, {
      record: {
        id: "rec-dup",
        treatmentTypeId: "radioactive-iodine",
        status: "completed",
        startedOn: "2026-02-01",
      },
      confirmedNoToYesTransition: false,
      responseUpdatedOn: "2026-02-01",
    }),
  ).toThrow("Duplicate treatment record ID.");
});

test("updates one record without affecting another", () => {
  const state = {
    ...baseState(),
    treatments: [
      {
        id: "rec-1",
        treatmentTypeId: "radioactive-iodine",
        status: "ongoing",
        startedOn: "2026-01-01",
      },
      {
        id: "rec-2",
        treatmentTypeId: "radioactive-iodine",
        status: "ongoing",
        startedOn: "2026-02-01",
      },
    ],
  };

  const next = updateHistoricalTreatmentRecord(state, {
    recordId: "rec-1",
    patch: { status: "completed" },
  });

  expect(next.treatments.find((x) => x.id === "rec-1").status).toBe(
    "completed",
  );
  expect(next.treatments.find((x) => x.id === "rec-2").status).toBe("ongoing");
});

test("supports explicit field clearing through null patch values", () => {
  const state = {
    ...baseState(),
    treatments: [
      {
        id: "rec-clear",
        treatmentTypeId: "orbital-radiation",
        status: "completed",
        startedOn: "2026-01-01",
        endedOn: "2026-02-01",
      },
    ],
  };

  const next = updateHistoricalTreatmentRecord(state, {
    recordId: "rec-clear",
    patch: { endedOn: null, status: "ongoing" },
  });

  expect(next.treatments[0].endedOn).toBeUndefined();
  expect(next.treatments[0].status).toBe("ongoing");
});

test("supports clearing startedOn and notes with null patch values", () => {
  const state = {
    ...baseState(),
    treatments: [
      {
        id: "rec-clear-start",
        treatmentTypeId: "teprotumumab",
        status: "ongoing",
        startedOn: "2026-01-01",
        lastTreatmentOn: "2026-01-10",
        treatmentsCompleted: 3,
        notes: "to clear",
      },
    ],
  };

  const next = updateHistoricalTreatmentRecord(state, {
    recordId: "rec-clear-start",
    patch: { startedOn: null, notes: null },
  });

  expect(next.treatments[0].startedOn).toBeUndefined();
  expect(next.treatments[0].notes).toBeUndefined();
  expect(next.treatments[0].lastTreatmentOn).toBe("2026-01-10");
});

test("rejects invalid merged update", () => {
  const state = {
    ...baseState(),
    treatments: [
      {
        id: "rec-invalid",
        treatmentTypeId: "iv-steroids",
        status: "ongoing",
        treatmentWeek: 3,
        startingDose: 10,
        currentDose: 5,
        doseUnit: "mg",
      },
    ],
  };

  expect(() =>
    updateHistoricalTreatmentRecord(state, {
      recordId: "rec-invalid",
      patch: { startedOn: "2026-01-01" },
    }),
  ).toThrow();
});

test("rejects endedOn patch for event-date-notes records", () => {
  const state = {
    ...baseState(),
    treatments: [
      {
        id: "rec-ended-on-disallowed",
        treatmentTypeId: "radioactive-iodine",
        status: "ongoing",
        startedOn: "2026-01-01",
      },
    ],
  };

  expect(() =>
    updateHistoricalTreatmentRecord(state, {
      recordId: "rec-ended-on-disallowed",
      patch: { status: "completed", endedOn: "2026-02-01" },
    }),
  ).toThrow();
});

test("allows ending event-date-notes records without endedOn", () => {
  const state = {
    ...baseState(),
    treatments: [
      {
        id: "rec-ended-on-optional",
        treatmentTypeId: "radioactive-iodine",
        status: "ongoing",
        startedOn: "2026-01-01",
        notes: "Initial note",
      },
    ],
  };

  const next = updateHistoricalTreatmentRecord(state, {
    recordId: "rec-ended-on-optional",
    patch: { status: "completed", endedOn: null },
  });

  expect(next.treatments[0].status).toBe("completed");
  expect(next.treatments[0].endedOn).toBeUndefined();
  expect(next.treatments[0].startedOn).toBe("2026-01-01");
  expect(next.treatments[0].notes).toBe("Initial note");
});

test("deletes record and cascades associated notes", () => {
  const state = {
    ...baseState(),
    treatments: [
      {
        id: "rec-del",
        treatmentTypeId: "radioactive-iodine",
        status: "completed",
        startedOn: "2026-01-01",
      },
    ],
    notes: [
      {
        id: "note-del",
        patientTreatmentRecordId: "rec-del",
        notedOn: "2026-01-02",
        kind: "side-effect",
        text: "test",
      },
    ],
  };

  const next = deleteTreatmentRecord(state, "rec-del");
  expect(next.treatments).toEqual([]);
  expect(next.notes).toEqual([]);
});

test("sets explicit yes and no responses", () => {
  const state = baseState();
  const yes = setExplicitTreatmentResponse(state, {
    treatmentTypeId: "orbital-radiation",
    answer: "yes",
    updatedOn: "2026-01-01",
  });
  const no = setExplicitTreatmentResponse(state, {
    treatmentTypeId: "teprotumumab",
    answer: "no",
    updatedOn: "2026-01-01",
  });

  expect(yes.treatmentTypeResponses[0].answer).toBe("yes");
  expect(no.treatmentTypeResponses[0].answer).toBe("no");
});

test("rejects explicit no when historical records exist", () => {
  const state = {
    ...baseState(),
    treatments: [
      {
        id: "rec-h",
        treatmentTypeId: "teprotumumab",
        status: "completed",
        treatmentsCompleted: 8,
        lastTreatmentOn: "2026-01-01",
      },
    ],
  };

  expect(() =>
    setExplicitTreatmentResponse(state, {
      treatmentTypeId: "teprotumumab",
      answer: "no",
      updatedOn: "2026-01-01",
    }),
  ).toThrow();
});

test("unconfirmed creation after explicit no is rejected", () => {
  const state = {
    ...baseState(),
    treatmentTypeResponses: [
      {
        treatmentTypeId: "teprotumumab",
        answer: "no",
        updatedOn: "2026-01-01",
      },
    ],
  };

  expect(() =>
    createHistoricalTreatmentRecord(state, {
      record: {
        id: "rec-no",
        treatmentTypeId: "teprotumumab",
        status: "completed",
        treatmentsCompleted: 8,
        lastTreatmentOn: "2026-03-01",
      },
      confirmedNoToYesTransition: false,
      responseUpdatedOn: "2026-03-01",
    }),
  ).toThrow();
});

test("confirmed No-to-Yes transition is atomic with record creation", () => {
  const state = {
    ...baseState(),
    treatmentTypeResponses: [
      {
        treatmentTypeId: "teprotumumab",
        answer: "no",
        updatedOn: "2026-01-01",
      },
    ],
  };

  const next = createHistoricalTreatmentRecord(state, {
    record: {
      id: "rec-atomic",
      treatmentTypeId: "teprotumumab",
      status: "completed",
      treatmentsCompleted: 8,
      lastTreatmentOn: "2026-03-01",
    },
    confirmedNoToYesTransition: true,
    responseUpdatedOn: "2026-03-01",
  });

  expect(next.treatments).toHaveLength(1);
  expect(next.treatmentTypeResponses[0]).toEqual({
    treatmentTypeId: "teprotumumab",
    answer: "yes",
    updatedOn: "2026-03-01",
  });
});

test("clearing explicit response preserves historical records", () => {
  const state = {
    ...baseState(),
    treatments: [
      {
        id: "rec-keep",
        treatmentTypeId: "teprotumumab",
        status: "completed",
        treatmentsCompleted: 8,
        lastTreatmentOn: "2026-03-01",
      },
    ],
    treatmentTypeResponses: [
      {
        treatmentTypeId: "teprotumumab",
        answer: "yes",
        updatedOn: "2026-03-01",
      },
    ],
  };

  const next = clearExplicitTreatmentResponse(state, "teprotumumab");
  expect(next.treatmentTypeResponses).toEqual([]);
  expect(next.treatments).toHaveLength(1);
});

test("unresolved legacy records do not block explicit no for specific type", () => {
  const state = {
    ...baseState(),
    treatments: [
      {
        id: "legacy-1",
        unresolved: true,
        legacy: {
          id: "legacy-1",
          name: "Unknown orbital treatment",
          startDate: "2026-01-01",
          status: "completed",
        },
      },
    ],
  };

  const next = setExplicitTreatmentResponse(state, {
    treatmentTypeId: "teprotumumab",
    answer: "no",
    updatedOn: "2026-04-01",
  });

  expect(next.treatmentTypeResponses[0].answer).toBe("no");
});

test("creates and edits treatment notes with parent immutability", () => {
  const state = {
    ...baseState(),
    treatments: [
      {
        id: "rec-note",
        treatmentTypeId: "radioactive-iodine",
        status: "completed",
        startedOn: "2026-01-01",
      },
    ],
  };

  const withGeneral = createTreatmentNote(state, {
    id: "note-general",
    patientTreatmentRecordId: "rec-note",
    notedOn: "2026-01-02",
    kind: "general",
    text: "General note",
  });

  const withSideEffect = createTreatmentNote(withGeneral, {
    id: "note-side",
    patientTreatmentRecordId: "rec-note",
    notedOn: "2026-01-03",
    kind: "side-effect",
    text: "Side effect",
  });

  const edited = updateTreatmentNote(withSideEffect, {
    noteId: "note-side",
    patch: { text: "Updated side effect" },
  });

  expect(edited.notes.find((n) => n.id === "note-side").text).toBe(
    "Updated side effect",
  );
  expect(
    edited.notes.find((n) => n.id === "note-side").patientTreatmentRecordId,
  ).toBe("rec-note");
});

test("rejects note with invalid parent and duplicate note IDs", () => {
  const state = {
    ...baseState(),
    treatments: [
      {
        id: "rec-note-parent",
        treatmentTypeId: "radioactive-iodine",
        status: "completed",
        startedOn: "2026-01-01",
      },
    ],
    notes: [
      {
        id: "note-dup",
        patientTreatmentRecordId: "rec-note-parent",
        notedOn: "2026-01-02",
        kind: "general",
        text: "one",
      },
    ],
  };

  expect(() =>
    createTreatmentNote(state, {
      id: "note-dup",
      patientTreatmentRecordId: "rec-note-parent",
      notedOn: "2026-01-03",
      kind: "general",
      text: "duplicate",
    }),
  ).toThrow("Duplicate treatment note ID.");

  expect(() =>
    createTreatmentNote(state, {
      id: "note-new",
      patientTreatmentRecordId: "missing",
      notedOn: "2026-01-03",
      kind: "general",
      text: "invalid parent",
    }),
  ).toThrow();
});

test("deletes notes and supports unresolved parent association", () => {
  const state = {
    ...baseState(),
    treatments: [
      {
        id: "legacy-unresolved",
        unresolved: true,
        legacy: {
          id: "legacy-unresolved",
          name: "Legacy treatment",
          startDate: "2026-01-01",
          status: "ongoing",
        },
      },
    ],
  };

  const withNote = createTreatmentNote(state, {
    id: "note-unresolved",
    patientTreatmentRecordId: "legacy-unresolved",
    notedOn: "2026-01-05",
    kind: "general",
    text: "Preserved unresolved note",
  });

  const afterDelete = deleteTreatmentNote(withNote, "note-unresolved");
  expect(afterDelete.notes).toEqual([]);
});

test("replaces existing explicit response for the same treatment type", () => {
  const state = {
    ...baseState(),
    treatmentTypeResponses: [
      {
        treatmentTypeId: "orbital-radiation",
        answer: "yes",
        updatedOn: "2026-01-01",
      },
    ],
  };

  const next = setExplicitTreatmentResponse(state, {
    treatmentTypeId: "orbital-radiation",
    answer: "no",
    updatedOn: "2026-02-01",
  });

  expect(next.treatmentTypeResponses).toEqual([
    {
      treatmentTypeId: "orbital-radiation",
      answer: "no",
      updatedOn: "2026-02-01",
    },
  ]);
});

test("validates calendar dates in response and note mutations", () => {
  const state = {
    ...baseState(),
    treatments: [
      {
        id: "rec-date",
        treatmentTypeId: "radioactive-iodine",
        status: "completed",
        startedOn: "2026-01-01",
      },
    ],
    notes: [
      {
        id: "note-date",
        patientTreatmentRecordId: "rec-date",
        notedOn: "2026-01-02",
        kind: "general",
        text: "date test",
      },
    ],
  };

  expect(() =>
    setExplicitTreatmentResponse(state, {
      treatmentTypeId: "orbital-radiation",
      answer: "yes",
      updatedOn: "bad-date",
    }),
  ).toThrow(/valid calendar date/);

  expect(() =>
    createHistoricalTreatmentRecord(state, {
      record: {
        id: "rec-date-2",
        treatmentTypeId: "radioactive-iodine",
        status: "completed",
        startedOn: "2026-01-03",
      },
      confirmedNoToYesTransition: false,
      responseUpdatedOn: "2026/01/03",
    }),
  ).toThrow(/valid calendar date/);

  expect(() =>
    createTreatmentNote(state, {
      id: "note-invalid-date",
      patientTreatmentRecordId: "rec-date",
      notedOn: "2026/01/03",
      kind: "general",
      text: "invalid",
    }),
  ).toThrow(/valid calendar date/);

  expect(() =>
    updateTreatmentNote(state, {
      noteId: "note-date",
      patch: { notedOn: "not-a-date" },
    }),
  ).toThrow(/valid calendar date/);
});

test("throws when update or delete targets are missing", () => {
  const state = {
    ...baseState(),
    treatments: [
      {
        id: "rec-existing",
        treatmentTypeId: "radioactive-iodine",
        status: "completed",
        startedOn: "2026-01-01",
      },
    ],
    notes: [
      {
        id: "note-existing",
        patientTreatmentRecordId: "rec-existing",
        notedOn: "2026-01-01",
        kind: "general",
        text: "existing",
      },
    ],
  };

  expect(() =>
    updateHistoricalTreatmentRecord(state, {
      recordId: "missing-record",
      patch: { status: "completed" },
    }),
  ).toThrow("Treatment record not found.");

  expect(() => deleteTreatmentRecord(state, "missing-record")).toThrow(
    "Treatment record not found.",
  );

  expect(() =>
    updateTreatmentNote(state, {
      noteId: "missing-note",
      patch: { text: "updated" },
    }),
  ).toThrow("Treatment note not found.");

  expect(() => deleteTreatmentNote(state, "missing-note")).toThrow(
    "Treatment note not found.",
  );
});
