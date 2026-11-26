import { React, motion, X } from "../vendor/runtime.js";
import { EASE_OUT } from "../lib/animation.js";

export function useReducedMotion() {
  const [reduced, setReduced] = React.useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  React.useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

export function AdminDialog({ children, busy, onClose, header }) {
  const ref = React.useRef(null);
  const reduced = useReducedMotion();
  React.useEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    const overflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      if (trigger?.isConnected && !trigger.disabled) trigger.focus();
      else document.querySelector(".admin-workspace h1")?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="admin-dialog"
      aria-labelledby="admin-detail-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current && !busy) onClose();
      }}
    >
      <motion.div
        className="admin-dialog-content"
        initial={reduced ? false : { opacity: 0, x: 24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: reduced ? 0 : 0.24, ease: EASE_OUT }}
      >
        <div className="admin-dialog-heading">
          {header ? (
            <div className="admin-dialog-reservation-heading">
              <strong id="admin-detail-title">{header.title}</strong>
              <small>{header.meta}</small>
              <span
                className={`admin-badge ${header.cancelled ? "cancelled" : "reserved"}`}
              >
                {header.cancelled ? "× Cancelada" : "● Confirmada"}
              </span>
            </div>
          ) : (
            <span className="admin-eyebrow">GESTIÓN DEL TURNO</span>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Cerrar detalle"
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </motion.div>
    </dialog>
  );
}
