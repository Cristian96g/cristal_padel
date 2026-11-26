export function courtAvailability(availability, courtId) {
  return availability?.days?.[0]?.courts.find((court) => court.id === courtId);
}

export function freeCourtSlots(availability, courtId) {
  return (
    courtAvailability(availability, courtId)?.slots.filter(
      (slot) => slot.status === "free",
    ) || []
  );
}

export function retainAvailableStart(availability, courtId, start) {
  return freeCourtSlots(availability, courtId).some(
    (slot) => slot.start === Number(start),
  )
    ? Number(start)
    : "";
}

export function agendaDateAfterManualCreation(path, body, currentDate) {
  return (path === "/admin/reservations" || path.endsWith("/reschedule")) &&
    body?.date
    ? body.date
    : currentDate;
}
