import { EASE_OUT, prefersReducedMotion } from "../../lib/animation.js";
import { React, motion } from "../../vendor/runtime.js";
import { createElement } from "../../lib/react.js";
import { DialogFocus } from "../Modal.jsx";
import { AnimatedCheck, FlyingCard } from "../ui.jsx";
import {
  ReservationStatus,
  ReservationSummary,
} from "../reservations/ReservationSummary.jsx";
import { ReservationAccess } from "../reservations/ReservationAccess.jsx";
import { CancellationPolicyNotice } from "../reservations/PlayerCancellation.jsx";
function BookingConfirmation({ r: reservation }) {
  const rm = prefersReducedMotion();
  return (
    <motion.div
      initial={
        rm
          ? {
              opacity: 0,
            }
          : {
              opacity: 0,
              y: 6,
            }
      }
      animate={{
        opacity: 1,
        y: 0,
      }}
      transition={{
        duration: rm ? 0.01 : 0.1,
        ease: EASE_OUT,
      }}
      className="space-y-4 text-center"
    >
      {createElement(DialogFocus, null)}
      {
        <motion.span
          aria-hidden="true"
          className="pc-big ok"
          style={{
            position: "relative",
          }}
          initial={
            rm
              ? !1
              : {
                  scale: 0.3,
                  opacity: 0,
                }
          }
          animate={{
            scale: 1,
            opacity: 1,
          }}
          transition={{
            type: "spring",
            stiffness: 300,
            damping: 16,
            delay: 0.05,
          }}
        >
          {!rm && (
            <motion.span
              initial={{
                scale: 1,
                opacity: 0.7,
              }}
              animate={{
                scale: 1.6,
                opacity: 0,
              }}
              transition={{
                duration: 0.9,
                delay: 0.3,
                ease: "easeOut",
              }}
              style={{
                position: "absolute",
                inset: -2,
                borderRadius: "9999px",
                border: "2px solid rgba(var(--cz-turq-400-c),.65)",
                pointerEvents: "none",
                display: "block",
              }}
            />
          )}
          {<AnimatedCheck size={48} w={3} delay={0.3} />}
        </motion.span>
      }
      {<div>{<ReservationStatus s="confirmed" />}</div>}
      {
        <p className="text-sm text-zinc-300">
          {
            "Reserva confirmada automáticamente. El horario ya figura ocupado en la agenda."
          }
        </p>
      }
      {
        <p className="text-left text-xs font-medium uppercase tracking-wider text-zinc-400">
          {"Resumen de tu reserva"}
        </p>
      }
      {
        <div
          style={{
            position: "relative",
            textAlign: "left",
          }}
        >
          {<ReservationSummary r={reservation} />}
          {<FlyingCard radius={14} />}
        </div>
      }
      <ReservationAccess reservation={reservation} />
      <CancellationPolicyNotice cancellation={reservation.cancellation} />
      {
        <p className="text-xs text-zinc-500">
          {
            "Confirmación automática: no se envió WhatsApp ni se realizó ningún cobro. Se abona en el club al llegar; el alquiler de paletas y la compra de pelotas también se resuelven allí."
          }
        </p>
      }
    </motion.div>
  );
}
export { BookingConfirmation };
