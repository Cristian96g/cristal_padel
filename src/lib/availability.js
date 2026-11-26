import { MONTHS, WEEKDAYS } from "../config/calendar.js";
export const formatTime = (minutes) =>
  String(Math.floor(minutes / 60)).padStart(2, "0") +
  ":" +
  String(minutes % 60).padStart(2, "0");
export const formatPrice = (amount) => "$" + amount.toLocaleString("es-AR");
export function buildDay(iso, today, index = null) {
  const date = new Date(iso + "T12:00:00Z");
  const offset = Math.round(
    (date - new Date(today + "T12:00:00Z")) / 86400000,
  );
  return {
    index: index ?? offset,
    date,
    iso,
    label:
      offset === 0
        ? "Hoy"
        : offset === 1
          ? "Mañana"
          : WEEKDAYS[date.getUTCDay()],
    num: date.getUTCDate(),
    month: MONTHS[date.getUTCMonth()],
  };
}
export function buildDays(snapshot) {
  const today =
    snapshot?.today ||
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Argentina/Buenos_Aires",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today + "T12:00:00Z");
    date.setUTCDate(date.getUTCDate() + index);
    const iso = date.toISOString().slice(0, 10);
    return buildDay(iso, today, index);
  });
}
export const dayLabel = (day) =>
  day.index < 2 ? day.label : WEEKDAYS[day.date.getUTCDay()] + " " + day.num;
export const reservationDateKey = (day) => day.iso;
export const slotKey = (dayIndex, courtId, start) =>
  dayIndex + "-" + courtId + "-" + start;
export function serverSlots(day, court, availability) {
  return (
    availability?.days
      ?.find((d) => d.date === day?.iso)
      ?.courts.find((c) => c.id === court.id)?.slots || []
  );
}
export const buildTimeSlots = (day, court, availability) =>
  serverSlots(day, court, availability).map((slot) => slot.start);
export const isSlotAvailable = (day, court, start, unused, availability) =>
  serverSlots(day, court, availability).some(
    (slot) => slot.start === start && slot.status === "free",
  );
export const availableSlots = (day, court, availability) =>
  serverSlots(day, court, availability)
    .filter((slot) => slot.status === "free")
    .map((slot) => slot.start);
