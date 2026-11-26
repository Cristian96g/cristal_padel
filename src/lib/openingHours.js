import { formatTime } from "./availability.js";

export function openingHours(courts, days = [0, 1, 2, 3, 4, 5, 6]) {
  if (!courts?.length) return "Consultá la agenda";
  const hours = new Set(
    courts.flatMap((court) =>
      days.map((day) =>
        court.daysOfWeek.includes(day)
          ? `${formatTime(court.open)} – ${formatTime(court.close)}`
          : "Cerrado",
      ),
    ),
  );
  return hours.size === 1 ? [...hours][0] : "Según día y cancha";
}
