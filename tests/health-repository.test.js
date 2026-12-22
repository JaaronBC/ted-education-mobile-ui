/* global test */
const assert = require("node:assert/strict");
const {
  createHealthRepository,
  emptyHealth,
  validateHealth,
  newHealthId,
} = require("../src/features/health/storage/healthRepository");
function storage() {
  const values = new Map();
  let fail = null;
  return {
    values,
    failWith(fn) {
      fail = fn;
    },
    available: async () => true,
    read: async (k) => values.get(k) ?? null,
    write: async (k, v) => {
      if (fail?.(k, v)) throw Error("injected");
      values.set(k, v);
    },
    remove: async (k) => {
      values.delete(k);
    },
  };
}
const current = () => true;
const imaging = (id) => ({
  id,
  name: "Synthetic imaging",
  reportDate: "2026-12-10",
  location: "Test",
  fileName: "",
  fileUri: "",
});
const add = (id) => (old) => ({
  ...old,
  imaging: [...old.imaging, imaging(id)],
});
test("separates accounts and persists across repository instances", async () => {
  const s = storage();
  const a = createHealthRepository(s);
  await a.update("account-a", add("one"), current);
  const b = createHealthRepository(s);
  assert.equal((await b.load("account-a")).imaging.length, 1);
  assert.deepEqual(await b.load("account-b"), emptyHealth());
});
test("serializes parallel writes for one account", async () => {
  const r = createHealthRepository(storage());
  await Promise.all([
    r.update("a", add("1"), current),
    r.update("a", add("2"), current),
  ]);
  assert.deepEqual(
    (await r.load("a")).imaging.map((x) => x.id),
    ["1", "2"],
  );
});
test("interrupted write keeps last committed snapshot", async () => {
  const s = storage();
  const r = createHealthRepository(s);
  await r.update("a", add("1"), current);
  s.failWith((k) => k.endsWith(".b.0"));
  await assert.rejects(r.update("a", add("2"), current));
  assert.equal((await r.load("a")).imaging.length, 1);
  s.failWith(null);
  await r.update("a", add("3"), current);
  assert.deepEqual(
    (await r.load("a")).imaging.map((x) => x.id),
    ["1", "3"],
  );
});
test("invalidated session cannot publish a new snapshot", async () => {
  const s = storage();
  const r = createHealthRepository(s);
  await r.update("a", add("1"), current);
  let valid = true;
  s.failWith((k) => {
    if (k.endsWith(".b.0")) valid = false;
    return false;
  });
  await assert.rejects(r.update("a", add("2"), () => valid));
  assert.deepEqual(
    (await r.load("a")).imaging.map((x) => x.id),
    ["1"],
  );
  await assert.rejects(r.update("a", add("3"), () => false));
});
test("erases only the requested owner and blocks later writes", async () => {
  const s = storage();
  const r = createHealthRepository(s);
  await r.update("a", add("1"), current);
  await r.update("b", add("2"), current);
  await r.erase("a");
  await assert.rejects(r.load("a"));
  await assert.rejects(r.update("a", add("3"), current));
  assert.deepEqual(await createHealthRepository(s).load("a"), emptyHealth());
  assert.equal((await r.load("b")).imaging.length, 1);
});
test("corrupt pointer fails closed", async () => {
  const s = storage();
  const r = createHealthRepository(s);
  await r.update("a", add("1"), current);
  const k = [...s.values.keys()].find((k) => k.endsWith(".active"));
  s.values.set(k, "invalid");
  await assert.rejects(r.load("a"));
  await assert.rejects(r.update("a", add("2"), current));
});
test("unicode and chunked snapshots round trip", async () => {
  const s = storage();
  const r = createHealthRepository(s);
  const notes = "中文日本語😀".repeat(500);
  await r.update(
    "a",
    (d) => ({ ...d, imaging: [{ ...imaging("1"), notes }] }),
    current,
  );
  assert.equal((await r.load("a")).imaging[0].notes, notes);
  assert.ok([...s.values.values()].every((v) => v.length <= 1500));
});
test("invalid dates, fake file URI, duplicates and orphan records fail validation", () => {
  for (const data of [
    {
      ...emptyHealth(),
      imaging: [{ ...imaging("1"), reportDate: "2026-02-30" }],
    },
    {
      ...emptyHealth(),
      imaging: [{ ...imaging("1"), fileUri: "mock://fake" }],
    },
    { ...emptyHealth(), imaging: [imaging("1"), imaging("1")] },
    {
      ...emptyHealth(),
      notes: [
        {
          id: "n",
          patientTreatmentRecordId: "missing",
          notedOn: "2026-12-10",
          kind: "side-effect",
          text: "test",
        },
      ],
    },
  ])
    assert.throws(() => validateHealth(data));
});
test("unavailable protected storage and blank owner reject writes", async () => {
  const s = storage();
  const r = createHealthRepository({ ...s, available: async () => false });
  await assert.rejects(r.load("a"));
  await assert.rejects(r.update("a", add("1"), current));
  await assert.rejects(createHealthRepository(s).load(""));
});
test("empty or invalid lab data cannot be saved", () => {
  const m = {
    tsh: null,
    freeT4: null,
    freeT3: null,
    trab: null,
    tsi: null,
    tpo: null,
    selenium: null,
  };
  const base = {
    id: "lab",
    pdfFileName: "synthetic",
    collectedAt: "2026-12-10",
    measurements: m,
  };
  assert.throws(() => validateHealth({ ...emptyHealth(), labs: [base] }));
  assert.throws(() =>
    validateHealth({
      ...emptyHealth(),
      labs: [
        { ...base, measurements: { ...m, tsh: { value: -1, unit: "mIU/L" } } },
      ],
    }),
  );
  assert.doesNotThrow(() =>
    validateHealth({
      ...emptyHealth(),
      labs: [
        { ...base, measurements: { ...m, tsh: { value: 0, unit: "mIU/L" } } },
      ],
    }),
  );
});
test("local ids remain distinct", () => {
  const ids = Array.from({ length: 100 }, () => newHealthId("lab"));
  assert.equal(new Set(ids).size, 100);
});

