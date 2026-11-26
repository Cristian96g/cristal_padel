import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDays,
  availableSlots,
  isSlotAvailable,
} from "../src/lib/availability.js";
import {
  submissionKey,
  completeSubmission,
  lookupToken,
} from "../src/lib/reservations.js";
test("disponibilidad usa únicamente el estado del servidor", () => {
  const snapshot = {
    today: "2030-06-15",
    days: [
      {
        date: "2030-06-15",
        courts: [
          {
            id: 1,
            slots: [
              { start: 480, status: "free" },
              { start: 570, status: "blocked" },
              { start: 660, status: "reserved" },
            ],
          },
        ],
      },
    ],
  };
  const day = buildDays(snapshot)[0];
  assert.equal(day.iso, "2030-06-15");
  assert.deepEqual(availableSlots(day, { id: 1 }, snapshot), [480]);
  assert.equal(isSlotAvailable(day, { id: 1 }, 570, 0, snapshot), false);
  assert.deepEqual(availableSlots(day, { id: 1 }, null), []);
});
test("reintento conserva identidad y envío distinto recibe otra", () => {
  const values = new Map();
  globalThis.sessionStorage = {
    getItem: (key) => values.get(key),
    setItem: (key, value) => values.set(key, value),
  };
  const first = { date: "2030-06-16", name: "Prueba", start: 480 };
  assert.equal(submissionKey(first), submissionKey({ ...first }));
  assert.notEqual(
    submissionKey(first),
    submissionKey({ ...first, start: 570 }),
  );
  const acknowledgedKey = submissionKey(first);
  completeSubmission(first);
  assert.notEqual(
    submissionKey(first),
    acknowledgedKey,
    "Una nueva reserva después de una cancelación no reutiliza el intento confirmado",
  );
  delete globalThis.sessionStorage;
});
test("consulta acepta enlace privado y token", () => {
  assert.equal(lookupToken("https://club.example/#reserva=abc"), "abc");
  assert.equal(lookupToken("abc"), "abc");
});
