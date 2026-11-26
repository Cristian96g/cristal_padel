import { React } from "../vendor/runtime.js";
import { api } from "../lib/api.js";
import { formatTime } from "../lib/availability.js";
import { statusLabel } from "./helpers.js";
import { BlockForm } from "./BlockForm.jsx";
import { ManualReservationForm } from "./ManualReservationForm.jsx";
import { RescheduleReservationForm } from "./RescheduleReservationForm.jsx";
import { ReservationNote } from "./ReservationNote.jsx";
import { RecurringCancellation } from "./RecurringCancellation.jsx";
import { ReservationPayments } from "./ReservationPayments.jsx";
import { formatMinorAmount } from "./payments.js";
import { ReservationAttendance } from "./ReservationAttendance.jsx";
import { PrivateAccessRecovery } from "./PrivateAccessRecovery.jsx";

function reservationAlreadyStarted(reservation, agenda) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: agenda.timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(agenda.serverTime))
      .map((part) => [part.type, part.value]),
  );
  const currentDate = `${parts.year}-${parts.month}-${parts.day}`;
  const currentMinute = Number(parts.hour) * 60 + Number(parts.minute);
  return (
    reservation.date < currentDate ||
    (reservation.date === currentDate && reservation.start <= currentMinute)
  );
}

