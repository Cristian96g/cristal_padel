import { React } from "../vendor/runtime.js";
import { api } from "../lib/api.js";
import { formatPrice, formatTime } from "../lib/availability.js";
import { submissionKey } from "../lib/reservations.js";
import { AdminDatePicker } from "./AdminDatePicker.jsx";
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

export function ManualReservationForm({ selection, agenda, busy, onAction }) {
  const initialDate = selection.date || agenda.days[0].date;
  const [date, setDate] = React.useState(initialDate);
  const [courtId, setCourtId] = React.useState(selection.court.id);
  const [selectedStart, setSelectedStart] = React.useState(
    Number.isInteger(selection.slot?.start) && selection.slot.status === "free"
      ? selection.slot.start
      : "",
  );
  const [availability, setAvailability] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [availabilityError, setAvailabilityError] = React.useState("");
  const request = React.useRef(0);

  React.useEffect(() => {
    const current = ++request.current;
    let active = true;
    setLoading(true);
    setAvailabilityError("");
    setAvailability(null);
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
  }, [date, courtId]);

  const courts = availability?.courts || agenda.courts;
  const selectedCourt = availability?.courts.find(
    (court) => court.id === courtId,
  );
  const slots = freeCourtSlots(availability, courtId);
  const selectedSlot = slots.find((slot) => slot.start === selectedStart);
  const formUnavailable =
    busy || loading || !!availabilityError || !selectedSlot || !selectedCourt;
  const changeDate = (value) => {
    request.current++;
    setLoading(true);
    setAvailabilityError("");
    setDate(value);
  };
  const changeCourt = (value) => {
    request.current++;
    setLoading(true);
    setAvailabilityError("");
    setCourtId(value);
  };

  return (
    <form
      className="admin-manual-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (formUnavailable) return;
        const payload = {
          date,
          courtId,
          start: selectedSlot.start,
          duration: selectedSlot.duration,
          name: String(new FormData(event.currentTarget).get("name") || ""),
          phone: String(new FormData(event.currentTarget).get("phone") || ""),
        };
        onAction("/admin/reservations", payload, {
          "Idempotency-Key": submissionKey(payload),
        });
      }}
    >
      <div className="admin-manual-picker">
        <div className="admin-manual-field admin-manual-date">
          <span>Fecha</span>
          <AdminDatePicker
            id="admin-manual-calendar"
            value={date}
            min={agenda.today}
            max={moveCalendarDate(agenda.today, 365)}
            disabled={busy}
            onChange={changeDate}
          />
        </div>
        <label>
          Cancha
          <select
            disabled={busy}
            value={courtId}
            onChange={(event) => changeCourt(Number(event.target.value))}
          >
            {courts.map((court) => (
              <option key={court.id} value={court.id}>
                {court.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Horario
          <select
            disabled={busy || loading || !!availabilityError}
            required
            value={selectedStart}
            onChange={(event) =>
              setSelectedStart(
                event.target.value === "" ? "" : Number(event.target.value),
              )
            }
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
            selectedStart === "" && (
              <p>Elegí un horario libre para continuar.</p>
            )}
        </div>
      </div>

      <fieldset className="admin-form-fields" disabled={busy}>
        <label>
          Nombre y apellido
          <input
            required
            minLength="2"
            maxLength="100"
            autoComplete="name"
            name="name"
          />
        </label>
        <label>
          Teléfono
          <input
            required
            type="text"
            inputMode="tel"
            autoComplete="tel"
            name="phone"
          />
        </label>
        <div className="admin-manual-summary" aria-live="polite">
          <span>Resumen de la reserva</span>
          <strong>{readableDate(date)}</strong>
          <p>
            {selectedCourt?.name || selection.court.name} ·{" "}
            {selectedSlot
              ? `${formatTime(selectedSlot.start)} a ${formatTime(
                  selectedSlot.start + selectedSlot.duration,
                )}`
              : "Elegí un horario"}
          </p>
          <b>
            {selectedCourt
              ? `${formatPrice(selectedCourt.price)} · pago presencial`
              : "Precio pendiente de actualización"}
          </b>
        </div>
        <button className="admin-primary" disabled={formUnavailable}>
          {busy
            ? "Guardando…"
            : loading
              ? "Actualizando disponibilidad…"
              : "Crear reserva"}
        </button>
      </fieldset>
    </form>
  );
}
