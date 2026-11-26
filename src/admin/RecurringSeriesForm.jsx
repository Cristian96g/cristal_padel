import { React, motion } from "../vendor/runtime.js";
import { api } from "../lib/api.js";
import { EASE_OUT } from "../lib/animation.js";
import { formatPrice, formatTime } from "../lib/availability.js";
import { completeSubmission, submissionKey } from "../lib/reservations.js";
import { AdminDatePicker } from "./AdminDatePicker.jsx";
import { moveCalendarDate } from "./datePicker.js";
import { useReducedMotion } from "./AdminDialog.jsx";

const weekdays = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];

function readableDate(value) {
  return new Intl.DateTimeFormat("es-AR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value + "T12:00:00Z"));
}

function addMonths(value, amount) {
  const source = new Date(value + "T12:00:00Z");
  const day = source.getUTCDate();
  const target = new Date(
    Date.UTC(source.getUTCFullYear(), source.getUTCMonth() + amount, 1, 12),
  );
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0, 12),
  ).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}

function courtStarts(court, weekday, duration) {
  if (!court?.daysOfWeek.includes(weekday)) return [];
  const starts = [];
  for (
    let start = court.open;
    start + duration <= court.close;
    start += duration
  )
    starts.push(start);
  return starts;
}

export function RecurringSeriesForm({ agenda, csrf, onCreated }) {
  const initialWeekday = new Date(
    agenda.days[0].date + "T12:00:00Z",
  ).getUTCDay();
  const initialCourt = agenda.courts[0];
  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [courtId, setCourtId] = React.useState(initialCourt.id);
  const [weekday, setWeekday] = React.useState(
    initialCourt.daysOfWeek.includes(initialWeekday)
      ? initialWeekday
      : initialCourt.daysOfWeek[0],
  );
  const [start, setStart] = React.useState("");
  const [startDate, setStartDate] = React.useState(agenda.days[0].date);
  const [endDate, setEndDate] = React.useState(
    moveCalendarDate(agenda.days[0].date, 28),
  );
  const [preview, setPreview] = React.useState(null);
  const [excludedDates, setExcludedDates] = React.useState([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const reduced = useReducedMotion();
  const court = agenda.courts.find((item) => item.id === courtId);
  const starts = courtStarts(court, weekday, agenda.duration);
  const payload = {
    name,
    phone,
    courtId,
    weekday,
    start: Number(start),
    startDate,
    endDate,
  };
  const invalidate = () => {
    setPreview(null);
    setExcludedDates([]);
    setError("");
  };
  const updateCourt = (nextCourtId) => {
    const nextCourt = agenda.courts.find((item) => item.id === nextCourtId);
    setCourtId(nextCourtId);
    if (!nextCourt.daysOfWeek.includes(weekday))
      setWeekday(nextCourt.daysOfWeek[0]);
    setStart("");
    invalidate();
  };
  const updateWeekday = (value) => {
    setWeekday(value);
    setStart("");
    invalidate();
  };

  async function loadPreview(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api("/admin/recurring-series/preview", {
        method: "POST",
        body: payload,
        headers: { "X-CSRF-Token": csrf },
      });
      setPreview(result);
      setExcludedDates([]);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function createSeries() {
    const body = { ...payload, excludedDates };
    setBusy(true);
    setError("");
    try {
      const result = await api("/admin/recurring-series", {
        method: "POST",
        body,
        headers: {
          "X-CSRF-Token": csrf,
          "Idempotency-Key": submissionKey(body),
        },
      });
      completeSubmission(body);
      onCreated(result);
    } catch (requestError) {
      setError(requestError.message);
      if (requestError.status === 409 && requestError.details)
        setPreview({ occurrences: requestError.details });
    } finally {
      setBusy(false);
    }
  }

  const unresolved = preview?.occurrences.filter(
    (item) => item.conflict && !excludedDates.includes(item.date),
  );
  const accepted = preview?.occurrences.filter(
    (item) => !excludedDates.includes(item.date),
  );
  return (
    <section className="admin-detail" aria-labelledby="recurring-title">
      <h2 id="recurring-title">Crear turno fijo</h2>
      <p className="admin-detail-note">
        Se crearán reservas semanales individuales. El período máximo es de 3
        meses y no se renovará automáticamente.
      </p>
      {error && (
        <div className="admin-error" role="alert">
          {error}
        </div>
      )}
      <form className="admin-manual-form" onSubmit={loadPreview}>
        <fieldset className="admin-form-fields" disabled={busy}>
          <label>
            Nombre y apellido
            <input
              required
              minLength="2"
              maxLength="100"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                invalidate();
              }}
            />
          </label>
          <label>
            Teléfono
            <input
              required
              inputMode="tel"
              value={phone}
              onChange={(event) => {
                setPhone(event.target.value);
                invalidate();
              }}
            />
          </label>
        </fieldset>
        <div className="admin-recurring-grid">
          <label>
            Cancha
            <select
              value={courtId}
              disabled={busy}
              onChange={(event) => updateCourt(Number(event.target.value))}
            >
              {agenda.courts.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Día de la semana
            <select
              value={weekday}
              disabled={busy}
              onChange={(event) => updateWeekday(Number(event.target.value))}
            >
              {court.daysOfWeek.map((day) => (
                <option key={day} value={day}>
                  {weekdays[day]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Horario
            <select
              required
              value={start}
              disabled={busy}
              onChange={(event) => {
                setStart(event.target.value);
                invalidate();
              }}
            >
              <option value="">Elegí un horario</option>
              {starts.map((value) => (
                <option key={value} value={value}>
                  {formatTime(value)} – {formatTime(value + agenda.duration)}
                </option>
              ))}
            </select>
          </label>
          <div className="admin-manual-field">
            <span>Fecha de inicio</span>
            <AdminDatePicker
              id="recurring-start-calendar"
              value={startDate}
              min={agenda.today}
              max={moveCalendarDate(agenda.today, 365)}
              disabled={busy}
              onChange={(value) => {
                setStartDate(value);
                if (endDate < value) setEndDate(value);
                invalidate();
              }}
            />
          </div>
          <div className="admin-manual-field">
            <span>Fecha de finalización</span>
            <AdminDatePicker
              id="recurring-end-calendar"
              value={endDate}
              min={startDate}
              max={addMonths(startDate, 3)}
              disabled={busy}
              onChange={(value) => {
                setEndDate(value);
                invalidate();
              }}
            />
          </div>
        </div>
        {!preview && (
          <button className="admin-primary" disabled={busy || start === ""}>
            {busy ? "Consultando…" : "Ver fechas y conflictos"}
          </button>
        )}
      </form>
      {preview && (
        <motion.div
          className="admin-recurring-preview"
          initial={reduced ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduced ? 0 : 0.18, ease: EASE_OUT }}
        >
          <div className="admin-section-heading">
            <h3>Vista previa</h3>
            <span>{accepted.length} fechas incluidas</span>
          </div>
          <p>
            Revisá todas las fechas. Marcá “Excluir” para retirar una fecha de
            la serie.
          </p>
          <div className="admin-recurring-dates">
            {preview.occurrences.map((item) => {
              const excluded = excludedDates.includes(item.date);
              return (
                <label
                  key={item.date}
                  className={`admin-recurring-date ${item.conflict ? "conflict" : "available"} ${excluded ? "excluded" : ""}`}
                >
                  <input
                    type="checkbox"
                    checked={excluded}
                    onChange={() =>
                      setExcludedDates((current) =>
                        current.includes(item.date)
                          ? current.filter((date) => date !== item.date)
                          : [...current, item.date],
                      )
                    }
                  />
                  <span>
                    <strong>{readableDate(item.date)}</strong>
                    <small>
                      {formatTime(item.start)} a {formatTime(item.end)} ·{" "}
                      {formatPrice(item.total)}
                    </small>
                    <small>
                      {item.conflict ? item.conflict.message : "Disponible"}
                    </small>
                  </span>
                  <b>
                    {excluded
                      ? "Excluida"
                      : item.conflict
                        ? "Conflicto"
                        : "Incluida"}
                  </b>
                </label>
              );
            })}
          </div>
          {unresolved.length > 0 && (
            <p className="admin-error" role="alert">
              Excluí explícitamente las fechas con conflicto o cambiá la
              configuración.
            </p>
          )}
          <button
            type="button"
            className="admin-primary"
            disabled={busy || unresolved.length > 0 || accepted.length === 0}
            onClick={createSeries}
          >
            {busy ? "Creando turno fijo…" : `Crear ${accepted.length} reservas`}
          </button>
        </motion.div>
      )}
    </section>
  );
}
