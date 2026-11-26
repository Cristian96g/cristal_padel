// One shared chronological axis, including starts that only one court offers.
// Each page contains at most five turns per court, even with different opening times.
export function agendaPage(courts, requestedPage, size = 5) {
  const starts = [
    ...new Set(
      courts.flatMap((court) => court.slots.map((slot) => slot.start)),
    ),
  ].sort((a, b) => a - b);
  const pages = Math.max(1, Math.ceil(starts.length / size));
  const page = Math.min(Math.max(0, requestedPage), pages - 1);
  const visibleStarts = starts.slice(page * size, (page + 1) * size);
  const visible = courts.map((court) => ({
    ...court,
    slots: court.slots.filter((slot) => visibleStarts.includes(slot.start)),
  }));
  const slots = visible.flatMap((court) => court.slots);
  return {
    page,
    pages,
    courts: visible,
    start: visibleStarts[0],
    end: slots.length
      ? Math.max(...slots.map((slot) => slot.start + slot.duration))
      : undefined,
  };
}
