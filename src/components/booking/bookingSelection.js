import { availableSlots } from "../../lib/availability.js";

export function retainPublicSelection(
  selection,
  day,
  court,
  availability,
) {
  if (!selection || !day || !court || !availability) return null;
  return availableSlots(day, court, availability).includes(selection.start)
    ? { courtId: court.id, start: selection.start }
    : null;
}
