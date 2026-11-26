import test from "node:test";
import assert from "node:assert/strict";
import {
  bulkSchedulePayload,
  selectedScheduleRanges,
} from "../src/admin/bulkSchedule.js";

const selection = (courtId, start, duration = 90) => ({
  key: `${courtId}:${start}`,
  court: { id: courtId, name: `Cancha ${courtId}` },
  slot: { start, duration },
});

test("resume horarios consecutivos y separados por cancha", () => {
  assert.deepEqual(
    selectedScheduleRanges([
      selection(2, 480),
      selection(1, 750),
      selection(1, 570),
      selection(1, 480),
    ]),
    [
      { courtId: 1, court: "Cancha 1", start: 480, end: 660, count: 2 },
      { courtId: 1, court: "Cancha 1", start: 750, end: 840, count: 1 },
      { courtId: 2, court: "Cancha 2", start: 480, end: 570, count: 1 },
    ],
  );
});

test("crea un payload estable y omite el motivo vacío", () => {
  assert.deepEqual(
    bulkSchedulePayload(
      "2030-06-19",
      [selection(2, 570), selection(1, 480)],
      "   ",
    ),
    {
      date: "2030-06-19",
      selections: [
        { courtId: 1, start: 480, duration: 90 },
        { courtId: 2, start: 570, duration: 90 },
      ],
    },
  );
});
