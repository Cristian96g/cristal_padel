import { EASE_OUT, prefersReducedMotion } from "../../lib/animation.js";
import { Clock, React, motion } from "../../vendor/runtime.js";
import { createElement } from "../../lib/react.js";
import { DialogFocus } from "../Modal.jsx";
import { AnimatedCheck, AnimatedClose, Button } from "../ui.jsx";
import {
  ReservationStatus,
  ReservationSummary,
} from "./ReservationSummary.jsx";
import { ReservationAccess } from "./ReservationAccess.jsx";
import {
  CancellationPolicyNotice,
  PlayerCancellation,
} from "./PlayerCancellation.jsx";
function ReservationResult({
  r: reservation,
  onRetry,
  onHome,
  onRefresh,
  onReservationChange,
}) {
  const rm = prefersReducedMotion(),
    ok = reservation.status === "confirmed",
    no = reservation.status === "cancelled",
    ttl = ok
      ? "Tu reserva está confirmada"
      : no
        ? "Tu reserva fue cancelada"
        : "Tu solicitud sigue pendiente",
    MS = {
      pending:
        "Solicitud anterior pendiente: el club todavía tiene que responder. Tu horario sigue retenido mientras tanto.",
      confirmed:
        reservation.paymentStatus === "paid"
          ? "Reserva confirmada automáticamente. El pago registrado está completo."
          : reservation.paymentStatus === "partial"
            ? "Reserva confirmada automáticamente. El club registró un pago parcial; el saldo figura debajo."
            : "Reserva confirmada automáticamente. El horario figura ocupado en la agenda. El pago se realiza en el club.",
      cancelled:
        "El club no pudo confirmar este turno. El horario volvió a quedar libre: podés elegir otro.",
    };
  return (
    <motion.div
      initial={
        rm
          ? {
              opacity: 0,
            }
          : {
              opacity: 0,
              y: 12,
            }
      }
      animate={{
        opacity: 1,
        y: 0,
        transition: {
          duration: rm ? 0.01 : 0.18,
          ease: EASE_OUT,
        },
      }}
      exit={{
        opacity: 0,
        transition: {
          duration: 0.08,
        },
      }}
      className="mt-5 space-y-4 text-center"
    >
      {createElement(DialogFocus, {
        sel: "[data-pp-result]",
      })}
      {
        <motion.span
          {...{
            "aria-hidden": "true",
            className: "pc-big " + (ok ? "ok" : no ? "no" : "pen"),
            style: {
              position: "relative",
            },
            ...(ok
              ? {
                  initial: {
                    scale: 0.3,
                    opacity: 0,
                  },
                  animate: {
                    scale: 1,
                    opacity: 1,
                  },
                  transition: {
                    type: "spring",
                    stiffness: 300,
                    damping: 16,
                    delay: 0.05,
                  },
                }
              : no
                ? {
                    initial: {
                      opacity: 0,
                    },
                    animate: {
                      opacity: 1,
                      x: [0, -7, 7, -4, 0],
                    },
                    transition: {
                      duration: 0.45,
                      ease: EASE_OUT,
                    },
                  }
                : {
                    initial: {
                      opacity: 0,
                      y: 6,
                    },
                    animate: {
                      opacity: 1,
                      y: 0,
                    },
                    transition: {
                      duration: 0.32,
                      ease: EASE_OUT,
                    },
                  }),
          }}
        >
          {ok && !rm && (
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
          {ok ? (
            <AnimatedCheck size={48} w={3} delay={0.3} />
          ) : no ? (
            <AnimatedClose size={42} />
          ) : (
            createElement(Clock, {
              size: 40,
              strokeWidth: 2,
            })
          )}
        </motion.span>
      }
      {
        <h4
          tabIndex={-1}
          data-pp-result=""
          role="status"
          className="text-xl font-semibold text-white"
        >
          {ttl}
        </h4>
      }
      {
        <div className="flex flex-wrap items-center justify-center gap-2">
          {<ReservationStatus s={reservation.status} />}
        </div>
      }
      {<p className="text-sm text-zinc-300">{MS[reservation.status]}</p>}
      {no && reservation.reason && (
        <p className="pc-sum text-sm text-zinc-300">
          {<b className="text-white">{"Motivo: "}</b>}
          {reservation.reason}
        </p>
      )}
      {no && (
        <div className="flex flex-wrap justify-center gap-3">
          {createElement(
            Button,
            {
              onClick: () => onRetry(reservation),
            },
            "Elegir otro horario",
          )}
        </div>
      )}
      {
        <div className="text-left">
          {<ReservationSummary r={reservation} />}
        </div>
      }
      <ReservationAccess reservation={reservation} />
      {reservation.status !== "confirmed" && (
        <CancellationPolicyNotice cancellation={reservation.cancellation} />
      )}
      <PlayerCancellation
        reservation={reservation}
        onCancelled={onReservationChange}
      />
      {(reservation.status === "pending" || ok) && (
        <div className="flex flex-wrap justify-center gap-3">
          {reservation.status === "pending" &&
            createElement(
              Button,
              {
                variant: "ghost",
                onClick: onRefresh,
              },
              "Actualizar estado",
            )}
          {ok &&
            createElement(
              Button,
              {
                variant: "ghost",
                onClick: onHome,
              },
              "Volver al inicio",
            )}
        </div>
      )}
    </motion.div>
  );
}
export { ReservationResult };
