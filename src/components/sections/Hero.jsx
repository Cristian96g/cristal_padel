import { ClubDataContext } from "../../hooks/useReservations.js";
import { openingHours } from "../../lib/openingHours.js";
import {
  AnimatePresence,
  ArrowUpRight,
  Check,
  React,
  Sparkles,
  motion,
  useScroll,
  useTransform,
} from "../../vendor/runtime.js";
import {
  EASE_OUT,
  hoverAnimation,
  prefersReducedMotion,
} from "../../lib/animation.js";
import {
  AvailabilityDot,
  BallDecoration,
  Button,
  ConfirmationGlow,
  CourtFrame,
  CourtIllustration,
  SpotlightCard,
} from "../ui.jsx";
import { createElement } from "../../lib/react.js";
import { dayLabel, formatPrice, formatTime } from "../../lib/availability.js";
import { TURN_DURATION } from "../../config/club.js";
function Hero({ next: next, onQuick: onQuick, onAll: onAll }) {
  const clubData = React.useContext(ClubDataContext);
  const { scrollY: r } = useScroll(),
    o = useTransform(r, [0, 500], [0, 80]),
    rm = prefersReducedMotion();
  return (
    <section id="top" className="relative overflow-hidden">
      {
        <motion.div
          initial={
            rm
              ? !1
              : {
                  opacity: 0,
                  scale: 0.55,
                }
          }
          animate={{
            opacity: 1,
            scale: 1,
          }}
          transition={{
            duration: 1.6,
            ease: EASE_OUT,
          }}
          className="pointer-events-none absolute -top-40 left-1/4"
        >
          {
            <motion.div
              animate={
                rm
                  ? void 0
                  : {
                      scale: [1, 1.15, 1],
                      opacity: [0.15, 0.25, 0.15],
                    }
              }
              transition={{
                duration: 8,
                repeat: 1 / 0,
                ease: "easeInOut",
              }}
              className="h-[480px] w-[480px] rounded-full bg-emerald-400/20 blur-[130px]"
              style={
                rm
                  ? {
                      opacity: 0.2,
                    }
                  : void 0
              }
            />
          }
        </motion.div>
      }
      {<ConfirmationGlow />}
      {createElement(CourtIllustration, null)}
      {
        <motion.div
          variants={hoverAnimation.g}
          initial="hidden"
          animate="show"
          className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 sm:py-28 lg:grid-cols-[1.2fr_1fr]"
        >
          {
            <div>
              {
                <motion.div
                  variants={hoverAnimation.badge}
                  className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3.5 py-1.5 text-xs font-medium text-emerald-300"
                >
                  {createElement(Sparkles, {
                    size: 13,
                  })}
                  {" 2 canchas profesionales · Turnos de 90 min"}
                </motion.div>
              }
              {
                <motion.h1
                  variants={hoverAnimation.h1}
                  className="mt-6 text-4xl font-semibold leading-[1.06] tracking-tight text-white sm:text-6xl"
                >
                  {
                    <span
                      style={{
                        display: "block",
                        overflow: "hidden",
                        paddingTop: ".08em",
                        paddingBottom: ".14em",
                        marginTop: "-.08em",
                        marginBottom: "-.14em",
                      }}
                    >
                      {
                        <motion.span
                          variants={hoverAnimation.line}
                          style={{
                            display: "block",
                          }}
                        >
                          {"Tu próximo juego"}
                        </motion.span>
                      }
                    </span>
                  }
                  {
                    <span
                      style={{
                        display: "block",
                        overflow: "hidden",
                        paddingTop: ".08em",
                        paddingBottom: ".14em",
                        marginTop: "-.08em",
                        marginBottom: "-.14em",
                      }}
                    >
                      {
                        <motion.span
                          variants={hoverAnimation.line}
                          style={{
                            display: "inline-block",
                          }}
                          className="bg-gradient-to-r from-emerald-300 via-emerald-400 to-teal-200 bg-clip-text text-transparent"
                        >
                          {"empieza acá."}
                        </motion.span>
                      }
                    </span>
                  }
                </motion.h1>
              }
              {
                <motion.p
                  variants={hoverAnimation.p}
                  className="mt-6 max-w-lg text-lg leading-relaxed text-zinc-400"
                >
                  {
                    "Dos canchas de cristal con iluminación LED y techo en una de ellas. Reservá tu turno de 90 minutos en segundos."
                  }
                </motion.p>
              }
              {
                <motion.div
                  variants={hoverAnimation.st}
                  className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-zinc-500"
                >
                  {
                    <motion.span variants={hoverAnimation.si}>
                      {<b className="text-white">{"Reserva online"}</b>}
                      {" en 1 minuto"}
                    </motion.span>
                  }
                  {
                    <motion.span
                      variants={hoverAnimation.sep}
                      className="hidden h-4 w-px bg-white/10 sm:block"
                    />
                  }
                  {
                    <motion.span variants={hoverAnimation.si}>
                      {<b className="text-white">{"90 min"}</b>}
                      {" por turno"}
                    </motion.span>
                  }
                  {
                    <motion.span
                      variants={hoverAnimation.sep}
                      className="hidden h-4 w-px bg-white/10 sm:block"
                    />
                  }
                  {
                    <motion.span variants={hoverAnimation.si}>
                      {
                        <b className="text-white">
                          {openingHours(clubData?.courts)}
                        </b>
                      }
                    </motion.span>
                  }
                </motion.div>
              }
            </div>
          }
          {
            <motion.div
              style={{
                y: o,
              }}
            >
              {
                <motion.div
                  variants={
                    rm
                      ? {
                          hidden: {
                            opacity: 0,
                          },
                          show: {
                            opacity: 1,
                            transition: {
                              duration: 0.15,
                            },
                          },
                        }
                      : hoverAnimation.card
                  }
                >
                  {createElement(
                    SpotlightCard,
                    {
                      className:
                        "p-6 shadow-[0_25px_70px_-15px_rgba(0,0,0,0.8)] sm:p-7",
                      deco: <CourtFrame />,
                    },
                    <div className="flex items-center justify-between">
                      {
                        <div className="flex items-center gap-2.5 text-sm font-medium text-zinc-300">
                          {
                            <BallDecoration>
                              {createElement(AvailabilityDot, null)}
                            </BallDecoration>
                          }{" "}
                          {<span>{"Próximo turno disponible"}</span>}
                        </div>
                      }
                      {
                        <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                          {"90 MIN"}
                        </span>
                      }
                    </div>,
                    <AnimatePresence mode="wait">
                      {
                        <motion.div
                          key={
                            next
                              ? `${next.day.index}-${next.court.id}-${next.start}`
                              : "none"
                          }
                          initial={{
                            opacity: 0,
                            y: 12,
                            filter: "blur(4px)",
                          }}
                          animate={{
                            opacity: 1,
                            y: 0,
                            filter: "blur(0px)",
                          }}
                          exit={{
                            opacity: 0,
                            y: -12,
                            filter: "blur(4px)",
                          }}
                          transition={{
                            duration: 0.35,
                            ease: EASE_OUT,
                            delay: 0.3,
                          }}
                        >
                          {
                            <p className="mt-5 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                              {next
                                ? `${next.court.name} · ${dayLabel(next.day)}, ${formatTime(next.start)} hs`
                                : "Sin turnos libres"}
                            </p>
                          }
                          {
                            <p className="mt-2 text-sm text-zinc-400">
                              {next
                                ? `${next.court.type} · Hasta las ${formatTime(next.start + TURN_DURATION)} hs · ${formatPrice(next.court.price)}`
                                : "Probá seleccionando otro día en el calendario."}
                            </p>
                          }
                        </motion.div>
                      }
                    </AnimatePresence>,
                    <div className="mt-7 flex flex-col gap-3">
                      {createElement(
                        Button,
                        {
                          disabled: !next,
                          onClick: onQuick,
                          className: "w-full py-3.5 text-base",
                        },
                        createElement(Check, {
                          size: 17,
                          strokeWidth: 2.5,
                        }),
                        " Reservar este turno",
                      )}
                      {createElement(
                        Button,
                        {
                          variant: "ghost",
                          onClick: onAll,
                          className: "w-full",
                        },
                        "Ver horarios de las 2 canchas ",
                        createElement(ArrowUpRight, {
                          size: 15,
                        }),
                      )}
                      {
                        <p className="text-center text-xs text-zinc-500">
                          {"Confirmación automática · sin cobro online"}
                        </p>
                      }
                    </div>,
                  )}
                </motion.div>
              }
            </motion.div>
          }
        </motion.div>
      }
    </section>
  );
}
export { Hero };
