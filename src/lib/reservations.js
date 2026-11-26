import { api } from "./api.js";
export const RESERVATION_STATUSES = {
  pending: ["Pendiente de confirmación", "pen"],
  confirmed: ["Confirmada", "ok"],
  rejected: ["Rechazada", "no"],
  cancelled: ["Cancelada", "no"],
};
const attempts = new Map();
function newSubmissionKey() {
  // getRandomValues also works on HTTP LAN origins used for mobile development.
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
// Pending submission identities per tab, never the club's list of reservations.
export function submissionKey(payload) {
  const fingerprint = JSON.stringify(payload);
  let saved = {};
  try {
    saved = JSON.parse(
      sessionStorage.getItem("cristal.pending-submissions") || "{}",
    );
  } catch {}
  const key =
    attempts.get(fingerprint) || saved?.[fingerprint] || newSubmissionKey();
  attempts.set(fingerprint, key);
  try {
    sessionStorage.setItem(
      "cristal.pending-submissions",
      JSON.stringify({ ...saved, [fingerprint]: key }),
    );
  } catch {}
  return key;
}
export function completeSubmission(payload) {
  const fingerprint = JSON.stringify(payload);
  attempts.delete(fingerprint);
  try {
    const saved = JSON.parse(
      sessionStorage.getItem("cristal.pending-submissions") || "{}",
    );
    delete saved[fingerprint];
    sessionStorage.setItem(
      "cristal.pending-submissions",
      JSON.stringify(saved),
    );
  } catch {}
}
export async function createReservation(days, index, courtId, start, customer) {
  const payload = {
    date: days[index].iso,
    courtId,
    start,
    duration: 90,
    name: customer.name,
    phone: customer.phone,
  };
  const reservation = await api("/reservations", {
    method: "POST",
    body: payload,
    headers: { "Idempotency-Key": submissionKey(payload) },
  });
  completeSubmission(payload);
  return reservation;
}
export async function createReservationForDate(
  date,
  courtId,
  start,
  duration,
  customer,
) {
  const payload = {
    date,
    courtId,
    start,
    duration,
    name: customer.name,
    phone: customer.phone,
  };
  const reservation = await api("/reservations", {
    method: "POST",
    body: payload,
    headers: { "Idempotency-Key": submissionKey(payload) },
  });
  completeSubmission(payload);
  return reservation;
}
export const privateLink = (token) => location.origin + "/#reserva=" + token;
export function lookupToken(value) {
  try {
    const hash = value.includes("#") ? new URL(value).hash : value;
    return hash.replace(/^#?reserva=/, "").trim();
  } catch {
    return value.trim();
  }
}
export const lookupReservation = (value) =>
  api("/reservations/lookup", {
    method: "POST",
    body: { token: lookupToken(value) },
  });
export const newPrivateCancellationKey = newSubmissionKey;
export const cancelPrivateReservation = (
  token,
  reason,
  expectedRevision,
  idempotencyKey,
) =>
  api("/reservations/cancel", {
    method: "POST",
    body: { token, reason, expectedRevision },
    headers: { "Idempotency-Key": idempotencyKey },
  });
