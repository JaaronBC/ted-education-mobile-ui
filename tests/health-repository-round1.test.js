/* global describe, test, expect */
const {
  createHealthRepository,
  emptyHealth,
  validateHealth,
} = require("../src/features/health/storage/healthRepository");
const current = () => true;
const date = "2026-12-10";
const medication = {
  id: "m",
  name: "Synthetic medicine",
  dose: 1,
  unit: "mg",
  startDate: date,
  isActive: true,
  remindersEnabled: false,
  schedule: { type: "daily", times: ["09:00"] },
};
const log = {
  id: "l",
  patientMedicationId: "m",
  takenAt: date + "T09:00:00Z",
  dose: 1,
  unit: "mg",
};
const treatment = {
  id: "t",
  treatmentTypeId: "orbital-radiation",
  status: "ongoing",
  startedOn: date,
  sideEffectNotes: "Synthetic side effects",
};
const note = {
  id: "n",
  patientTreatmentRecordId: "t",
  notedOn: date,
  kind: "general",
  text: "Synthetic note",
};
const response = {
  id: "r",
  treatmentTypeId: "orbital-radiation",
  answer: "yes",
  updatedOn: date,
};
const lab = {
  id: "x",
  collectedAt: date,
  pdfFileName: "synthetic.pdf",
  measurements: {
    tsh: { value: 1, unit: "mIU/L" },
    freeT4: null,
    freeT3: null,
    trab: null,
    tsi: null,
    tpo: null,
    selenium: null,
  },
};
const imaging = {
  id: "i",
  name: "Synthetic imaging",
  reportDate: date,
  location: "Test",
  fileName: "",
  fileUri: "",
};
const full = () => ({
  ...emptyHealth(),
  labs: [lab],
  imaging: [imaging],
  medications: [medication],
  logs: [log],
  treatments: [treatment],
  notes: [note],
  treatmentTypeResponses: [response],
});
function storage() {
  const values = new Map();
  const hooks = { read: null, write: null, remove: null };
  return {
    values,
    hooks,
    available: async () => true,
    read: async (k) => {
      hooks.read?.(k);
      return values.get(k) ?? null;
    },
    write: async (k, v) => {
      hooks.write?.(k, v);
      values.set(k, v);
    },
    remove: async (k) => {
      hooks.remove?.(k);
      values.delete(k);
    },
  };
}
function key(s, suffix) {
  return [...s.values.keys()].find((k) => k.endsWith(suffix));
}
describe("health repository validation boundaries", () => {
  test("validates all seven related collections and optional values", () => {
    const data = full();
    data.labs = [
      {
        ...lab,
        measurements: {
          ...lab.measurements,
          tsh: { value: 1, unit: "mIU/L", referenceRange: { low: 0, high: 2 } },
        },
      },
    ];
    data.imaging = [{ ...imaging, notes: "note" }];
    data.medications = [{ ...medication, endDate: date, notes: "note" }];
    data.logs = [
      {
        ...log,
        scheduledAt: log.takenAt,
        scheduledOccurrenceId: "occurrence",
        notes: "note",
      },
    ];
    data.treatments = [{ ...treatment, status: "completed", endedOn: date }];
    expect(validateHealth(data)).toEqual(data);
  });
  test.each([null, [], {}])("rejects malformed envelope %#", (v) =>
    expect(() => validateHealth(v)).toThrow("Invalid health data version."),
  );
  test("rejects version envelope without required collections", () => {
    expect(() => validateHealth({ version: 2 })).toThrow(
      "Invalid health record data.",
    );
  });
  test.each([null, [], {}, { id: "" }])("rejects invalid entry %#", (v) =>
    expect(() => validateHealth({ ...emptyHealth(), imaging: [v] })).toThrow(
      "Invalid health record data.",
    ),
  );
  test("rejects missing collection, duplicated occurrences and orphaned logs", () => {
    expect(() => validateHealth({ ...emptyHealth(), labs: null })).toThrow();
    expect(() =>
      validateHealth({
        ...full(),
        logs: [
          { ...log, scheduledOccurrenceId: "same" },
          { ...log, id: "l2", scheduledOccurrenceId: "same" },
        ],
      }),
    ).toThrow("Invalid linked health record.");
    expect(() => validateHealth({ ...full(), medications: [] })).toThrow(
      "Invalid linked health record.",
    );
  });
  test.each([
    null,
    {},
    { value: "1", unit: "u" },
    { value: Infinity, unit: "u" },
    { value: 1, unit: "" },
    { value: 1, unit: "u", referenceRange: "bad" },
    { value: 1, unit: "u", referenceRange: { low: -1 } },
    { value: 1, unit: "u", referenceRange: { high: -1 } },
    { value: 1, unit: "u", referenceRange: { low: 5, high: 1 } },
  ])("checks malformed measurement %#", (m) => {
    expect(() =>
      validateHealth({
        ...emptyHealth(),
        labs: [{ ...lab, measurements: { ...lab.measurements, tsh: m } }],
      }),
    ).toThrow();
  });
  test.each([{}, { low: 0 }, { high: 3 }, { low: 0, high: 3 }, null])(
    "accepts valid partial lab ranges %#",
    (referenceRange) => {
      expect(
        validateHealth({
          ...emptyHealth(),
          labs: [
            {
              ...lab,
              measurements: {
                ...lab.measurements,
                tsh: { value: 1, unit: "u", referenceRange },
              },
            },
          ],
        }).labs,
      ).toHaveLength(1);
    },
  );
  test.each([
    { type: "daily", times: ["09:00"] },
    { type: "weekly", times: ["09:00"], days: [0, 6] },
    { type: "as-needed" },
    { type: "custom", instructions: "Synthetic instruction" },
  ])("accepts valid schedule %#", (schedule) => {
    expect(
      validateHealth({
        ...emptyHealth(),
        medications: [{ ...medication, schedule }],
      }).medications,
    ).toHaveLength(1);
  });
  test.each([
    null,
    {},
    { type: "daily", times: [] },
    { type: "daily", times: ["09:00", "09:00"] },
    { type: "daily", times: [7] },
    { type: "daily", times: ["24:00"] },
    { type: "weekly", times: ["09:00"] },
    { type: "weekly", times: ["09:00"], days: [] },
    { type: "weekly", times: ["09:00"], days: [1.5] },
    { type: "weekly", times: ["09:00"], days: [-1] },
    { type: "weekly", times: ["09:00"], days: [7] },
    { type: "custom", instructions: "" },
  ])("rejects invalid schedule %#", (schedule) => {
    expect(() =>
      validateHealth({
        ...emptyHealth(),
        medications: [{ ...medication, schedule }],
      }),
    ).toThrow();
  });
  test.each([
    ["medications", { dose: 0 }],
    ["medications", { dose: "1" }],
    ["medications", { dose: Infinity }],
    ["medications", { name: "" }],
    ["medications", { unit: "" }],
    ["medications", { startDate: null }],
    ["medications", { endDate: "2026-02-30" }],
    ["medications", { isActive: 0 }],
    ["medications", { remindersEnabled: 0 }],
    ["medications", { notes: 42 }],
    ["logs", { patientMedicationId: "" }],
    ["logs", { takenAt: 4 }],
    ["logs", { takenAt: "bad" }],
    ["logs", { dose: 0 }],
    ["logs", { unit: "" }],
    ["logs", { scheduledAt: "bad" }],
    ["logs", { scheduledOccurrenceId: 1 }],
    ["logs", { notes: 1 }],
    ["treatments", { treatmentTypeId: "" }],
    ["treatments", { startedOn: "bad" }],
    ["treatments", { status: "bad" }],
    ["treatments", { endedOn: "bad" }],
    ["notes", { patientTreatmentRecordId: "" }],
    ["notes", { notedOn: "bad" }],
    ["notes", { text: "" }],
    ["imaging", { notes: 12 }],
    ["treatmentTypeResponses", { treatmentTypeId: "" }],
    ["treatmentTypeResponses", { answer: "maybe" }],
    ["treatmentTypeResponses", { updatedOn: "bad" }],
  ])("rejects invalid %s fields %#", (collection, patch) => {
    const data = full();
    data[collection] = [{ ...data[collection][0], ...patch }];
    expect(() => validateHealth(data)).toThrow("Invalid health record data.");
  });
});
describe("health repository durable failure boundaries", () => {
  test("detects missing metadata and missing chunk", async () => {
    const s = storage(),
      r = createHealthRepository(s);
    await r.update("a", full, current);
    const active = key(s, ".active"),
      root = active.slice(0, -7),
      prefix = root + "." + s.values.get(active);
    const n = s.values.get(prefix + ".count");
    s.values.delete(prefix + ".count");
    await expect(r.load("a")).rejects.toThrow("Incomplete health record.");
    s.values.set(prefix + ".count", n);
    s.values.delete(prefix + ".0");
    await expect(r.load("a")).rejects.toThrow("Incomplete health record.");
  });
  test.each(["0", "257", "1.5", "01", "invalid"])(
    "rejects corrupted metadata %s",
    async (raw) => {
      const s = storage(),
        r = createHealthRepository(s);
      await r.update("a", full, current);
      s.values.set(key(s, ".count"), raw);
      await expect(r.load("a")).rejects.toThrow(
        "Invalid health storage metadata.",
      );
    },
  );
  test("reports cleanup failure without rolling back committed snapshot", async () => {
    const s = storage(),
      r = createHealthRepository(s);
    await r.update("a", full, current);
    s.hooks.remove = (k) => {
      if (k.endsWith(".a.0")) throw Error("cleanup");
    };
    const result = await r.update("a", emptyHealth, current);
    expect(result.cleaned).toBe(false);
    expect(await r.load("a")).toEqual(emptyHealth());
  });
  test("blocks obsolete session after reading snapshot", async () => {
    const s = storage(),
      r = createHealthRepository(s);
    await r.update("a", full, current);
    let valid = true;
    s.hooks.read = () => {
      valid = false;
    };
    await expect(r.update("a", emptyHealth, () => valid)).rejects.toThrow(
      "Session changed.",
    );
    expect(await r.load("a")).toEqual(full());
  });
  test("rejects oversized snapshots and preserves previous data", async () => {
    const s = storage(),
      r = createHealthRepository(s);
    await r.update("a", full, current);
    await expect(
      r.update(
        "a",
        (d) => ({ ...d, imaging: [{ ...imaging, notes: "x".repeat(400000) }] }),
        current,
      ),
    ).rejects.toThrow("Local health storage is full.");
    expect(await r.load("a")).toEqual(full());
  });
  test("reports incomplete erase and blocks further use of deleted owner", async () => {
    const s = storage(),
      r = createHealthRepository(s);
    await r.update("a", full, current);
    s.hooks.remove = (k) => {
      if (k.endsWith(".active")) throw Error("cleanup");
    };
    await expect(r.erase("a")).rejects.toThrow(
      "Local health cleanup incomplete.",
    );
    await expect(r.load("a")).rejects.toThrow("Account deleted.");
    s.hooks.remove = null;
    await r.erase("a");
    expect(await createHealthRepository(s).load("a")).toEqual(emptyHealth());
  });
});
// MY_HEALTH_ROUND2_REPOSITORY
test("a queued read proceeds after a preceding rejected transaction", async () => {
  const s = storage(),
    r = createHealthRepository(s);
  const failed = r.update(
    "queue",
    () => {
      throw Error("rejected transaction");
    },
    current,
  );
  const next = r.load("queue");
  await expect(failed).rejects.toThrow("rejected transaction");
  expect(await next).toEqual(emptyHealth());
});
