import { addDays, assert, validDate } from "./domain.js";

export function addCalendarMonths(value, months) {
  const date = new Date(validDate(value) + "T12:00:00Z");
  const day = date.getUTCDate();
  const target = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1, 12),
  );
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0, 12),
  ).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}

export function recurringDates({ startDate, endDate, weekday }) {
  const first = validDate(startDate);
  const last = validDate(endDate);
  assert(
    first <= last,
    "La fecha de finalización debe ser posterior al inicio.",
  );
  assert(
    Number.isInteger(weekday) && weekday >= 0 && weekday <= 6,
    "Día de la semana inválido.",
  );
  assert(
    last <= addCalendarMonths(first, 3),
    "Los turnos fijos pueden abarcar como máximo 3 meses.",
  );
  let current = first;
  while (
    new Date(current + "T12:00:00Z").getUTCDay() !== weekday &&
    current <= last
  )
    current = addDays(current, 1);
  const dates = [];
  while (current <= last) {
    dates.push(current);
    current = addDays(current, 7);
  }
  assert(dates.length > 0, "El rango no contiene el día semanal elegido.");
  return dates;
}
