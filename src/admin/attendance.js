export const ATTENDANCE_LABELS = {
  unregistered: "Sin registrar",
  attended: "Asistió",
  absent: "Ausente",
};

export function attendanceStatus(reservation) {
  return reservation.attendanceStatus || "unregistered";
}

export function reservationAttendanceTiming(reservation, agenda) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: agenda.timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(agenda.serverTime))
      .map((part) => [part.type, part.value]),
  );
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  const minute = Number(parts.hour) * 60 + Number(parts.minute);
  return {
    started:
      reservation.date < date ||
      (reservation.date === date && reservation.start <= minute),
    ended:
      reservation.date < date ||
      (reservation.date === date && reservation.end <= minute),
  };
}

export function filterAttendanceReservations(items, filters) {
  return items
    .filter((reservation) => reservation.active && reservation.status === "confirmed")
    .filter(
      (reservation) =>
        !filters.courtId || reservation.courtId === Number(filters.courtId),
    )
    .filter(
      (reservation) =>
        !filters.status || attendanceStatus(reservation) === filters.status,
    )
    .sort(
      (left, right) =>
        left.start - right.start ||
        left.courtId - right.courtId ||
        left.name.localeCompare(right.name, "es"),
    );
}

