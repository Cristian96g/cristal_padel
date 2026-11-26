import { minutes } from "./helpers.js";

export function blockPayload({ date, courtId, start, end, reason }) {
  if (![start, end].every((value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value)))
    throw new Error("Completá Desde y Hasta con horarios válidos.");
  const duration = minutes(end) - minutes(start);
  if (duration <= 0) throw new Error("Hasta debe ser posterior a Desde.");
  return { date, courtId, start: minutes(start), duration, reason };
}
