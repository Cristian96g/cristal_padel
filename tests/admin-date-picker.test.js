import test from "node:test";
import assert from "node:assert/strict";
import {
  calendarMonthDays,
  moveCalendarDate,
  moveCalendarMonth,
} from "../src/admin/datePicker.js";

test("el calendario muestra seis semanas completas y distingue otros meses", () => {
  const days = calendarMonthDays(2026, 10);
  assert.equal(days.length, 42);
  assert.equal(days[0].value, "2026-10-26");
  assert.equal(days.at(-1).value, "2026-12-06");
  assert.equal(days.filter((day) => !day.outside).length, 30);
  assert.equal(new Set(days.map((day) => day.value)).size, 42);
});

test("la navegación diaria y mensual conserva fechas válidas", () => {
  assert.equal(moveCalendarDate("2026-11-30", 1), "2026-12-01");
  assert.equal(moveCalendarDate("2026-11-01", -1), "2026-10-31");
  assert.equal(moveCalendarMonth("2026-01-31", 1), "2026-02-28");
  assert.equal(moveCalendarMonth("2028-01-31", 1), "2028-02-29");
  assert.equal(moveCalendarMonth("2026-12-15", 1), "2027-01-15");
});
