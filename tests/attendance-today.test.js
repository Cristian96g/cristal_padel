import test from "node:test";
import assert from "node:assert/strict";
import {
  filterAttendanceReservations,
  reservationAttendanceTiming,
} from "../src/admin/attendance.js";

const agenda = {
  timeZone: "America/Argentina/Buenos_Aires",
  serverTime: "2030-06-14T12:00:00.000Z",
};

test("la vista de asistencia aplica los límites de inicio y fin", () => {
  assert.deepEqual(
    reservationAttendanceTiming(
      { date: "2030-06-14", start: 540, end: 630 },
      agenda,
    ),
    { started: true, ended: false },
  );
  assert.deepEqual(
    reservationAttendanceTiming(
      { date: "2030-06-14", start: 450, end: 540 },
      agenda,
    ),
    { started: true, ended: true },
  );
});

test("ordena turnos y excluye cancelados sin perder filtros", () => {
  const items = [
    { _id: "3", active: true, status: "confirmed", courtId: 2, start: 660, name: "Zeta", attendanceStatus: "attended" },
    { _id: "1", active: true, status: "confirmed", courtId: 2, start: 570, name: "Beta" },
    { _id: "2", active: true, status: "confirmed", courtId: 1, start: 570, name: "Alfa" },
    { _id: "4", active: false, status: "cancelled", courtId: 1, start: 480, name: "Cancelada" },
  ];
  assert.deepEqual(
    filterAttendanceReservations(items, { courtId: "", status: "" }).map((item) => item._id),
    ["2", "1", "3"],
  );
  assert.deepEqual(
    filterAttendanceReservations(items, { courtId: "2", status: "unregistered" }).map((item) => item._id),
    ["1"],
  );
});
