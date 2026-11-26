import { React, motion, LoaderCircle, ChevronRight } from "../vendor/runtime.js";
import { api } from "../lib/api.js";
import { completeSubmission, submissionKey } from "../lib/reservations.js";
import { EASE_OUT } from "../lib/animation.js";
import { formatTime } from "../lib/availability.js";
import { useReducedMotion } from "./AdminDialog.jsx";
import {
  ATTENDANCE_LABELS,
  attendanceStatus,
  filterAttendanceReservations,
  reservationAttendanceTiming,
} from "./attendance.js";

export function AttendanceToday({
  agenda,
  csrf,
  busy,
  refreshKey,
  onSelect,
  onChanged,
}) {
  const [items, setItems] = React.useState([]);
  const [filters, setFilters] = React.useState({ courtId: "", status: "" });
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const [success, setSuccess] = React.useState("");
  const [savingId, setSavingId] = React.useState("");
  const requestSequence = React.useRef(0);
  const reduced = useReducedMotion();

  const load = React.useCallback(async () => {
    const request = ++requestSequence.current;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        from: agenda.today,
        to: agenda.today,
        status: "confirmed",
        page: "1",
        pageSize: "50",
      });
      const result = await api(`/admin/reservations?${params}`);
      if (request === requestSequence.current) setItems(result.items);
    } catch (requestError) {
      if (request === requestSequence.current) setError(requestError.message);
    } finally {
      if (request === requestSequence.current) setLoading(false);
    }
  }, [agenda.today]);

  React.useEffect(() => {
    load();
    return () => {
      requestSequence.current += 1;
    };
  }, [load, refreshKey]);

  async function mark(reservation, status) {
    const payload = {
      reservationId: reservation._id,
      status,
      reason: "",
      expectedRevision: reservation.attendanceRevision || 0,
      expectedReservationRevision: reservation.revision || 0,
    };
    setSavingId(reservation._id);
    setError("");
    setSuccess("");
    try {
      const result = await api(
        `/admin/reservations/${reservation._id}/attendance`,
        {
          method: "POST",
          body: {
            status,
            reason: "",
            expectedRevision: payload.expectedRevision,
            expectedReservationRevision: payload.expectedReservationRevision,
          },
          headers: {
            "X-CSRF-Token": csrf,
            "Idempotency-Key": submissionKey(payload),
          },
        },
      );
      completeSubmission(payload);
      setItems((current) =>
        current.map((item) =>
          item._id === reservation._id
            ? {
                ...item,
                attendanceStatus: result.status,
                attendanceRevision: result.revision,
                attendanceUpdatedAt: result.updatedAt,
              }
            : item,
        ),
      );
      setSuccess(`${reservation.name}: ${ATTENDANCE_LABELS[result.status]}.`);
      onChanged?.();
    } catch (requestError) {
      setError(requestError.message);
      if (requestError.status === 409) await load();
    } finally {
      setSavingId("");
    }
  }

  const visible = filterAttendanceReservations(items, filters);
  return (
    <section className="admin-attendance-today">
      <div className="admin-card admin-attendance-toolbar">
        <div>
          <h2>Asistencia de hoy</h2>
          <p>
            {new Intl.DateTimeFormat("es-AR", {
              weekday: "long",
              day: "numeric",
              month: "long",
              timeZone: "UTC",
            }).format(new Date(agenda.today + "T12:00:00Z"))}
          </p>
        </div>
        <label>
          Cancha
          <select
            value={filters.courtId}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                courtId: event.target.value,
              }))
            }
          >
            <option value="">Ambas</option>
            {agenda.courts.map((court) => (
              <option key={court.id} value={court.id}>{court.name}</option>
            ))}
          </select>
        </label>
        <label>
          Estado
          <select
            value={filters.status}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                status: event.target.value,
              }))
            }
          >
            <option value="">Todos</option>
            {Object.entries(ATTENDANCE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
      </div>
      {error && <div className="admin-error" role="alert">{error}</div>}
      {success && <div className="admin-success" role="status">{success}</div>}
      {loading && (
        <div className="admin-card admin-reservation-loading" role="status">
          <LoaderCircle size={18} /> Actualizando asistencia…
        </div>
      )}
      {!loading && !error && visible.length === 0 && (
        <div className="admin-card admin-empty">
          <h3>No hay reservas para mostrar</h3>
          <p>Las reservas canceladas no aparecen como pendientes.</p>
        </div>
      )}
      {!error && visible.length > 0 && (
        <motion.div
          className="admin-card admin-attendance-list"
          initial={reduced ? false : { opacity: 0, y: 5 }}
          animate={{ opacity: loading ? 0.55 : 1, y: 0 }}
          transition={{ duration: reduced ? 0 : 0.16, ease: EASE_OUT }}
          aria-busy={loading}
        >
          <div className="admin-section-heading">
            <h2>Turnos</h2>
            <span>{visible.length} {visible.length === 1 ? "reserva" : "reservas"}</span>
          </div>
          {visible.map((reservation) => {
            const status = attendanceStatus(reservation);
            const timing = reservationAttendanceTiming(reservation, agenda);
            const court = agenda.courts.find((item) => item.id === reservation.courtId) || {
              id: reservation.courtId,
              name: reservation.court,
            };
            return (
              <article className="admin-attendance-row" key={reservation._id}>
                <div className="admin-attendance-time">
                  <strong>{formatTime(reservation.start)}</strong>
                  <small>{formatTime(reservation.end)}</small>
                </div>
                <div className="admin-attendance-player">
                  <strong>{reservation.name}</strong>
                  <small>{court.name} · {reservation.code}</small>
                </div>
                <span className={`admin-badge attendance-${status}`}>
                  {ATTENDANCE_LABELS[status]}
                </span>
                <div className="admin-attendance-quick-actions">
                  {status === "unregistered" && (
                    <>
                      <button
                        type="button"
                        disabled={busy || savingId === reservation._id || !timing.started}
                        onClick={() => mark(reservation, "attended")}
                      >
                        Asistió
                      </button>
                      <button
                        type="button"
                        disabled={busy || savingId === reservation._id || !timing.ended}
                        onClick={() => mark(reservation, "absent")}
                      >
                        Ausente
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="admin-attendance-detail"
                    disabled={busy || savingId === reservation._id}
                    onClick={() =>
                      onSelect({
                        court,
                        reservation,
                        slot: {
                          start: reservation.start,
                          duration: reservation.duration,
                          status: "reserved",
                          reservationId: reservation._id,
                        },
                      })
                    }
                  >
                    {status === "unregistered" ? "Detalle" : "Corregir en detalle"}
                    <ChevronRight size={14} />
                  </button>
                </div>
              </article>
            );
          })}
        </motion.div>
      )}
    </section>
  );
}
