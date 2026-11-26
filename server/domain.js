import {
  randomBytes,
  createHash,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";

export const TIME_ZONE = "America/Argentina/Buenos_Aires";
export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
export function assert(condition, message, status = 400, details) {
  if (!condition) throw new HttpError(status, message, details);
}
export function clubNow(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minute: Number(parts.hour) * 60 + Number(parts.minute),
  };
}
export function clubDateTime(date, minute, timeZone = TIME_ZONE) {
  validDate(date);
  assert(
    Number.isInteger(minute) && minute >= 0 && minute < 1440,
    "Horario inválido.",
  );
  const [year, month, day] = date.split("-").map(Number);
  const target = Date.UTC(
    year,
    month - 1,
    day,
    Math.floor(minute / 60),
    minute % 60,
  );
  let instant = target;
  for (let attempt = 0; attempt < 2; attempt++) {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })
        .formatToParts(new Date(instant))
        .map((part) => [part.type, part.value]),
    );
    const represented = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
    );
    instant += target - represented;
  }
  return new Date(instant);
}
export function validDate(value) {
  assert(
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value),
    "Fecha inválida.",
  );
  const date = new Date(value + "T12:00:00Z");
  assert(
    Number.isFinite(+date) && date.toISOString().slice(0, 10) === value,
    "Fecha inválida.",
  );
  return value;
}
export function addDays(date, offset) {
  const d = new Date(validDate(date) + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}
export const timeLabel = (minutes) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
export function slotStarts(court, date, duration = 90) {
  if (!court.daysOfWeek.includes(new Date(date + "T12:00:00Z").getUTCDay()))
    return [];
  const slots = [];
  for (
    let start = court.open;
    start + duration <= court.close;
    start += duration
  )
    slots.push(start);
  return slots;
}
export function validateInterval(input, court, duration, now, block = false) {
  validDate(input.date);
  const today = clubNow(now);
  assert(
    input.date >= today.date && input.date <= addDays(today.date, 365),
    "La fecha debe estar entre hoy y los próximos 365 días.",
  );
  assert(
    Number.isInteger(input.start) && Number.isInteger(input.duration),
    "Horario o duración inválidos.",
  );
  assert(
    input.date > today.date || input.start > today.minute,
    "El turno ya pasó.",
  );
  assert(
    court &&
      court.daysOfWeek.includes(
        new Date(input.date + "T12:00:00Z").getUTCDay(),
      ),
    "La cancha no está habilitada ese día.",
  );
  assert(
    input.start >= court.open &&
      input.start + input.duration <= court.close &&
      input.duration > 0,
    "Horario fuera de la apertura del club.",
  );
  if (!block)
    assert(
      input.duration === duration &&
        slotStarts(court, input.date, duration).includes(input.start),
      "Turno o duración no habilitados.",
    );
}
export function player(input) {
  assert(
    typeof input.name === "string" &&
      input.name.trim().length >= 2 &&
      input.name.trim().length <= 100,
    "Ingresá tu nombre completo (2 a 100 caracteres).",
  );
  assert(
    typeof input.phone === "string" &&
      /^[+\d ()-]{8,30}$/.test(input.phone) &&
      input.phone.replace(/\D/g, "").length >= 8,
    "Ingresá un teléfono válido.",
  );
  return { name: input.name.trim(), phone: input.phone.trim() };
}
export function reason(value = "") {
  assert(
    typeof value === "string" && value.length <= 500,
    "El motivo debe tener hasta 500 caracteres.",
  );
  return value.trim();
}
export const digest = (value) =>
  createHash("sha256").update(value).digest("hex");
export const secretToken = () => randomBytes(32).toString("base64url");
export function encryptToken(token, secret) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(secret, "hex"), iv);
  const bytes = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return [
    iv.toString("hex"),
    cipher.getAuthTag().toString("hex"),
    bytes.toString("hex"),
  ].join(".");
}
export function decryptToken(value, secret) {
  const [iv, tag, bytes] = value.split(".");
  const cipher = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(secret, "hex"),
    Buffer.from(iv, "hex"),
  );
  cipher.setAuthTag(Buffer.from(tag, "hex"));
  return Buffer.concat([
    cipher.update(Buffer.from(bytes, "hex")),
    cipher.final(),
  ]).toString("utf8");
}
