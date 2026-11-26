import { React, motion } from "../vendor/runtime.js";
import { api } from "../lib/api.js";
import { EASE_OUT } from "../lib/animation.js";
import { formatPrice, formatTime } from "../lib/availability.js";
import { submissionKey } from "../lib/reservations.js";
import { AdminDatePicker } from "./AdminDatePicker.jsx";
import { useReducedMotion } from "./AdminDialog.jsx";
import { moveCalendarDate } from "./datePicker.js";
import { freeCourtSlots, retainAvailableStart } from "./manualReservation.js";

function readableDate(value) {
  return new Intl.DateTimeFormat("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value + "T12:00:00Z"));
}

export function RescheduleReservationForm({
  reservation,
  agenda,
  busy,
  onAction,
  onBack,
}) {
  const [date, setDate] = React.useState(reservation.date);
  const [courtId, setCourtId] = React.useState(reservation.courtId);
  const [selectedStart, setSelectedStart] = React.useState("");
  const [availability, setAvailability] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [availabilityError, setAvailabilityError] = React.useState("");
  const [confirming, setConfirming] = React.useState(false);
  const [reload, setReload] = React.useState(0);
  const request = React.useRef(0);
  const reduced = useReducedMotion();

  React.useEffect(() => {
    const current = ++request.current;
    let active = true;
    setLoading(true);
    setAvailabilityError("");
    api("/admin/agenda?date=" + date)
      .then((result) => {
        if (!active || current !== request.current) return;
        setAvailability(result);
        setSelectedStart((start) =>
          retainAvailableStart(result, courtId, start),
        );
      })
      .catch((error) => {
        if (!active || current !== request.current) return;
        setAvailabilityError(error.message);
      })
      .finally(() => {
        if (active && current === request.current) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [date, courtId, reload]);

  const courts = availability?.courts || agenda.courts;
  const selectedCourt = availability?.courts.find(
    (court) => court.id === courtId,
  );
  const slots = freeCourtSlots(availability, courtId);
  const selectedSlot = slots.find((slot) => slot.start === selectedStart);
  const unavailable =
    busy || loading || !!availabilityError || !selectedCourt || !selectedSlot;
  const priceDifference = selectedCourt
    ? selectedCourt.price - reservation.total
    : 0;

  function changeSelection(change) {
    request.current++;
    setLoading(true);
    setAvailabilityError("");
    setConfirming(false);
    change();
  }

  async function submit() {
    if (unavailable) return;
    const payload = {
      date,
      courtId,
      start: selectedSlot.start,
      duration: selectedSlot.duration,
      expectedRevision: reservation.revision || 0,
    };
    const succeeded = await onAction(
      `/admin/reservations/${reservation._id}/reschedule`,
      payload,
      { "Idempotency-Key": submissionKey(payload) },
    );
    if (!succeeded) setReload((value) => value + 1);
  }

  return (
    <motion.div
      className="admin-reschedule"
      initial={reduced ? false : { opacity: 0, x: 8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: reduced ? 0 : 0.18, ease: EASE_OUT }}
    >
      <div className="admin-toolbar">
        <h2 id="admin-detail-title">Reprogramar reserva</h2>
        <button type="button" disabled={busy} onClick={onBack}>
          Volver
        </button>
      </div>

      <div className="admin-reschedule-original">
        <span>Turno original</span>
        <strong>{readableDate(reservation.date)}</strong>
        <p>
          {reservation.court} · {formatTime(reservation.start)} a{" "}
          {formatTime(reservation.end)} · {formatPrice(reservation.total)}
        </p>
      </div>

      <div className="admin-manual-picker">
        <div className="admin-manual-field admin-manual-date">
          <span>Nueva fecha</span>
          <AdminDatePicker
            id="admin-reschedule-calendar"
            value={date}
            min={agenda.today}
            max={moveCalendarDate(agenda.today, 365)}
            disabled={busy}
            onChange={(value) => changeSelection(() => setDate(value))}
          />
        </div>
        <label>
          Nueva cancha
          <select
            disabled={busy}
            value={courtId}
            onChange={(event) =>
              changeSelection(() => setCourtId(Number(event.target.value)))
            }
          >
            {courts.map((court) => (
              <option key={court.id} value={court.id}>
                {court.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Nuevo horario
          <select
            required
            disabled={busy || loading || !!availabilityError}
            value={selectedStart}
            onChange={(event) => {
              setSelectedStart(
                event.target.value === "" ? "" : Number(event.target.value),
              );
              setConfirming(false);
            }}
          >
            <option value="">Elegí un horario</option>
            {slots.map((slot) => (
              <option key={slot.start} value={slot.start}>
                {formatTime(slot.start)} –{" "}
                {formatTime(slot.start + slot.duration)}
              </option>
            ))}
          </select>
        </label>
        <div className="admin-manual-availability" aria-live="polite">
          {loading && <p role="status">Consultando disponibilidad y precio…</p>}
          {!loading && availabilityError && (
            <p role="alert">
              No se pudo actualizar la disponibilidad. {availabilityError}
            </p>
          )}
          {!loading && !availabilityError && slots.length === 0 && (
            <p>No hay horarios libres para esta cancha y fecha.</p>
          )}
          {!loading &&
            !availabilityError &&
            slots.length > 0 &&
            selectedStart === "" && <p>Elegí el nuevo horario.</p>}
        </div>
      </div>

      <div className="admin-manual-summary" aria-live="polite">
        <span>Nuevo turno</span>
        <strong>{readableDate(date)}</strong>
        <p>
          {selectedCourt?.name || reservation.court} ·{" "}
          {selectedSlot
            ? `${formatTime(selectedSlot.start)} a ${formatTime(
                selectedSlot.start + selectedSlot.duration,
              )}`
            : "Elegí un horario"}
        </p>
        <b>
          {selectedCourt
            ? `${formatPrice(selectedCourt.price)} · ${
                priceDifference === 0
                  ? "sin diferencia de precio"
                  : `diferencia ${priceDifference > 0 ? "+" : "−"}${formatPrice(
                      Math.abs(priceDifference),
                    )}`
              }`
            : "Precio pendiente de actualización"}
        </b>
      </div>

      {confirming ? (
        <div className="admin-reschedule-confirm" role="alert">
          <p>
            Confirmá el cambio. El turno original se liberará cuando el servidor
            guarde correctamente el nuevo.
          </p>
          <button
            type="button"
            className="admin-primary"
            disabled={unavailable}
            onClick={submit}
          >
            {busy ? "Reprogramando…" : "Confirmar reprogramación"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirming(false)}
          >
            Seguir editando
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="admin-primary admin-reschedule-submit"
          disabled={unavailable}
          onClick={() => setConfirming(true)}
        >
          Revisar cambio
        </button>
      )}
    </motion.div>
  );
}
