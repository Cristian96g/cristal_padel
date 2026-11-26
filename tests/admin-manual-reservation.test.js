import test from "node:test";
import assert from "node:assert/strict";
import {
  agendaDateAfterManualCreation,
  freeCourtSlots,
  retainAvailableStart,
} from "../src/admin/manualReservation.js";

const availability = {
  days: [
    {
      date: "2030-06-15",
      courts: [
        {
          id: 1,
          slots: [
            { start: 480, duration: 90, status: "free", price: 32000 },
            { start: 570, duration: 90, status: "reserved", price: 32000 },
          ],
        },
        {
          id: 2,
          slots: [
            { start: 480, duration: 90, status: "blocked", price: 36000 },
            { start: 570, duration: 90, status: "free", price: 36000 },
          ],
        },
      ],
    },
  ],
};

test("conserva el horario sólo si sigue libre en la fecha y cancha elegidas", () => {
  assert.equal(retainAvailableStart(availability, 1, 480), 480);
  assert.equal(retainAvailableStart(availability, 1, 570), "");
  assert.equal(retainAvailableStart(availability, 2, 480), "");
  assert.equal(retainAvailableStart(availability, 2, 570), 570);
  assert.equal(retainAvailableStart(null, 1, 480), "");
});

test("después de crear muestra en la agenda la fecha reservada", () => {
  assert.equal(
    agendaDateAfterManualCreation(
      "/admin/reservations/abc/reschedule",
      { date: "2030-06-19" },
      "2030-06-15",
    ),
    "2030-06-19",
  );
  assert.equal(
    agendaDateAfterManualCreation(
      "/admin/reservations",
      { date: "2030-06-18" },
      "2030-06-15",
    ),
    "2030-06-18",
  );
  assert.equal(
    agendaDateAfterManualCreation(
      "/admin/blocks",
      { date: "2030-06-18" },
      "2030-06-15",
    ),
    "2030-06-15",
  );
});

test("ofrece únicamente horarios realmente libres", () => {
  assert.deepEqual(
    freeCourtSlots(availability, 1).map((slot) => slot.start),
    [480],
  );
  assert.deepEqual(
    freeCourtSlots(availability, 2).map((slot) => slot.start),
    [570],
  );
});
