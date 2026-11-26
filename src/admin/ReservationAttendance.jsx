import { AnimatePresence, React, motion } from "../vendor/runtime.js";
import { EASE_OUT } from "../lib/animation.js";
import { api } from "../lib/api.js";
import {
  completeSubmission,
  submissionKey,
} from "../lib/reservations.js";
import {
  ATTENDANCE_LABELS,
  attendanceStatus,
  reservationAttendanceTiming,
} from "./attendance.js";
import { useReducedMotion } from "./AdminDialog.jsx";

export function ReservationAttendance({
  reservation,
  agenda,
  csrf,
  onChanged,
  onDirtyChange,
}) {
  const reduced = useReducedMotion();
  const [current, setCurrent] = React.useState(() => ({
    status: attendanceStatus(reservation),
    revision: reservation.attendanceRevision || 0,
  }));
  const [correcting, setCorrecting] = React.useState(false);
  const [nextStatus, setNextStatus] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [success, setSuccess] = React.useState("");
  const timing = reservationAttendanceTiming(reservation, agenda);
  const dirty = correcting || nextStatus !== "" || reason !== "";

  React.useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);

  async function save(status, correctionReason = "") {
    const payload = {
      reservationId: reservation._id,
      status,
      reason: correctionReason,
      expectedRevision: current.revision,
      expectedReservationRevision: reservation.revision || 0,
    };
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const result = await api(
        `/admin/reservations/${reservation._id}/attendance`,
        {
          method: "POST",
          body: {
            status,
            reason: correctionReason,
            expectedRevision: current.revision,
            expectedReservationRevision: reservation.revision || 0,
          },
          headers: {
            "X-CSRF-Token": csrf,
            "Idempotency-Key": submissionKey(payload),
          },
        },
      );
      completeSubmission(payload);
      setCurrent({ status: result.status, revision: result.revision });
      setCorrecting(false);
      setNextStatus("");
      setReason("");
      setSuccess(`Asistencia actualizada: ${ATTENDANCE_LABELS[result.status]}.`);
      onChanged?.(result);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  const canAttend = reservation.active && timing.started;
  const canBeAbsent = reservation.active && timing.ended;
  return (
    <section className="admin-attendance" aria-labelledby="attendance-title">
      <div className="admin-attendance-heading">
        <div>
          <h3 id="attendance-title">Asistencia</h3>
          <p>Registro interno, independiente de la reserva y del pago.</p>
        </div>
        <span className={`admin-badge attendance-${current.status}`}>
          {ATTENDANCE_LABELS[current.status]}
        </span>
      </div>
      {!reservation.active ? (
        <p className="admin-detail-note">
          No se puede registrar asistencia en una reserva cancelada.
        </p>
      ) : current.status === "unregistered" ? (
        <div className="admin-attendance-actions">
          <button
            type="button"
            disabled={busy || !canAttend}
            onClick={() => save("attended")}
          >
            Marcar “Asistió”
          </button>
          <button
            type="button"
            disabled={busy || !canBeAbsent}
            onClick={() => save("absent")}
          >
            Marcar “Ausente”
          </button>
        </div>
      ) : (
        !correcting && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setCorrecting(true)}
          >
            Corregir marcación
          </button>
        )
      )}
      {reservation.active && current.status === "unregistered" && !timing.started && (
        <p className="admin-detail-note">
          La asistencia se habilita al comenzar el turno.
        </p>
      )}
      {reservation.active && timing.started && !timing.ended && (
        <p className="admin-detail-note">
          La ausencia se habilita cuando termine el turno.
        </p>
      )}
      <AnimatePresence initial={false}>
        {correcting && (
          <motion.form
            className="admin-attendance-correction"
            initial={reduced ? false : { opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 5 }}
            transition={{ duration: reduced ? 0 : 0.16, ease: EASE_OUT }}
            onSubmit={(event) => {
              event.preventDefault();
              save(nextStatus, reason);
            }}
          >
            <label>
              Estado corregido
              <select
                required
                value={nextStatus}
                disabled={busy}
                onChange={(event) => setNextStatus(event.target.value)}
              >
                <option value="">Elegí un estado</option>
                {Object.entries(ATTENDANCE_LABELS)
                  .filter(([value]) => value !== current.status)
                  .map(([value, label]) => (
                    <option
                      key={value}
                      value={value}
                      disabled={
                        (value === "attended" && !canAttend) ||
                        (value === "absent" && !canBeAbsent)
                      }
                    >
                      {label}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Motivo de la corrección
              <textarea
                required
                maxLength="500"
                value={reason}
                disabled={busy}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
            <div className="admin-attendance-actions">
              <button
                className="admin-primary"
                disabled={busy || !nextStatus || !reason.trim()}
              >
                {busy ? "Guardando…" : "Guardar corrección"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setCorrecting(false);
                  setNextStatus("");
                  setReason("");
                  setError("");
                }}
              >
                Volver
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
      {error && <p className="admin-error" role="alert">{error}</p>}
      {success && <p className="admin-success" role="status">{success}</p>}
    </section>
  );
}
