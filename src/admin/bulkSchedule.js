export function selectedScheduleRanges(selections) {
  const ordered = [...selections].sort(
    (a, b) => a.court.id - b.court.id || a.slot.start - b.slot.start,
  );
  const ranges = [];
  for (const selection of ordered) {
    const previous = ranges.at(-1);
    const end = selection.slot.start + selection.slot.duration;
    if (
      previous &&
      previous.courtId === selection.court.id &&
      previous.end === selection.slot.start
    ) {
      previous.end = end;
      previous.count += 1;
    } else {
      ranges.push({
        courtId: selection.court.id,
        court: selection.court.name,
        start: selection.slot.start,
        end,
        count: 1,
      });
    }
  }
  return ranges;
}

export function bulkSchedulePayload(date, selections, reason = "") {
  return {
    date,
    selections: selections
      .map(({ court, slot }) => ({
        courtId: court.id,
        start: slot.start,
        duration: slot.duration,
      }))
      .sort((a, b) => a.courtId - b.courtId || a.start - b.start),
    ...(reason.trim() ? { reason: reason.trim() } : {}),
  };
}
