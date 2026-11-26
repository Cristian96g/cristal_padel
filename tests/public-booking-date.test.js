import test from "node:test";
import assert from "node:assert/strict";
import { buildDay } from "../src/lib/availability.js";
import { retainPublicSelection } from "../src/components/booking/bookingSelection.js";
import { moveCalendarMonth } from "../src/admin/datePicker.js";

const snapshot = {
  today: "2030-06-14",
  days: [
    {
      date: "2030-08-20",
      courts: [
        { id: 1, slots: [{ start: 480, status: "free" }] },
        { id: 2, slots: [{ start: 480, status: "reserved" }] },
      ],
    },
  ],
};

test("la fecha pública conserva el horario sólo si sigue disponible", () => {
  const day = buildDay("2030-08-20", snapshot.today);
  const selection = { courtId: 1, start: 480 };
  assert.deepEqual(
    retainPublicSelection(selection, day, { id: 1 }, snapshot),
    selection,
  );
  assert.equal(
    retainPublicSelection(selection, day, { id: 2 }, snapshot),
    null,
  );
});

test("el calendario público navega mes y año sin desplazar la fecha", () => {
  assert.equal(moveCalendarMonth("2030-12-31", 1), "2031-01-31");
  assert.equal(moveCalendarMonth("2031-01-31", 1), "2031-02-28");
});
