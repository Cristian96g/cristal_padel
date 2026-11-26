const DAY_MS = 86400000;

export function parseDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function dateValue(date) {
  return date.toISOString().slice(0, 10);
}

export function moveCalendarDate(value, days) {
  return dateValue(new Date(parseDate(value).getTime() + days * DAY_MS));
}

export function moveCalendarMonth(value, months) {
  const date = parseDate(value);
  const day = date.getUTCDate();
  const target = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1),
  );
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return dateValue(target);
}

export function calendarMonthDays(year, month) {
  const first = new Date(Date.UTC(year, month, 1));
  const mondayOffset = (first.getUTCDay() + 6) % 7;
  const start = first.getTime() - mondayOffset * DAY_MS;
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start + index * DAY_MS);
    return {
      value: dateValue(date),
      day: date.getUTCDate(),
      outside: date.getUTCMonth() !== month,
    };
  });
}
