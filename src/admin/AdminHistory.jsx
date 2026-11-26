import { React, LoaderCircle, ChevronRight } from "../vendor/runtime.js";
import { api } from "../lib/api.js";
import { formatTime } from "../lib/availability.js";
import { formatMinorAmount } from "./payments.js";

const actionLabels = {
  created: "Reserva creada",
  cancelled: "Reserva cancelada",
  cancelled_by_player: "Reserva cancelada por el jugador",
  rescheduled: "Reserva reprogramada",
  internal_note_updated: "Nota interna actualizada",
  payment_recorded: "Pago registrado",
  payment_voided: "Pago anulado",
  attendance_updated: "Asistencia actualizada",
  private_access_rotated: "Enlace privado regenerado",
};
const attendanceLabels = {
  unregistered: "Sin registrar",
  attended: "Asistió",
  absent: "Ausente",
};

export function AdminHistory({ date, busy, onSelect, refreshKey }) {
  const [items, setItems] = React.useState(null);
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    let active = true;
    setItems(null);
    setError("");
    api(`/admin/history?date=${date}`)
      .then((value) => active && setItems(value))
      .catch((requestError) => active && setError(requestError.message));
    return () => {
      active = false;
    };
  }, [date, refreshKey]);
  return (
    <section className="admin-card admin-records admin-history-list">
      <div className="admin-section-heading">
        <h2>Historial del día</h2>
        <span>{items?.length || 0} eventos</span>
      </div>
      {error && (
        <div className="admin-error" role="alert">
          {error}
        </div>
      )}
      {!items && !error && (
        <div className="admin-reservation-loading" role="status">
          <LoaderCircle size={18} /> Cargando historial…
        </div>
      )}
      {items?.length === 0 && (
        <div className="admin-empty">
          <h3>Sin movimientos para esta fecha</h3>
        </div>
      )}
      {items?.map((item) => (
        <button
          key={item._id}
          className="admin-record admin-history-record"
          disabled={busy}
          onClick={() =>
            onSelect({
              court: {
                id: item.reservation.courtId,
                name: item.reservation.court,
              },
              reservation: {
                ...item.reservation,
                _id: item.reservation.id,
              },
              initialTab: "history",
              slot: {
                start: item.reservation.start,
                duration: item.reservation.duration,
                status: "reserved",
                reservationId: item.reservation.id,
              },
            })
          }
        >
          <span>
            <strong>{actionLabels[item.action] || item.action}</strong>
            <small>
              {new Date(item.at).toLocaleString("es-AR", {
                timeZone: "America/Argentina/Buenos_Aires",
              })}{" "}
              ·{" "}
              {item.actor?.email ||
                (item.actor?.type === "player" ? "Jugador" : "Reserva web")}
            </small>
            <small>
              {item.reservation.code} · {item.reservation.name} ·{" "}
              {item.reservation.court} · {formatTime(item.reservation.start)}
            </small>
            {item.details?.amountMinor && (
              <small>
                {formatMinorAmount(
                  item.details.amountMinor,
                  item.details.currency,
                )}{" "}
                ·{" "}
                {item.details.method === "cash" ? "Efectivo" : "Transferencia"}
                {item.action === "payment_voided" &&
                  " · Movimiento anulado, no devuelto"}
                {item.details.reason && ` · ${item.details.reason}`}
              </small>
            )}
            {item.action === "attendance_updated" && (
              <small>
                {attendanceLabels[item.details.before]} →{" "}
                {attendanceLabels[item.details.after]}
                {item.details.reason && ` · ${item.details.reason}`}
              </small>
            )}
          </span>
          <ChevronRight size={18} />
        </button>
      ))}
    </section>
  );
}
