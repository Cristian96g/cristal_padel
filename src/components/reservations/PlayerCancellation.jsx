import { AnimatePresence, React, motion } from "../../vendor/runtime.js";
import { EASE_OUT, prefersReducedMotion } from "../../lib/animation.js";
import {
  cancelPrivateReservation,
  newPrivateCancellationKey,
} from "../../lib/reservations.js";
import { Button } from "../ui.jsx";
import { ReservationSummary } from "./ReservationSummary.jsx";

function contactText(contact = {}) {
  return [contact.phone, contact.email].filter(Boolean).join(" · ");
}

function CancellationPolicyNotice({ cancellation }) {
  if (!cancellation) return null;
  const contact = contactText(cancellation.contact);
  return (
    <div className="reservation-policy">
      <strong>Política de cancelación</strong>
      <p>
        {cancellation.enabled
          ? `Podés cancelar online hasta ${cancellation.minHours} horas antes del turno.`
          : "La cancelación online no está habilitada. Para cancelar, comunicate con el club."}
      </p>
      {!cancellation.enabled && contact && <p>{contact}</p>}
    </div>
  );
}

function PlayerCancellation({ reservation, onCancelled }) {
  const reduced = prefersReducedMotion();
  const [confirming, setConfirming] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const key = React.useRef("");
  const cancellation = reservation.cancellation;
  const hasPayments = (reservation.paidMinor || 0) > 0;
  const contact = contactText(cancellation?.contact);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    if (!key.current) key.current = newPrivateCancellationKey();
    try {
      const result = await cancelPrivateReservation(
        reservation.token,
        reason,
        reservation.revision,
        key.current,
      );
      onCancelled({ ...result, token: reservation.token });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  if (reservation.status !== "confirmed" || !cancellation) return null;
  return (
    <div className="reservation-cancellation">
      <CancellationPolicyNotice cancellation={cancellation} />
      {cancellation.eligible ? (
        <>
          {!confirming && (
            <Button
              type="button"
              variant="ghost"
              className="reservation-cancel-button"
              onClick={() => setConfirming(true)}
            >
              Cancelar reserva
            </Button>
          )}
          <AnimatePresence initial={false}>
            {confirming && (
              <motion.form
                className="reservation-cancel-confirmation"
                onSubmit={submit}
                initial={reduced ? false : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: reduced ? 0 : 0.18, ease: EASE_OUT }}
              >
                <h5>Confirmá la cancelación</h5>
                <ReservationSummary r={reservation} />
                <p>
                  Al cancelar, este horario se libera para otros jugadores. La
                  operación no se puede deshacer desde este enlace.
                </p>
                {reservation.recurring && (
                  <p className="reservation-cancel-warning">
                    Este es un turno fijo. Se cancelará solo esta fecha; las
                    siguientes permanecerán vigentes.
                  </p>
                )}
                {hasPayments && (
                  <p className="reservation-cancel-warning">
                    Hay pagos registrados. La cancelación no genera una
                    devolución automática; coordiná cualquier devolución con el
                    club.
                  </p>
                )}
                <label>
                  Motivo (opcional)
                  <textarea
                    maxLength="500"
                    value={reason}
                    disabled={busy}
                    onChange={(event) => {
                      setReason(event.target.value);
                      key.current = "";
                    }}
                    placeholder="Contanos brevemente el motivo"
                  />
                </label>
                {error && (
                  <p role="alert" className="reservation-cancel-error">
                    {error}
                  </p>
                )}
                <div className="reservation-cancel-actions">
                  <Button type="submit" disabled={busy}>
                    {busy ? "Cancelando…" : "Confirmar cancelación"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => {
                      setConfirming(false);
                      setError("");
                    }}
                  >
                    Volver
                  </Button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </>
      ) : (
        <p className="reservation-policy-unavailable">
          {cancellation.unavailableReason} {contact && `Comunicate: ${contact}`}
        </p>
      )}
    </div>
  );
}

export { CancellationPolicyNotice, PlayerCancellation };
