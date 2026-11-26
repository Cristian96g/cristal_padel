import { React, motion } from "../vendor/runtime.js";
import { EASE_OUT } from "../lib/animation.js";
import { formatTime } from "../lib/availability.js";
import { submissionKey } from "../lib/reservations.js";
import { useReducedMotion } from "./AdminDialog.jsx";
import { bulkSchedulePayload, selectedScheduleRanges } from "./bulkSchedule.js";

function readableDate(value) {
  return new Intl.DateTimeFormat("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value + "T12:00:00Z"));
}

export function BulkScheduleAction({
  mode,
  date,
  selections,
  busy,
  onConfirm,
}) {
  const [reason, setReason] = React.useState("");
  const reduced = useReducedMotion();
  const ranges = selectedScheduleRanges(selections);

  async function confirm() {
    const payload = bulkSchedulePayload(date, selections, reason);
    const path =
      mode === "block" ? "/admin/blocks/batch" : "/admin/blocks/batch/unblock";
    await onConfirm(path, payload, {
      "Idempotency-Key": submissionKey(payload),
    });
  }

  return (
    <motion.section
      className="admin-detail admin-bulk-confirm"
      aria-label={
        mode === "block" ? "Confirmar bloqueos" : "Confirmar desbloqueos"
      }
      initial={reduced ? false : { opacity: 0, x: 8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: reduced ? 0 : 0.18, ease: EASE_OUT }}
    >
      <div className="admin-toolbar">
        <h2 id="admin-detail-title">
          {mode === "block" ? "Bloquear horarios" : "Desbloquear horarios"}
        </h2>
      </div>
      <p className="admin-bulk-date">{readableDate(date)}</p>
      <div className="admin-bulk-summary">
        <span>Horarios seleccionados</span>
        {ranges.map((range) => (
          <p key={`${range.courtId}:${range.start}`}>
            <strong>{range.court}</strong> · {formatTime(range.start)} a{" "}
            {formatTime(range.end)}
          </p>
        ))}
      </div>
      {mode === "block" && (
        <label>
          Motivo (opcional)
          <input
            maxLength="500"
            value={reason}
            disabled={busy}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Mantenimiento, torneo u otro motivo"
          />
        </label>
      )}
      <p>
        {mode === "block"
          ? "Los horarios se bloquearán juntos. Si uno dejó de estar libre, no se aplicará ningún cambio."
          : "Solo se liberarán los horarios seleccionados. Las partes restantes de cada bloqueo se conservarán."}
      </p>
      <button
        type="button"
        className="admin-primary admin-bulk-confirm-button"
        disabled={busy}
        onClick={confirm}
      >
        {busy
          ? "Guardando…"
          : mode === "block"
            ? "Confirmar bloqueo"
            : "Confirmar desbloqueo"}
      </button>
    </motion.section>
  );
}
