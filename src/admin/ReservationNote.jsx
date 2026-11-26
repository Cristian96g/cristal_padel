import { AnimatePresence, React, motion } from "../vendor/runtime.js";
import { api } from "../lib/api.js";
import { EASE_OUT } from "../lib/animation.js";
import { useReducedMotion } from "./AdminDialog.jsx";

function updateLabel(note) {
  if (!note.updatedAt || !note.updatedBy?.email) return "Todavía sin nota";
  return `${new Date(note.updatedAt).toLocaleString("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
  })} · ${note.updatedBy.email}`;
}

export function ReservationNote({
  reservationId,
  csrf,
  disabled,
  onHistoryChanged,
  onDirtyChange,
}) {
  const [note, setNote] = React.useState(null);
  const [text, setText] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");
  const [success, setSuccess] = React.useState("");
  const [conflict, setConflict] = React.useState(null);
  const request = React.useRef(0);
  const reduced = useReducedMotion();
  const dirty = !!note && text !== note.text;

  React.useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);

  const load = React.useCallback(async () => {
    const current = ++request.current;
    setLoading(true);
    setError("");
    try {
      const result = await api(`/admin/reservations/${reservationId}/note`);
      if (current !== request.current) return;
      setNote(result);
      setText(result.text);
      setConflict(null);
    } catch (loadError) {
      if (current === request.current) setError(loadError.message);
    } finally {
      if (current === request.current) setLoading(false);
    }
  }, [reservationId]);

  React.useEffect(() => {
    load();
    return () => {
      request.current++;
    };
  }, [load]);

  async function save() {
    if (!note || saving || text.length > 1000) return;
    setSaving(true);
    setError("");
    setSuccess("");
    setConflict(null);
    try {
      const result = await api(`/admin/reservations/${reservationId}/note`, {
        method: "PUT",
        headers: { "X-CSRF-Token": csrf },
        body: { text, expectedRevision: note.revision },
      });
      setNote(result);
      setText(result.text);
      setSuccess(result.text ? "Nota guardada." : "Nota eliminada.");
      onHistoryChanged();
    } catch (saveError) {
      setError(saveError.message);
      if (saveError.status === 409 && saveError.details?.current)
        setConflict(saveError.details.current);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="admin-note" aria-labelledby="admin-note-title">
      <div className="admin-note-heading">
        <div>
          <h3 id="admin-note-title">Nota interna</h3>
          <small>Visible únicamente para administradores</small>
        </div>
        {note && <small>{updateLabel(note)}</small>}
      </div>
      {loading ? (
        <p role="status">Cargando nota…</p>
      ) : !note ? (
        <div>
          <p role="alert">{error || "No se pudo cargar la nota."}</p>
          <button type="button" onClick={load}>
            Reintentar
          </button>
        </div>
      ) : (
        <>
          <textarea
            rows="5"
            maxLength="1000"
            disabled={disabled || saving}
            value={text}
            aria-describedby="admin-note-count"
            placeholder="Información útil para el equipo del club"
            onChange={(event) => {
              setText(event.target.value);
              setSuccess("");
            }}
          />
          <div className="admin-note-footer">
            <small id="admin-note-count">{text.length}/1000 caracteres</small>
            <button
              type="button"
              className="admin-primary"
              disabled={disabled || saving || text === note.text}
              onClick={save}
            >
              {saving ? "Guardando…" : "Guardar nota"}
            </button>
          </div>
          <AnimatePresence>
            {(error || success) && (
              <motion.div
                className={error ? "admin-note-error" : "admin-note-success"}
                role={error ? "alert" : "status"}
                initial={reduced ? false : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: reduced ? 0 : 0.16, ease: EASE_OUT }}
              >
                {error || success}
              </motion.div>
            )}
          </AnimatePresence>
          {conflict && (
            <div className="admin-note-conflict" role="alert">
              <strong>Versión guardada por otra persona</strong>
              <p>{conflict.text || "La nota guardada está vacía."}</p>
              <small>{updateLabel(conflict)}</small>
              <div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setNote(conflict);
                    setText(conflict.text);
                    setConflict(null);
                    setError("");
                  }}
                >
                  Usar versión guardada
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setNote(conflict);
                    setConflict(null);
                    setError("");
                    setSuccess(
                      "Tu borrador se conserva. Revisalo antes de volver a guardar.",
                    );
                  }}
                >
                  Mantener mi borrador
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
