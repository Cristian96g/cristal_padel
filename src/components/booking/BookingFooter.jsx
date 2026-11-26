import { EASE_OUT, prefersReducedMotion } from "../../lib/animation.js";
import {
  AnimatePresence,
  ChevronRight,
  LoaderCircle,
  React,
  motion,
} from "../../vendor/runtime.js";
import { formatPrice } from "../../lib/availability.js";
import { createElement } from "../../lib/react.js";
import { Button } from "../ui.jsx";
function BookingFooter({
  step: step,
  pv: pv,
  sel: sel,
  busy: busy,
  onNext: onNext,
  onLook: onLook,
  onHome: onHome,
}) {
  const row = {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      minHeight: 52,
    },
    tr = {
      duration: 0.13,
      ease: EASE_OUT,
    },
    x = prefersReducedMotion() ? 0 : 5,
    mv = (k) => ({
      key: k,
      initial: {
        opacity: 0,
        y: x,
      },
      animate: {
        opacity: 1,
        y: 0,
      },
      exit: {
        opacity: 0,
        y: -x,
        transition: {
          duration: 0.05,
        },
      },
      transition: tr,
      style: row,
    });
  return (
    <AnimatePresence mode="wait" initial={!1}>
      {step === "select" ? (
        <motion.div {...mv("s")}>
          {
            <div
              style={{
                minWidth: 0,
                flex: "1 1 auto",
              }}
            >
              {
                <AnimatePresence mode="wait" initial={!1}>
                  {pv ? (
                    <motion.div
                      key={pv.court + pv.time}
                      initial={{
                        opacity: 0,
                        y: x + 2,
                      }}
                      animate={{
                        opacity: 1,
                        y: 0,
                      }}
                      exit={{
                        opacity: 0,
                        y: -x,
                        transition: {
                          duration: 0.08,
                        },
                      }}
                      transition={tr}
                    >
                      {
                        <p
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            color: "#fff",
                            lineHeight: 1.25,
                            overflowWrap: "anywhere",
                          }}
                        >
                          {pv.court + " · " + pv.time}
                        </p>
                      }
                      {
                        <p
                          style={{
                            fontSize: 15,
                            fontWeight: 600,
                            color: "var(--cz-turq-300)",
                            marginTop: 2,
                          }}
                        >
                          {formatPrice(pv.total)}
                        </p>
                      }
                    </motion.div>
                  ) : (
                    <motion.p
                      key="hint"
                      initial={{
                        opacity: 0,
                      }}
                      animate={{
                        opacity: 1,
                      }}
                      exit={{
                        opacity: 0,
                        transition: {
                          duration: 0.08,
                        },
                      }}
                      transition={tr}
                      style={{
                        fontSize: 14,
                        color: "var(--cz-slate-400)",
                      }}
                    >
                      {"Elegí un horario para continuar"}
                    </motion.p>
                  )}
                </AnimatePresence>
              }
            </div>
          }
          {createElement(
            Button,
            {
              type: "button",
              disabled: !sel,
              onClick: onNext,
              style: {
                flexShrink: 0,
              },
            },
            "Continuar ",
            createElement(ChevronRight, {
              size: 16,
            }),
          )}
        </motion.div>
      ) : step === "form" ? (
        <motion.div {...mv("f")}>
          {
            <div
              style={{
                minWidth: 0,
              }}
            >
              {
                <p
                  style={{
                    fontSize: 12,
                    color: "var(--cz-slate-400)",
                  }}
                >
                  {"Total"}
                </p>
              }
              {
                <p
                  style={{
                    fontSize: 20,
                    fontWeight: 600,
                    color: "#fff",
                    lineHeight: 1.15,
                  }}
                >
                  {pv ? formatPrice(pv.total) : ""}
                </p>
              }
            </div>
          }
          {createElement(
            Button,
            {
              type: "submit",
              form: "pp-book-form",
              disabled: busy,
              "aria-busy": busy ? "true" : "false",
              style: {
                flexShrink: 0,
              },
            },
            busy ? (
              <React.Fragment>
                {<LoaderCircle size={16} className="animate-spin" />}
                {" Confirmando…"}
              </React.Fragment>
            ) : (
              "Confirmar turno"
            ),
          )}
        </motion.div>
      ) : (
        <motion.div
          {...{
            ...mv("d"),
            style: {
              ...row,
              gap: 10,
              flexWrap: "wrap",
            },
          }}
        >
          {createElement(
            Button,
            {
              type: "button",
              onClick: onLook,
              style: {
                flex: "1 1 8rem",
              },
            },
            "Ver mi reserva",
          )}
          {createElement(
            Button,
            {
              type: "button",
              variant: "ghost",
              onClick: onHome,
              style: {
                flex: "1 1 8rem",
              },
            },
            "Volver al inicio",
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
export { BookingFooter };