export function SlotEditor({
  selection,
  agenda,
  onAction,
  busy,
  onModeChange,
  csrf,
  onPaymentChanged,
  onReservationChanged,
  onDirtyChange,
}) {
  const { court, slot } = selection;
  const reservation =
    selection.reservation ||
    agenda.reservations.find((r) => r._id === slot.reservationId);
  const block = agenda.blocks.find((r) => r._id === slot.blockId);
  const [reason, setReason] = React.useState(""),
    [confirm, setConfirm] = React.useState(false),
    [rescheduling, setRescheduling] = React.useState(false),
    [audit, setAudit] = React.useState(null),
    [historyError, setHistoryError] = React.useState(""),
    [historyRevision, setHistoryRevision] = React.useState(0),
    [tab, setTab] = React.useState(selection.initialTab || "summary"),
    [paymentFormOpen, setPaymentFormOpen] = React.useState(false),
    [paymentSummary, setPaymentSummary] = React.useState(null),
    [noteDirty, setNoteDirty] = React.useState(false),
    [paymentDirty, setPaymentDirty] = React.useState(false),
    [attendanceDirty, setAttendanceDirty] = React.useState(false),
    [privateAccessDirty, setPrivateAccessDirty] = React.useState(false),
    [recurringDirty, setRecurringDirty] = React.useState(false);
  const mode = selection.mode || "reservation";
  const creatingBlock = !reservation && !block && mode === "block";
  const creatingReservation = !reservation && !block && mode === "reservation";
  const alreadyStarted = reservation
    ? reservationAlreadyStarted(reservation, agenda)
    : false;
  const cancellationDirty = confirm || reason !== "";
  const handleNoteDirty = React.useCallback(setNoteDirty, []);
  const handlePaymentDirty = React.useCallback(setPaymentDirty, []);
  const handleAttendanceDirty = React.useCallback(setAttendanceDirty, []);
  const handlePrivateAccessDirty = React.useCallback(setPrivateAccessDirty, []);
  const handleRecurringDirty = React.useCallback(setRecurringDirty, []);
  React.useEffect(() => {
    onDirtyChange?.(
      noteDirty ||
        paymentDirty ||
        attendanceDirty ||
        privateAccessDirty ||
        recurringDirty ||
        cancellationDirty,
    );
    return () => onDirtyChange?.(false);
  }, [
    noteDirty,
    paymentDirty,
    attendanceDirty,
    privateAccessDirty,
    recurringDirty,
    cancellationDirty,
    onDirtyChange,
  ]);
  React.useEffect(() => {
    let active = true;
    if (reservation) {
      setHistoryError("");
      api(`/admin/reservations/${reservation._id}/history`)
        .then((result) => {
          if (active) setAudit(result);
        })
        .catch((error) => {
          if (active) setHistoryError(error.message);
        });
    }
    return () => {
      active = false;
    };
  }, [reservation?._id, historyRevision]);
  if (reservation && rescheduling)
    return (
      <section className="admin-detail" aria-label="Reprogramar reserva">
        <RescheduleReservationForm
          reservation={reservation}
          agenda={agenda}
          busy={busy}
          onAction={onAction}
          onBack={() => setRescheduling(false)}
        />
      </section>
    );

  return (
    <section className="admin-detail" aria-label="Detalle del turno">
      {!reservation && (
        <div className="admin-toolbar">
          <h2 id="admin-detail-title">
            {creatingBlock || creatingReservation ? (
              creatingBlock ? (
                "Bloquear franja"
              ) : (
                "Nueva reserva manual"
              )
            ) : (
              <>
                {court.name} · {formatTime(slot.start)}
              </>
            )}
          </h2>
        </div>
      )}
      {!reservation && !creatingBlock && !creatingReservation && (
        <p>
          {reservation?.date || agenda.days[0].date} ·{" "}
          {reservation && !reservation.active
            ? "× Cancelada"
            : block && !block.active
              ? "Desbloqueado"
              : statusLabel[slot.status]}
        </p>
      )}
      {reservation ? (
        <div className="admin-reservation-detail">
          <nav
            className="admin-detail-tabs"
            role="tablist"
            aria-label="Detalle de reserva"
          >
            {[
              ["summary", "Resumen"],
              ["payments", "Pagos"],
              ["notes", "Notas"],
              ["history", "Historial"],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                aria-controls={`admin-detail-${value}`}
                onClick={() => setTab(value)}
              >
                {label}
              </button>
            ))}
          </nav>
          <section
            id="admin-detail-summary"
            role="tabpanel"
            hidden={tab !== "summary"}
            className="admin-detail-panel"
          >
            <dl className="admin-detail-customer">
              {[
                ["Jugador", reservation.name],
                ["Teléfono", reservation.phone],
                ["Referencia", reservation.code],
                ...(reservation.recurring ? [["Tipo", "Turno fijo"]] : []),
              ].map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <ReservationAttendance
              reservation={reservation}
              agenda={agenda}
              csrf={csrf}
              onDirtyChange={handleAttendanceDirty}
              onChanged={() => {
                setHistoryRevision((revision) => revision + 1);
                onReservationChanged?.();
              }}
            />
            {(() => {
              const summary = paymentSummary || {
                totalMinor: reservation.totalMinor ?? reservation.total * 100,
                paidMinor: reservation.paidMinor || 0,
                balanceMinor:
                  reservation.balanceMinor ??
                  Math.max(
                    (reservation.totalMinor ?? reservation.total * 100) -
                      (reservation.paidMinor || 0),
                    0,
                  ),
                excessMinor: reservation.excessMinor || 0,
                status: reservation.paymentStatus || "pending",
              };
              return (
                <>
                  <dl className="admin-payment-summary admin-detail-payment-summary">
                    <div>
                      <dt>Total</dt>
                      <dd>{formatMinorAmount(summary.totalMinor)}</dd>
                    </div>
                    <div>
                      <dt>Pagado</dt>
                      <dd>{formatMinorAmount(summary.paidMinor)}</dd>
                    </div>
                    <div>
                      <dt>Saldo</dt>
                      <dd>{formatMinorAmount(summary.balanceMinor)}</dd>
                    </div>
                  </dl>
                  {summary.excessMinor > 0 && (
                    <p className="admin-payment-excess">
                      Excedente a resolver:{" "}
                      {formatMinorAmount(summary.excessMinor)}
                    </p>
                  )}
                  {summary.balanceMinor > 0 && summary.excessMinor === 0 && (
                    <button
                      className="admin-primary"
                      onClick={() => {
                        setTab("payments");
                        setPaymentFormOpen(true);
                      }}
                    >
                      Registrar pago
                    </button>
                  )}
                </>
              );
            })()}
            <div className="admin-detail-actions">
              <PrivateAccessRecovery
                reservation={reservation}
                csrf={csrf}
                onDirtyChange={handlePrivateAccessDirty}
                onChanged={() => {
                  setHistoryRevision((revision) => revision + 1);
                  onReservationChanged?.();
                }}
              />
              {reservation.active && !alreadyStarted && (
                <button disabled={busy} onClick={() => setRescheduling(true)}>
                  Reprogramar
                </button>
              )}
              {reservation.active && alreadyStarted && (
                <p className="admin-detail-note">
                  Este turno ya comenzó y no se puede reprogramar.
                </p>
              )}
              {reservation.active &&
                reservation.recurring &&
                !alreadyStarted && (
                  <RecurringCancellation
                    reservation={reservation}
                    csrf={csrf}
                    busy={busy}
                    onAction={onAction}
                    onDirtyChange={handleRecurringDirty}
                  />
                )}
              {!reservation.recurring && reservation.active && !confirm && (
                <button
                  disabled={busy}
                  className="admin-danger"
                  onClick={() => setConfirm(true)}
                >
                  Cancelar reserva
                </button>
              )}
              {!reservation.recurring && reservation.active && confirm && (
                <div className="admin-cancel-confirm" role="alert">
                  <label>
                    Motivo de cancelación (opcional)
                    <input
                      maxLength="500"
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                    />
                  </label>
                  <p>
                    ¿Confirmás la cancelación? El horario quedará libre y los
                    pagos registrados se conservarán.
                  </p>
                  <button
                    className="admin-danger"
                    disabled={busy}
                    onClick={() =>
                      onAction(
                        `/admin/reservations/${reservation._id}/cancel`,
                        {
                          reason,
                        },
                      )
                    }
                  >
                    Sí, cancelar reserva
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => {
                      setConfirm(false);
                      setReason("");
                    }}
                  >
                    Volver
                  </button>
                </div>
              )}
            </div>
          </section>
          <section
            id="admin-detail-payments"
            role="tabpanel"
            hidden={tab !== "payments"}
            className="admin-detail-panel"
          >
            <ReservationPayments
              reservationId={reservation._id}
              csrf={csrf}
              formOpen={paymentFormOpen}
              onFormOpen={setPaymentFormOpen}
              onDirtyChange={handlePaymentDirty}
              onSummaryChange={setPaymentSummary}
              onChanged={() => {
                setHistoryRevision((revision) => revision + 1);
                onPaymentChanged();
              }}
            />
          </section>
          <section
            id="admin-detail-notes"
            role="tabpanel"
            hidden={tab !== "notes"}
            className="admin-detail-panel"
          >
            <ReservationNote
              reservationId={reservation._id}
              csrf={csrf}
              disabled={busy}
              onDirtyChange={handleNoteDirty}
              onHistoryChanged={() =>
                setHistoryRevision((revision) => revision + 1)
              }
            />
          </section>
          <section
            id="admin-detail-history"
            role="tabpanel"
            hidden={tab !== "history"}
            className="admin-detail-panel"
          >
            <h3>Historial de la reserva</h3>
            {historyError && <p role="alert">{historyError}</p>}
            {!audit && !historyError && (
              <p role="status">Cargando historial…</p>
            )}
            {audit?.length === 0 && <p>Sin movimientos registrados.</p>}
            {audit?.map((item) => (
              <p className="admin-audit-item" key={item._id}>
                {new Date(item.at).toLocaleString("es-AR", {
                  timeZone: "America/Argentina/Buenos_Aires",
                })}{" "}
                ·{" "}
                {item.actor.email ||
                  (item.actor.type === "player" ? "Jugador" : "Reserva web")}{" "}
                ·{" "}
                {{
                  created: "Reserva creada",
                  cancelled: "Reserva cancelada",
                  cancelled_by_player: "Reserva cancelada por el jugador",
                  rescheduled: "Reserva reprogramada",
                  internal_note_updated: "Nota interna actualizada",
                  payment_recorded: "Pago registrado",
                  payment_voided: "Pago anulado (no es una devolución)",
                  attendance_updated: "Asistencia actualizada",
                  private_access_rotated: "Enlace privado regenerado",
                }[item.action] || item.action}
                {item.details?.amountMinor &&
                  ` · ${formatMinorAmount(item.details.amountMinor, item.details.currency)}`}
                {item.details?.method === "cash" && " · Efectivo"}
                {item.details?.method === "bank_transfer" && " · Transferencia"}
                {item.details?.reason && ` · ${item.details.reason}`}
                {item.action === "attendance_updated" &&
                  ` · ${item.details.before === "unregistered" ? "Sin registrar" : item.details.before === "attended" ? "Asistió" : "Ausente"} → ${item.details.after === "unregistered" ? "Sin registrar" : item.details.after === "attended" ? "Asistió" : "Ausente"}`}
                {item.action === "rescheduled" &&
                  ` · ${item.details.before.date} ${formatTime(item.details.before.start)} → ${item.details.after.date} ${formatTime(item.details.after.start)}`}
              </p>
            ))}
          </section>
        </div>
      ) : block ? (
        <>
          <p>
            {block.reason || "Sin motivo"} · {formatTime(block.start)} a{" "}
            {formatTime(block.end)}
          </p>
          <button
            disabled={busy || !block.active}
            onClick={() => onAction(`/admin/blocks/${block._id}/unblock`, {})}
          >
            {block.active ? "Desbloquear franja" : "Franja desbloqueada"}
          </button>
        </>
      ) : (
        <>
          <label>
            Operación
            <select
              disabled={busy}
              value={mode}
              onChange={(event) => onModeChange(event.target.value)}
            >
              <option value="reservation">Reserva manual</option>
              <option value="block">Bloquear franja</option>
            </select>
          </label>
          {mode === "block" ? (
            <BlockForm
              selection={selection}
              agenda={agenda}
              busy={busy}
              onAction={onAction}
            />
          ) : (
            <ManualReservationForm
              selection={selection}
              agenda={agenda}
              busy={busy}
              onAction={onAction}
            />
          )}
        </>
      )}
    </section>
  );
}
