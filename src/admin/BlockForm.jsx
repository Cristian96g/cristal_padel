import { React } from "../vendor/runtime.js";
import { formatTime } from "../lib/availability.js";
import { blockPayload } from "./blockForm.js";

export function BlockForm({ selection, agenda, busy, onAction }) {
  const [date, setDate] = React.useState(agenda.days[0].date);
  const [courtId, setCourtId] = React.useState(selection.court.id);
  const [start, setStart] = React.useState(formatTime(selection.slot.start));
  const [end, setEnd] = React.useState(
    formatTime(selection.slot.start + selection.slot.duration),
  );
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState("");
  const court = agenda.courts.find((item) => item.id === courtId);
  const dateLabel = date
    ? new Intl.DateTimeFormat("es-AR", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      }).format(new Date(date + "T12:00:00Z"))
    : "Elegí una fecha";
  return (
    <form
      className="admin-block-form"
      onSubmit={(event) => {
        event.preventDefault();
        setError("");
        try {
          const payload = blockPayload({ date, courtId, start, end, reason });
          onAction("/admin/blocks", payload);
        } catch (error) {
          setError(error.message);
        }
      }}
    >
      <fieldset className="admin-form-fields" disabled={busy}>
        <div className="admin-block-grid">
          <label>
            Fecha
            <input
              type="date"
              required
              value={date}
              onInput={(event) => setDate(event.target.value)}
            />
          </label>
          <label>
            Cancha
            <select
              value={courtId}
              onChange={(event) => setCourtId(Number(event.target.value))}
            >
              {agenda.courts.map((court) => (
                <option key={court.id} value={court.id}>
                  {court.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Desde
            <input
              type="time"
              required
              value={start}
              onInput={(event) => setStart(event.target.value)}
            />
          </label>
          <label>
            Hasta
            <input
              type="time"
              required
              value={end}
              onInput={(event) => setEnd(event.target.value)}
            />
          </label>
        </div>
        <p className="admin-block-summary" aria-live="polite">
          {court.name} · {dateLabel} · De {start || "—"} a {end || "—"}
        </p>
        <p>
          Horario configurado: {formatTime(court.open)} a{" "}
          {formatTime(court.close)}. Se verifican los días habilitados y las
          superposiciones al guardar.
        </p>
        <label>
          Motivo
          <input
            required
            maxLength="500"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </label>
        {error && (
          <p className="admin-error" role="alert">
            {error}
          </p>
        )}
        <button className="admin-primary" disabled={busy}>
          {busy ? "Guardando…" : "Bloquear franja"}
        </button>
      </fieldset>
    </form>
  );
}
