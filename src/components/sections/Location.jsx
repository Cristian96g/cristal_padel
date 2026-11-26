import {
  Car,
  ExternalLink,
  MapPin,
  Navigation,
  React,
  Zap,
  motion,
} from "../../vendor/runtime.js";
import { Section, SectionHeading, SpotlightCard } from "../ui.jsx";
import {
  fadeVariants,
  mapVariants,
  pinVariants,
  prefersReducedMotion,
  slideLeftVariants,
} from "../../lib/animation.js";
import { CLUB } from "../../config/club.js";
function Location() {
  return React.createElement(
    Section,
    {
      id: "ubicacion",
    },
    <div className="mx-auto max-w-6xl px-5">
      {React.createElement(SectionHeading, {
        eyebrow: "Ubicaci\xF3n",
        title: "F\xE1cil de llegar, f\xE1cil de estacionar",
      })}
      {
        <div className="grid gap-8 lg:grid-cols-2">
          {
            <motion.div variants={slideLeftVariants} className="space-y-4">
              {React.createElement(
                SpotlightCard,
                {
                  className: "p-6",
                },
                <div className="flex gap-4">
                  {
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-400">
                      {React.createElement(MapPin, {
                        size: 20,
                      })}
                    </span>
                  }
                  {
                    <div>
                      {
                        <p className="font-semibold text-white">
                          {CLUB.address}
                        </p>
                      }
                      {
                        <p className="text-sm text-zinc-400">
                          {CLUB.city}
                          {" \xB7 frente a los Bosques de Palermo"}
                        </p>
                      }
                    </div>
                  }
                </div>,
              )}
              {React.createElement(
                SpotlightCard,
                {
                  className: "p-6",
                },
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
                  {<Navigation size={15} className="text-emerald-400" />}
                  {" C\xF3mo llegar"}
                </h3>,
                <ul className="space-y-2.5 text-sm text-zinc-400">
                  {
                    <li>
                      {<b className="font-medium text-zinc-200">{"Subte:"}</b>}
                      {
                        " L\xEDnea D, estaci\xF3n Plaza Italia (12 min caminando)."
                      }
                    </li>
                  }
                  {
                    <li>
                      {
                        <b className="font-medium text-zinc-200">
                          {"Colectivos:"}
                        </b>
                      }
                      {" 10, 34, 37, 60 y 160 (parada Dorrego y Cabrera)."}
                    </li>
                  }
                  {
                    <li>
                      {<b className="font-medium text-zinc-200">{"Bici:"}</b>}
                      {" bicicletero gratuito en el ingreso."}
                    </li>
                  }
                </ul>,
              )}
              {React.createElement(
                SpotlightCard,
                {
                  className: "p-6",
                },
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
                  {React.createElement(Car, {
                    size: 15,
                    className: "text-emerald-400",
                  })}
                  {" Estacionamiento"}
                </h3>,
                <p className="text-sm text-zinc-400">
                  {
                    "Cochera privada gratuita para jugadores durante su turno de 90 minutos."
                  }
                </p>,
              )}
            </motion.div>
          }
          {
            <motion.div
              variants={prefersReducedMotion() ? fadeVariants : mapVariants}
              className="flex"
            >
              {React.createElement(
                SpotlightCard,
                {
                  className: "min-h-[400px] w-full",
                },
                <div className="absolute inset-0">
                  {
                    <svg
                      viewBox="0 0 400 420"
                      className="h-full w-full"
                      preserveAspectRatio="xMidYMid slice"
                      aria-hidden={!0}
                    >
                      {
                        <defs>
                          {
                            <pattern
                              id="blocks"
                              width="80"
                              height="70"
                              patternUnits="userSpaceOnUse"
                            >
                              {
                                <rect
                                  x="6"
                                  y="6"
                                  width="68"
                                  height="58"
                                  rx="4"
                                  fill="rgba(255,255,255,0.025)"
                                />
                              }
                            </pattern>
                          }
                          {
                            <radialGradient id="glow" cx="50%" cy="50%" r="50%">
                              {
                                <stop
                                  offset="0%"
                                  stopColor="rgba(var(--cz-turq-400-c),0.28)"
                                />
                              }
                              {
                                <stop
                                  offset="100%"
                                  stopColor="rgba(var(--cz-turq-400-c),0)"
                                />
                              }
                            </radialGradient>
                          }
                        </defs>
                      }
                      {<rect width="400" height="420" fill="url(#blocks)" />}
                      {
                        <g
                          stroke="rgba(255,255,255,0.08)"
                          strokeWidth="2"
                          fill="none"
                        >
                          {
                            <path d="M0 140 H400 M0 280 H400 M120 0 V420 M280 0 V420" />
                          }
                          {
                            <path
                              d="M0 380 L400 60"
                              strokeWidth="4"
                              stroke="rgba(255,255,255,0.12)"
                            />
                          }
                        </g>
                      }
                      {<circle cx="200" cy="210" r="120" fill="url(#glow)" />}
                    </svg>
                  }
                  {
                    <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full">
                      {
                        <motion.div
                          variants={
                            prefersReducedMotion() ? fadeVariants : pinVariants
                          }
                        >
                          {
                            <motion.div
                              animate={
                                prefersReducedMotion()
                                  ? void 0
                                  : {
                                      y: [0, -10, 0],
                                    }
                              }
                              transition={{
                                duration: 2.2,
                                repeat: 1 / 0,
                                ease: "easeInOut",
                              }}
                              className="flex flex-col items-center"
                            >
                              {
                                <span className="mb-2 whitespace-nowrap rounded-lg border border-white/15 bg-zinc-900/90 px-3 py-1.5 text-xs font-semibold text-white shadow-xl backdrop-blur">
                                  {CLUB.name}
                                </span>
                              }
                              {
                                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-400 text-zinc-950 shadow-[0_0_35px_rgba(52,211,153,0.7)]">
                                  {React.createElement(Zap, {
                                    size: 20,
                                  })}
                                </span>
                              }
                            </motion.div>
                          }
                        </motion.div>
                      }
                    </div>
                  }
                  {
                    <span className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2">
                      {
                        <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/70 [animation-duration:2s]" />
                      }
                      {
                        <span className="absolute inset-0 rounded-full bg-emerald-400" />
                      }
                    </span>
                  }
                  {
                    <div className="absolute inset-x-4 bottom-4">
                      {
                        <a
                          href={CLUB.maps}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 py-3 text-sm font-semibold text-zinc-950 transition hover:shadow-[0_0_28px_-4px_rgba(52,211,153,0.7)] active:scale-[0.97]"
                        >
                          {"Abrir en Google Maps "}
                          {<ExternalLink size={15} />}
                        </a>
                      }
                    </div>
                  }
                </div>,
              )}
            </motion.div>
          }
        </div>
      }
    </div>,
  );
}
export { Location };
