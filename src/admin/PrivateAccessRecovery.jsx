import { AnimatePresence, React, motion } from "../vendor/runtime.js";
import { EASE_OUT } from "../lib/animation.js";
import { api } from "../lib/api.js";
import {
  completeSubmission,
  privateLink,
  submissionKey,
} from "../lib/reservations.js";
import { copyAccessText } from "../lib/reservationAccess.js";
import { useReducedMotion } from "./AdminDialog.jsx";

export function PrivateAccessRecovery({
  reservation,
  csrf,
  onChanged,
  onDirtyChange,
}) {
  const reduced = useReducedMotion();
  const [confirming, setConfirming] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [feedback, setFeedback] = React.useState("");
  const [accessRevision, setAccessRevision] = React.useState(
    reservation.accessRevision || 0,
  );
  const [result, setResult] = React.useState(null);
  const linkField = React.useRef();

  React.useEffect(() => {
    onDirtyChange?.(confirming && !result);
    return () => onDirtyChange?.(false);
  }, [confirming, result, onDirtyChange]);

  async function regenerate() {
    const payload = {
      reservationId: reservation._id,
      expectedAccessRevision: accessRevision,
    };
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const response = await api(
        `/admin/reservations/${reservation._id}/private-access`,
        {
          method: "POST",
          body: { expectedAccessRevision: accessRevision },
          headers: {
            "X-CSRF-Token": csrf,
            "Idempotency-Key": submissionKey(payload),
          },
        },
      );
      completeSubmission(payload);
      const link = privateLink(response.token);
      setAccessRevision(response.accessRevision);
      setResult({ ...response, link });
      setConfirming(false);
      onChanged?.(response);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    const copied = await copyAccessText(result.link);
    setFeedback(
      copied
        ? "Enlace copiado."
        : "No se pudo copiar automáticamente. Seleccioná el enlace y copialo manualmente.",
    );
    if (!copied) {
      linkField.current?.focus();
      linkField.current?.select();
    }
  }

  return (
    <section className="admin-private-access">
      {!confirming && !result && (
        <button type="button" onClick={() => setConfirming(true)}>
          Regenerar enlace privado
        </button>
      )}
      <AnimatePresence initial={false} mode="wait">
        {confirming && !result && (
          <motion.div
            key="private-access-confirmation"
            className="admin-private-access-confirm"
            initial={reduced ? false : { opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 5 }}
            transition={{ duration: reduced ? 0 : 0.16, ease: EASE_OUT }}
          >
            <h3>Regenerar enlace privado</h3>
            <p>
              Verificá personalmente la identidad del solicitante antes de
              continuar. El nombre, el teléfono y el código de reserva no son
              prueba automática de identidad.
            </p>
            <p className="admin-private-access-warning">
              El enlace anterior dejará de funcionar de inmediato. También
              dejarán de funcionar los enlaces incluidos en comprobantes PDF
              guardados previamente.
            </p>
            {reservation.recurring && (
              <p>
                Se regenerará únicamente el acceso de esta fecha del turno
                fijo.
              </p>
            )}
            {error && (
              <div className="admin-error" role="alert">
                {error}
              </div>
            )}
            <div className="admin-private-access-actions">
              <button
                type="button"
                className="admin-primary"
                disabled={busy}
                onClick={regenerate}
              >
                {busy ? "Regenerando…" : "Confirmar regeneración"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setConfirming(false);
                  setError("");
                }}
              >
                Volver
              </button>
            </div>
          </motion.div>
        )}
        {result && (
          <motion.div
            key="private-access-result"
            className="admin-private-access-result"
            initial={reduced ? false : { opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 5 }}
            transition={{ duration: reduced ? 0 : 0.16, ease: EASE_OUT }}
          >
            <h3>Nuevo enlace privado</h3>
            <p>
              Entregalo únicamente después de verificar la identidad. El acceso
              anterior ya no es válido.
            </p>
            <label>
              Enlace de la reserva
              <textarea
                ref={linkField}
                readOnly
                value={result.link}
                onFocus={(event) => event.target.select()}
              />
            </label>
            <div className="admin-private-access-actions">
              <button
                type="button"
                className="admin-primary"
                disabled={busy}
                onClick={copyLink}
              >
                Copiar enlace
              </button>
              <button
                type="button"
                onClick={() => {
                  linkField.current?.focus();
                  linkField.current?.select();
                }}
              >
                Seleccionar enlace
              </button>
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  setFeedback("");
                  setError("");
                }}
              >
                Cerrar resultado
              </button>
            </div>
            <p className="admin-private-access-feedback" role="status">
              {feedback}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
