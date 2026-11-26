import { EASE_OUT, prefersReducedMotion } from "../../lib/animation.js";
import { React, motion } from "../../vendor/runtime.js";
import { AnimatedAlert } from "../ui.jsx";
import { formatTime } from "../../lib/availability.js";
import { TURN_DURATION } from "../../config/club.js";
function BookingConflict({ cf: cf, onPick: onPick }) {
  const rm = prefersReducedMotion();
  return (
    <motion.div
      role="alert"
      data-pp-conflict=""
      initial={{
        opacity: 0,
        y: rm ? 0 : -8,
      }}
      animate={{
        opacity: 1,
        y: 0,
        x: rm ? 0 : [0, -6, 6, -3, 0],
      }}
      transition={{
        duration: 0.35,
        ease: EASE_OUT,
      }}
      style={{
        borderRadius: 12,
        border: "1px solid rgba(251,113,133,.5)",
        background: "rgba(244,63,94,.1)",
        padding: "12px 14px",
        marginBottom: 14,
      }}
    >
      {
        <p
          style={{
            display: "flex",
            gap: 8,
            alignItems: "center",
            fontWeight: 600,
            color: "#fda4af",
            fontSize: 14,
          }}
        >
          {<AnimatedAlert />}
          {"Ese horario ya no está libre"}
        </p>
      }
      {
        <p
          className="text-sm text-zinc-300"
          style={{
            marginTop: 6,
          }}
        >
          {cf.court +
            " · " +
            cf.time +
            " se ocupó antes de que confirmaras: otra reserva o un bloqueo lo ocupó. No se guardó nada y tus datos siguen cargados."}
        </p>
      }
      {cf.alts.length ? (
        <div>
          {
            <p
              className="text-xs font-medium uppercase tracking-wider text-zinc-400"
              style={{
                margin: "10px 0 6px",
              }}
            >
              {"Otros turnos libres"}
            </p>
          }
          {
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              {cf.alts.map((q) => (
                <motion.button
                  key={q.courtId + "-" + q.start}
                  type="button"
                  data-pp-alt=""
                  whileTap={{
                    scale: 0.95,
                  }}
                  onClick={() => onPick(q.courtId, q.start)}
                  className="rounded-full border border-emerald-400/40 bg-emerald-400/10 px-3 py-1.5 text-xs font-medium text-emerald-300"
                >
                  {q.court +
                    " · " +
                    formatTime(q.start) +
                    " – " +
                    formatTime(q.start + TURN_DURATION)}
                </motion.button>
              ))}
            </div>
          }
        </div>
      ) : (
        <p
          className="text-sm text-zinc-300"
          style={{
            marginTop: 6,
          }}
        >
          {"No quedan más turnos libres este día: probá con otra fecha."}
        </p>
      )}
    </motion.div>
  );
}
export { BookingConflict };
