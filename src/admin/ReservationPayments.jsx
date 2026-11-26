import { React, motion } from "../vendor/runtime.js";
import { api } from "../lib/api.js";
import { EASE_OUT } from "../lib/animation.js";
import { completeSubmission, submissionKey } from "../lib/reservations.js";
import { useReducedMotion } from "./AdminDialog.jsx";
import { formatMinorAmount, parseMinorAmount } from "./payments.js";

export { formatMinorAmount } from "./payments.js";

const paymentLabels = {
  pending: "Pendiente",
  partial: "Pago parcial",
  paid: "Pagado",
};
const methodLabels = {
  cash: "Efectivo",
  bank_transfer: "Transferencia verificada",
};

export function ReservationPayments({
  reservationId,
  csrf,
  onChanged,
  formOpen,
  onFormOpen,
  onDirtyChange,
  onSummaryChange,
}) {
  const [data, setData] = React.useState(null);
  const [amount, setAmount] = React.useState("");
  const [method, setMethod] = React.useState("cash");
  const [transferVerified, setTransferVerified] = React.useState(false);
  const [voiding, setVoiding] = React.useState(null);
  const [voidReason, setVoidReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [success, setSuccess] = React.useState("");
  const reduced = useReducedMotion();
  const dirty =
    amount !== "" ||
    method !== "cash" ||
    transferVerified ||
    !!voiding ||
    voidReason !== "";

  React.useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);

  React.useEffect(() => {
    if (data?.summary) onSummaryChange?.(data.summary);
  }, [data?.summary, onSummaryChange]);

  const load = React.useCallback(
    async (preserveError = false) => {
      if (!preserveError) setError("");
      try {
        setData(await api(`/admin/reservations/${reservationId}/payments`));
      } catch (requestError) {
        setError(requestError.message);
      }
    },
    [reservationId],
  );

  React.useEffect(() => {
    let active = true;
    api(`/admin/reservations/${reservationId}/payments`)
      .then((result) => active && setData(result))
      .catch((requestError) => active && setError(requestError.message));
    return () => {
      active = false;
    };
  }, [reservationId]);

  async function savePayment(event) {
    event.preventDefault();
    const amountMinor = parseMinorAmount(amount);
    if (!amountMinor) {
      setError("Ingresá un importe válido mayor que cero.");
      return;
    }
    const body = {
      amountMinor,
      method,
      expectedRevision: data.summary.revision,
    };
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const result = await api(
        `/admin/reservations/${reservationId}/payments`,
        {
          method: "POST",
          body,
          headers: {
            "X-CSRF-Token": csrf,
            "Idempotency-Key": submissionKey(body),
          },
        },
      );
      completeSubmission(body);
      setData(result);
      setAmount("");
      setMethod("cash");
      setTransferVerified(false);
      onFormOpen(false);
      setSuccess("Pago registrado correctamente.");
      onChanged();
    } catch (requestError) {
      setError(requestError.message);
      if (requestError.status === 409) await load(true);
    } finally {
      setBusy(false);
    }
  }

  async function voidMovement(movement) {
    const body = {
      reason: voidReason,
      expectedRevision: data.summary.revision,
      expectedMovementRevision: movement.revision,
    };
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const result = await api(
        `/admin/reservations/${reservationId}/payments/${movement.id}/void`,
        {
          method: "POST",
          body,
          headers: {
            "X-CSRF-Token": csrf,
            "Idempotency-Key": submissionKey(body),
          },
        },
      );
      completeSubmission(body);
      setData(result);
      setVoiding(null);
      setVoidReason("");
      setSuccess("Movimiento anulado. El registro original se conserva.");
      onChanged();
    } catch (requestError) {
      setError(requestError.message);
      if (requestError.status === 409) await load(true);
    } finally {
      setBusy(false);
    }
  }

  if (!data && !error) return <p role="status">Cargando estado de pagos…</p>;

  const summary = data?.summary;
  const amountMinor = parseMinorAmount(amount);
  const invalidAmount =
    amount && (!amountMinor || amountMinor > summary?.balanceMinor);
  return (
    <section className="admin-payments" aria-labelledby="payment-title">
      <div className="admin-section-heading">
        <h3 id="payment-title">Pagos presenciales</h3>
        {summary && (
          <span className={`admin-badge payment-${summary.status}`}>
            {paymentLabels[summary.status]}
          </span>
        )}
      </div>
      {error && (
        <div className="admin-error" role="alert">
          {error}
        </div>
      )}
      {success && (
        <div className="admin-success" role="status">
          {success}
        </div>
      )}
      {summary && (
        <>
          <dl className="admin-payment-summary">
            <div>
              <dt>Total</dt>
              <dd>{formatMinorAmount(summary.totalMinor)}</dd>
            </div>
            <div>
              <dt>Pagado</dt>
              <dd>{formatMinorAmount(summary.paidMinor)}</dd>
            </div>
            <div>
              <dt>Saldo pendiente</dt>
              <dd>{formatMinorAmount(summary.balanceMinor)}</dd>
            </div>
          </dl>
          {summary.excessMinor > 0 && (
            <p className="admin-payment-excess" role="alert">
              Excedente a resolver manualmente:{" "}
              {formatMinorAmount(summary.excessMinor)}. No se registró ninguna
              devolución automática.
            </p>
          )}
          {summary.balanceMinor > 0 &&
            summary.excessMinor === 0 &&
            !formOpen && (
              <button
                type="button"
                className="admin-primary admin-payment-open-form"
                onClick={() => onFormOpen(true)}
              >
                Registrar pago
              </button>
            )}
          {summary.balanceMinor > 0 &&
            summary.excessMinor === 0 &&
            formOpen && (
              <form className="admin-payment-form" onSubmit={savePayment}>
                <label>
                  Importe
                  <input
                    required
                    inputMode="decimal"
                    placeholder="0"
                    value={amount}
                    disabled={busy}
                    onChange={(event) => setAmount(event.target.value)}
                    aria-invalid={!!invalidAmount}
                  />
                </label>
                <label>
                  Método
                  <select
                    value={method}
                    disabled={busy}
                    onChange={(event) => {
                      setMethod(event.target.value);
                      setTransferVerified(false);
                    }}
                  >
                    <option value="cash">Efectivo</option>
                    <option value="bank_transfer">Transferencia</option>
                  </select>
                </label>
                {method === "bank_transfer" && (
                  <label className="admin-payment-verification">
                    <input
                      type="checkbox"
                      checked={transferVerified}
                      disabled={busy}
                      onChange={(event) =>
                        setTransferVerified(event.target.checked)
                      }
                    />
                    Verifiqué la transferencia antes de registrarla
                  </label>
                )}
                {invalidAmount && (
                  <p className="admin-detail-note">
                    El importe debe ser válido y no superar el saldo pendiente.
                  </p>
                )}
                <button
                  className="admin-primary"
                  disabled={
                    busy ||
                    !amountMinor ||
                    amountMinor > summary.balanceMinor ||
                    (method === "bank_transfer" && !transferVerified)
                  }
                >
                  {busy ? "Registrando…" : "Registrar pago"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    onFormOpen(false);
                    setAmount("");
                    setMethod("cash");
                    setTransferVerified(false);
                  }}
                >
                  Cancelar
                </button>
              </form>
            )}
          <h3>Movimientos</h3>
          {!data.movements.length && <p>Sin pagos registrados.</p>}
          <div className="admin-payment-movements">
            {data.movements.map((movement) => (
              <motion.article
                key={movement.id}
                className={`admin-payment-movement ${movement.status}`}
                initial={reduced ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduced ? 0 : 0.16, ease: EASE_OUT }}
              >
                <div>
                  <strong>
                    {formatMinorAmount(movement.amountMinor, movement.currency)}
                  </strong>
                  <span>
                    {methodLabels[movement.method] || movement.method}
                  </span>
                  <small>
                    {new Date(movement.createdAt).toLocaleString("es-AR", {
                      timeZone: "America/Argentina/Buenos_Aires",
                    })}{" "}
                    · {movement.createdBy?.email || "Administrador"}
                  </small>
                  {movement.status === "voided" && (
                    <small>
                      Anulado: {movement.voidReason} ·{" "}
                      {movement.voidedBy?.email || "Administrador"}
                    </small>
                  )}
                </div>
                {movement.status === "confirmed" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setVoiding(movement.id);
                      setVoidReason("");
                    }}
                  >
                    Anular
                  </button>
                )}
                {voiding === movement.id && (
                  <div className="admin-payment-void">
                    <label>
                      Motivo de la anulación
                      <input
                        required
                        maxLength="500"
                        value={voidReason}
                        disabled={busy}
                        onChange={(event) => setVoidReason(event.target.value)}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setVoiding(null)}
                      disabled={busy}
                    >
                      Volver
                    </button>
                    <button
                      type="button"
                      className="admin-danger"
                      disabled={busy || !voidReason.trim()}
                      onClick={() => voidMovement(movement)}
                    >
                      Confirmar anulación
                    </button>
                  </div>
                )}
              </motion.article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