function base(owner) {
  return (
    "ted.health.v1." +
    Array.from(owner)
      .map((c) => c.codePointAt(0).toString(16).padStart(6, "0"))
      .join("")
  );
}
function writeSnapshot(values, owner, payload, slot = "a") {
  const root = base(owner),
    json = JSON.stringify(payload).replace(
      /[^\x20-\x7e]/g,
      (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"),
    );
  const chunk = 1500,
    count = Math.ceil(json.length / chunk);
  values.set(root + ".active", slot);
  values.set(root + "." + slot + ".count", String(count));
  for (let i = 0; i < count; i++)
    values.set(
      root + "." + slot + "." + i,
      json.slice(i * chunk, (i + 1) * chunk),
    );
}
test("invalid current snapshot is rejected and stored payload remains unchanged", async () => {
  const s = storage();
  const invalid = {
    ...emptyHealth(),
    labs: [
      {
        id: "lab-1",
        pdfFileName: "synthetic.pdf",
        collectedAt: "2026-12-10",
        measurements: {
          tsh: { value: 1, unit: "mIU/L" },
          freeT4: null,
          freeT3: null,
          trab: null,
          tsi: null,
          tpo: null,
          selenium: null,
        },
      },
    ],
    imaging: [imaging("img-1")],
    medications: [
      {
        id: "med-1",
        name: "Synthetic medicine",
        dose: 1,
        unit: "mg",
        startDate: "2026-12-10",
        isActive: true,
        remindersEnabled: false,
        schedule: { type: "daily", times: ["09:00"] },
      },
    ],
    logs: [
      {
        id: "log-1",
        patientMedicationId: "med-1",
        takenAt: "2026-12-10T09:00:00Z",
        dose: 1,
        unit: "mg",
      },
    ],
    treatments: [
      {
        id: "t-1",
        treatmentTypeId: "invalid-type",
        status: "ongoing",
        startedOn: "2026-12-10",
      },
    ],
    notes: [],
    treatmentTypeResponses: [],
  };
  writeSnapshot(s.values, "owner-a", invalid, "a");
  const before = new Map(s.values);
  const r = createHealthRepository(s);
  await assert.rejects(r.load("owner-a"));
  assert.deepEqual([...s.values.entries()], [...before.entries()]);
});

test("snapshot with endedOn on event-date-notes treatment is rejected fail-closed", async () => {
  const s = storage();
  const invalid = {
    ...emptyHealth(),
    treatments: [
      {
        id: "t-ended-on",
        treatmentTypeId: "radioactive-iodine",
        status: "completed",
        startedOn: "2026-12-10",
        endedOn: "2026-12-31",
      },
    ],
  };
  writeSnapshot(s.values, "owner-ended-on", invalid, "a");
  const before = new Map(s.values);
  const r = createHealthRepository(s);
  await assert.rejects(r.load("owner-ended-on"));
  assert.deepEqual([...s.values.entries()], [...before.entries()]);
});

test("duplicate treatment responses are rejected", async () => {
  const s = storage();
  const invalid = {
    ...emptyHealth(),
    treatmentTypeResponses: [
      {
        id: "resp-1",
        treatmentTypeId: "teprotumumab",
        answer: "yes",
        updatedOn: "2026-12-10",
      },
      {
        id: "resp-2",
        treatmentTypeId: "teprotumumab",
        answer: "no",
        updatedOn: "2026-12-11",
      },
    ],
  };
  writeSnapshot(s.values, "owner-b", invalid, "a");
  const r = createHealthRepository(s);
  await assert.rejects(r.load("owner-b"));
});

test("invalid treatment note kind and invalid response payload are rejected", () => {
  assert.throws(() =>
    validateHealth({
      ...emptyHealth(),
      treatments: [
        {
          id: "t-note-kind",
          treatmentTypeId: "radioactive-iodine",
          status: "completed",
          startedOn: "2026-12-10",
        },
      ],
      notes: [
        {
          id: "n-invalid-kind",
          patientTreatmentRecordId: "t-note-kind",
          notedOn: "2026-12-10",
          kind: "invalid-kind",
          text: "Synthetic",
        },
      ],
    }),
  );

  assert.throws(() =>
    validateHealth({
      ...emptyHealth(),
      treatmentTypeResponses: ["not-an-object"],
    }),
  );
});

test("explicit no response with historical records fails linked validation", () => {
  assert.throws(() =>
    validateHealth({
      ...emptyHealth(),
      treatments: [
        {
          id: "t-conflict",
          treatmentTypeId: "radioactive-iodine",
          status: "completed",
          startedOn: "2026-12-10",
        },
      ],
      treatmentTypeResponses: [
        {
          id: "resp-conflict",
          treatmentTypeId: "radioactive-iodine",
          answer: "no",
          updatedOn: "2026-12-10",
        },
      ],
    }),
  );
});

test("explicit no response without historical records remains valid", () => {
  assert.doesNotThrow(() =>
    validateHealth({
      ...emptyHealth(),
      treatmentTypeResponses: [
        {
          id: "resp-no-history",
          treatmentTypeId: "radioactive-iodine",
          answer: "no",
          updatedOn: "2026-12-10",
        },
      ],
    }),
  );
});

test("orphan treatment notes are rejected without overwriting snapshot", async () => {
  const s = storage();
  const invalid = {
    ...emptyHealth(),
    notes: [
      {
        id: "note-1",
        patientTreatmentRecordId: "missing-treatment",
        notedOn: "2026-12-10",
        kind: "side-effect",
        text: "Synthetic note",
      },
    ],
  };
  writeSnapshot(s.values, "owner-c", invalid, "a");
  const before = new Map(s.values);
  const r = createHealthRepository(s);
  await assert.rejects(r.load("owner-c"));
  assert.deepEqual([...s.values.entries()], [...before.entries()]);
});

test("validation failure is account-scoped and does not affect valid owners", async () => {
  const s = storage();
  writeSnapshot(
    s.values,
    "owner-invalid",
    {
      ...emptyHealth(),
      treatments: [
        { id: "bad", treatmentTypeId: "invalid", status: "ongoing" },
      ],
    },
    "a",
  );
  const valid = { ...emptyHealth(), imaging: [imaging("img-v2")] };
  writeSnapshot(s.values, "owner-valid", valid, "a");
  const r = createHealthRepository(s);
  await assert.rejects(r.load("owner-invalid"));
  const loaded = await r.load("owner-valid");
  assert.equal(loaded.version, 2);
  assert.equal(loaded.imaging[0].id, "img-v2");
});
