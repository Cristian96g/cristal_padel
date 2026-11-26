export const CLUB_TIME_ZONE = "America/Argentina/Buenos_Aires";

export function readableReservationDate(reservation) {
  return new Intl.DateTimeFormat("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: CLUB_TIME_ZONE,
  }).format(new Date(`${reservation.iso || reservation.date}T12:00:00-03:00`));
}

// Deliberate allowlist: never pass the reservation object or private URL to share().
export function sharedSchedule(reservation, club) {
  return `${club.name}\n${readableReservationDate(reservation)}\n${reservation.court}\n${reservation.time}`;
}

export async function copyAccessText(text, clipboard = navigator.clipboard) {
  try {
    if (!clipboard?.writeText) return false;
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export async function shareSchedule(text, platform = navigator) {
  if (typeof platform.share === "function") {
    try {
      await platform.share({ text });
      return "shared";
    } catch (error) {
      if (error.name === "AbortError") return "cancelled";
    }
  }
  return (await copyAccessText(text, platform.clipboard)) ? "copied" : "manual";
}
