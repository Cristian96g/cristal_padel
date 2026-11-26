import { React, motion } from "../vendor/runtime.js";
import { api } from "../lib/api.js";
import { submissionKey } from "../lib/reservations.js";
import { formatPrice, formatTime } from "../lib/availability.js";
import { EASE_OUT } from "../lib/animation.js";
import { useReducedMotion } from "./AdminDialog.jsx";

function readableDate(value) {
  return new Intl.DateTimeFormat("es-AR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value + "T12:00:00Z"));
}

export function RecurringCancellation({
  reservation,
  csrf,
  busy,
  onAction,
  onDirtyChange,
}) {
  const [scope, setScope] = React.useState("");
  const [preview, setPreview] = React.useState(null);
  const [reason, setReason] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const reduced = useReducedMotion();
  const dirty = !!scope || reason !== "";
  React.useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);

  async function chooseScope(value) {
    setScope(value);
    setPreview(null);
    setLoading(true);
    setError("");
    try {
      const query = new URLSearchParams({
        fromDate: reservation.seriesOccurrenceDate,
        scope: value,
      });
      setPreview(
        await api(
          `/admin/recurring-series/${reservation.seriesId}/cancellation-preview?${query}`,
        ),
      );
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function confirmCancellation() {
    const body = {
      fromDate: reservation.seriesOccurrenceDate,
      scope,
      expectedRevision: preview.revision,
      reason,
    };
    await onAction(
      `/admin/recurring-series/${reservation.seriesId}/cancel`,
      body,
      { "Idempotency-Key": submissionKey(body) },
    );
  }

  return (
    <div className="admin-recurring-cancel">
      <h3>Cancelar turno fijo</h3>
      <p className="admin-detail-note">
        Esta reserva pertenece a un turno fijo. Podés cancelar solo esta fecha o
        esta fecha y las siguientes; las anteriores se conservan.
      </p>
      {!scope && (
        <div className="admin-recurring-cancel-actions">
          <button disabled={busy} onClick={() => chooseScope("one")}>
            Cancelar solo esta fecha
          </button>
          <button
            className="admin-danger"
            disabled={busy}
            onClick={() => chooseScope("following")}
          >
            Esta fecha y las siguientes
          </button>
        </div>
      )}
      {loading && <p role="status">Consultando fechas afectadas…</p>}
      {error && (
        <p className="admin-error" role="alert">
          {error}
        </p>
      )}
      {preview && (
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduced ? 0 : 0.16, ease: EASE_OUT }}
        >
          <strong>
            {preview.items.length}{" "}
            {preview.items.length === 1 ? "fecha afectada" : "fechas afectadas"}
          </strong>
          <div className="admin-recurring-cancel-list">
            {preview.items.map((item) => (
              <p key={item._id}>
                <b>{readableDate(item.date)}</b> · {item.court} ·{" "}
                {formatTime(item.start)} a {formatTime(item.end)} ·{" "}
                {formatPrice(item.total)}
              </p>
            ))}
          </div>
          <label>
            Motivo de cancelación (opcional)
            <input
              maxLength="500"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <div className="admin-recurring-cancel-actions">
            <button
              disabled={busy}
              onClick={() => {
                setScope("");
                setPreview(null);
              }}
            >
              Volver
            </button>
            <button
              className="admin-danger"
              disabled={busy || !preview.items.length}
              onClick={confirmCancellation}
            >
              Confirmar cancelación
            </button>
          </div>
        </motion.div>
      )}
    </div>
  );
}
