import test from "node:test";
import assert from "node:assert/strict";
import { addCalendarMonths, recurringDates } from "../server/recurring.js";

test("genera fechas semanales estables sin desplazamiento de zona horaria", () => {
  assert.deepEqual(
    recurringDates({
      startDate: "2030-08-01",
      endDate: "2030-08-31",
      weekday: 1,
    }),
    ["2030-08-05", "2030-08-12", "2030-08-19", "2030-08-26"],
  );
});

test("el límite de tres meses conserva el día calendario", () => {
  assert.equal(addCalendarMonths("2030-01-31", 3), "2030-04-30");
  assert.throws(
    () =>
      recurringDates({
        startDate: "2030-01-31",
        endDate: "2030-05-01",
        weekday: 1,
      }),
    /máximo 3 meses/,
  );
});
