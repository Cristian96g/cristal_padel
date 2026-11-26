import {
  AnimatePresence,
  Check,
  CircleAlert,
  Clock,
  React,
  motion,
  useMotionTemplate,
  useMotionValue,
} from "../vendor/runtime.js";
import {
  BOUNCE_SPRING,
  EASE_OUT,
  descriptionVariants,
  eyebrowVariants,
  headingVariants,
  maskVariants,
  prefersReducedMotion,
  staggerChildren,
} from "../lib/animation.js";
import { modalSession } from "../lib/modalSession.js";
function SpotlightCard({ className = "", children: children, deco: deco }) {
  const pointerX = useMotionValue(-300),
    pointerY = useMotionValue(-300),
    background = useMotionTemplate`radial-gradient(380px circle at ${pointerX}px ${pointerY}px, rgba(var(--cz-turq-400-c), 0.13), transparent 80%)`;
  function handleMouseMove({
    currentTarget: currentTarget,
    clientX: clientX,
    clientY: clientY,
  }) {
    const { left: u, top: f } = currentTarget.getBoundingClientRect();
    (pointerX.set(clientX - u), pointerY.set(clientY - f));
  }
  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={() => {
        (pointerX.set(-300), pointerY.set(-300));
      }}
      className={`group/spot relative flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/60 backdrop-blur-md transition-colors duration-300 hover:border-white/20 ${className}`}
    >
      {
        <motion.div
          className="pointer-events-none absolute -inset-px rounded-2xl opacity-0 transition-opacity duration-300 group-hover/spot:opacity-100"
          style={{
            background: background,
          }}
        />
      }
      {deco || null}
      {<div className="relative z-10 flex-1">{children}</div>}
    </div>
  );
}
function Button({
  children: children,
  variant = "primary",
  className = "",
  ...r
}) {
  const o =
    variant === "primary"
      ? "bg-emerald-400 text-zinc-950 font-semibold shadow-[0_0_20px_-5px_rgba(52,211,153,0.4)] hover:shadow-[0_0_32px_-2px_rgba(52,211,153,0.75)]"
      : "bg-white/5 text-white border border-white/10 hover:bg-white/10 hover:border-white/20";
  return (
    <motion.button
      {...{
        whileTap: r.disabled
          ? void 0
          : {
              scale: 0.96,
            },
        whileHover: r.disabled
          ? void 0
          : {
              y: -2,
            },
        transition: BOUNCE_SPRING,
        className: `group/btn relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-xl px-5 py-3 text-sm transition-[box-shadow,background-color,border-color] duration-300 disabled:cursor-not-allowed disabled:opacity-50 ${o} ${className}`,
        ...r,
      }}
    >
      {variant === "primary" && (
        <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/40 to-transparent transition-transform duration-700 ease-out group-hover/btn:translate-x-full" />
      )}
      {
        <span className="relative z-10 inline-flex items-center gap-2">
          {children}
        </span>
      }
    </motion.button>
  );
}
function Section({ id: id, className = "", children: children }) {
  return (
    <motion.section
      id={id}
      initial="hidden"
      whileInView="show"
      viewport={{
        once: !0,
        amount: 0.15,
      }}
      variants={staggerChildren}
      style={{
        overflowX: "clip",
      }}
      className={`scroll-mt-24 py-20 sm:py-24 ${className}`}
    >
      {children}
    </motion.section>
  );
}
function SectionHeading({ eyebrow: eyebrow, title: title, desc: desc }) {
  return (
    <motion.div variants={headingVariants} className="mb-12 max-w-2xl">
      {
        <motion.p
          variants={eyebrowVariants}
          className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.22em] text-emerald-400/90"
        >
          {
            <motion.span
              variants={{
                hidden: {
                  scale: 0,
                },
                show: {
                  scale: 1,
                  transition: {
                    type: "spring",
                    stiffness: 500,
                    damping: 18,
                  },
                },
              }}
              className="h-1.5 w-1.5 rounded-full bg-emerald-400"
            />
          }{" "}
          {eyebrow}
        </motion.p>
      }
      {
        <div
          style={{
            overflow: "hidden",
            paddingTop: ".08em",
            paddingBottom: ".14em",
            marginTop: ".55rem",
            marginBottom: "-.14em",
          }}
        >
          {
            <motion.h2
              variants={maskVariants}
              className="text-3xl font-semibold tracking-tight text-white sm:text-4xl"
            >
              {title}
            </motion.h2>
          }
        </div>
      }
      {desc && (
        <motion.p
          variants={descriptionVariants}
          className="mt-4 leading-relaxed text-zinc-400"
        >
          {desc}
        </motion.p>
      )}
    </motion.div>
  );
}
function AvailabilityDot() {
  return (
    <span className="relative flex h-2.5 w-2.5">
      {
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75 [animation-duration:1.8s]" />
      }
      {
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
      }
    </span>
  );
}
function CourtIllustration() {
  const rm = prefersReducedMotion(),
    e = {
      hidden: {
        pathLength: rm ? 1 : 0,
        opacity: rm ? 1 : 0,
      },
      visible: (t) => ({
        pathLength: 1,
        opacity: 1,
        transition: {
          pathLength: {
            delay: t[0],
            duration: t[1],
            ease: EASE_OUT,
          },
          opacity: {
            delay: t[0],
            duration: 0.3,
          },
        },
      }),
    };
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-25">
      {
        <motion.svg
          viewBox="0 0 800 400"
          className="absolute -right-20 top-10 h-[520px] w-[960px] -rotate-12 stroke-emerald-400/40"
          fill="none"
          strokeWidth="1.5"
          initial="hidden"
          animate="visible"
        >
          {
            <motion.line
              x1="400"
              y1="200"
              x2="400"
              y2="40"
              strokeWidth="2"
              variants={e}
              custom={[0, 0.7]}
            />
          }
          {
            <motion.line
              x1="400"
              y1="200"
              x2="400"
              y2="360"
              strokeWidth="2"
              variants={e}
              custom={[0, 0.7]}
            />
          }
          {
            <motion.line
              x1="210"
              y1="200"
              x2="590"
              y2="200"
              variants={e}
              custom={[0.25, 0.8]}
            />
          }
          {
            <motion.line
              x1="210"
              y1="50"
              x2="210"
              y2="350"
              variants={e}
              custom={[0.4, 0.8]}
            />
          }
          {
            <motion.line
              x1="590"
              y1="50"
              x2="590"
              y2="350"
              variants={e}
              custom={[0.4, 0.8]}
            />
          }
          {
            <motion.rect
              x="100"
              y="50"
              width="600"
              height="300"
              rx="4"
              variants={e}
              custom={[0.3, 1.3]}
            />
          }
        </motion.svg>
      }
    </div>
  );
}
function Toast({ toast: toast }) {
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          key={toast.id}
          initial={{
            opacity: 0,
            y: 40,
            scale: 0.9,
          }}
          animate={{
            opacity: 1,
            y: 0,
            scale: 1,
          }}
          exit={{
            opacity: 0,
            y: 20,
            scale: 0.94,
          }}
          transition={BOUNCE_SPRING}
          className="pointer-events-none fixed bottom-6 inset-x-0 mx-auto z-[100] flex w-[calc(100%-2rem)] max-w-sm items-start gap-3 rounded-2xl border border-emerald-400/30 bg-zinc-900/95 p-4 shadow-[0_20px_50px_rgba(0,0,0,0.8)] backdrop-blur-xl"
        >
          {
            <motion.span
              initial={{
                scale: 0,
                rotate: -45,
              }}
              animate={{
                scale: 1,
                rotate: 0,
              }}
              transition={{
                type: "spring",
                stiffness: 500,
                damping: 20,
                delay: 0.1,
              }}
              className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-400 text-zinc-950"
            >
              {toast.ok === !1
                ? React.createElement(Clock, {
                    size: 14,
                    strokeWidth: 3,
                  })
                : React.createElement(Check, {
                    size: 14,
                    strokeWidth: 3,
                  })}
            </motion.span>
          }
          {
            <div>
              {
                <p className="text-sm font-semibold text-white">
                  {toast.title}
                </p>
              }
              {<p className="mt-0.5 text-xs text-zinc-400">{toast.text}</p>}
            </div>
          }
        </motion.div>
      )}
    </AnimatePresence>
  );
}
function FormField({
  label: label,
  error: error,
  valid: valid,
  children: children,
}) {
  return (
    <label className="block">
      {
        <span className="mb-1.5 flex items-center justify-between text-xs font-medium text-zinc-400">
          {label}
          {
            <AnimatePresence>
              {valid && (
                <motion.span
                  initial={{
                    opacity: 0,
                    scale: 0.5,
                  }}
                  animate={{
                    opacity: 1,
                    scale: 1,
                  }}
                  exit={{
                    opacity: 0,
                  }}
                  className="text-emerald-400"
                >
                  {React.createElement(Check, {
                    size: 14,
                  })}
                </motion.span>
              )}
            </AnimatePresence>
          }
        </span>
      }
      {children}
      {
        <AnimatePresence>
          {error && (
            <motion.span
              initial={{
                opacity: 0,
                height: 0,
              }}
              animate={{
                opacity: 1,
                height: "auto",
                x: [0, -5, 5, -3, 0],
              }}
              exit={{
                opacity: 0,
                height: 0,
              }}
              transition={{
                duration: 0.32,
              }}
              className="mt-1.5 flex items-center gap-1 overflow-hidden text-xs text-rose-400"
            >
              {React.createElement(CircleAlert, {
                size: 12,
              })}{" "}
              {error}
            </motion.span>
          )}
        </AnimatePresence>
      }
    </label>
  );
}
const inputClassName = (e, t) =>
  `w-full rounded-xl border bg-zinc-950/70 px-4 py-3 text-sm text-white placeholder-zinc-600 outline-none transition-all duration-200 focus:border-emerald-400/50 focus:ring-2 focus:ring-emerald-400/10 ${e ? "border-rose-500/60" : t ? "border-emerald-400/40" : "border-white/10"}`;
function AnimatedCheck({ size = 16, w = 3, delay = 0 }) {
  const rm = prefersReducedMotion();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={w}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{
        display: "block",
      }}
    >
      {
        <motion.path
          d="M20 6 9 17l-5-5"
          initial={
            rm
              ? !1
              : {
                  pathLength: 0,
                  opacity: 0,
                }
          }
          animate={{
            pathLength: 1,
            opacity: 1,
          }}
          transition={{
            pathLength: {
              duration: 0.4,
              delay,
              ease: EASE_OUT,
            },
            opacity: {
              duration: 0.01,
              delay,
            },
          }}
        />
      }
    </svg>
  );
}
function AnimatedClose({ size = 42 }) {
  const rm = prefersReducedMotion(),
    m = (dl) => ({
      initial: rm
        ? !1
        : {
            pathLength: 0,
            opacity: 0,
          },
      animate: {
        pathLength: 1,
        opacity: 1,
      },
      transition: {
        pathLength: {
          duration: 0.28,
          delay: dl,
          ease: EASE_OUT,
        },
        opacity: {
          duration: 0.01,
          delay: dl,
        },
      },
    });
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{
        display: "block",
      }}
    >
      {
        <motion.path
          {...{
            d: "M18 6 6 18",
            ...m(0.25),
          }}
        />
      }
      {
        <motion.path
          {...{
            d: "m6 6 12 12",
            ...m(0.45),
          }}
        />
      }
    </svg>
  );
}
function BallDecoration({ children }) {
  const rm = prefersReducedMotion();
  return (
    <motion.span
      style={{
        display: "inline-flex",
        transformOrigin: "50% 100%",
      }}
      initial={
        rm
          ? !1
          : {
              y: -54,
              opacity: 0,
            }
      }
      animate={
        rm
          ? {}
          : {
              y: [-54, 0, -16, 0, -6, 0],
              opacity: [0, 1, 1, 1, 1, 1],
              scaleY: [1, 0.7, 1, 0.86, 1, 0.94],
            }
      }
      transition={{
        duration: 1.15,
        delay: 0.62,
        times: [0, 0.32, 0.52, 0.7, 0.84, 1],
        ease: ["easeIn", "easeOut", "easeIn", "easeOut", "easeIn"],
      }}
    >
      {children}
    </motion.span>
  );
}
function CourtFrame() {
  if (prefersReducedMotion()) return null;
  const C = "rgba(var(--cz-turq-400-c),.6)",
    ln = (st, ini, ani, dl, dur) => (
      <motion.span
        style={{
          position: "absolute",
          background: C,
          display: "block",
          ...st,
        }}
        initial={ini}
        animate={ani}
        transition={{
          duration: dur || 0.38,
          delay: dl,
          ease: EASE_OUT,
        }}
      />
    );
  return (
    <motion.div
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        borderRadius: 16,
      }}
      initial={{
        opacity: 1,
      }}
      animate={{
        opacity: [1, 1, 0],
      }}
      transition={{
        duration: 2,
        times: [0, 0.65, 1],
        ease: "linear",
      }}
    >
      {ln(
        {
          top: 0,
          left: 0,
          right: 0,
          height: 1,
          transformOrigin: "0 50%",
        },
        {
          scaleX: 0,
        },
        {
          scaleX: 1,
        },
        0.04,
      )}
      {ln(
        {
          top: 0,
          bottom: 0,
          right: 0,
          width: 1,
          transformOrigin: "50% 0",
        },
        {
          scaleY: 0,
        },
        {
          scaleY: 1,
        },
        0.32,
      )}
      {ln(
        {
          bottom: 0,
          left: 0,
          right: 0,
          height: 1,
          transformOrigin: "100% 50%",
        },
        {
          scaleX: 0,
        },
        {
          scaleX: 1,
        },
        0.6,
      )}
      {ln(
        {
          top: 0,
          bottom: 0,
          left: 0,
          width: 1,
          transformOrigin: "50% 100%",
        },
        {
          scaleY: 0,
        },
        {
          scaleY: 1,
        },
        0.88,
      )}
      {ln(
        {
          top: 0,
          bottom: 0,
          left: "50%",
          width: 1,
          transformOrigin: "50% 50%",
          opacity: 0.5,
        },
        {
          scaleY: 0,
        },
        {
          scaleY: 1,
        },
        0.3,
        0.7,
      )}
    </motion.div>
  );
}
function FlyingCard({ radius: radius }) {
  const r = React.useRef(),
    [g, sg] = React.useState(null);
  React.useLayoutEffect(() => {
    const el = r.current,
      f = modalSession.flightOrigin;
    modalSession.flightOrigin = null;
    if (!el || !f || Date.now() - f.t > 2500 || prefersReducedMotion()) return;
    const dlg = el.closest("[role=dialog]"),
      bd0 = dlg && dlg.querySelector("[data-pp-body]");
    bd0 && (bd0.scrollTop = 0);
    const b = el.getBoundingClientRect();
    if (!b.width || !f.width) return;
    sg({
      x: f.left + f.width / 2 - (b.left + b.width / 2),
      y: f.top + f.height / 2 - (b.top + b.height / 2),
      sx: f.width / b.width,
      sy: f.height / b.height,
    });
  }, []);
  const sp = {
    type: "spring",
    stiffness: 260,
    damping: 30,
  };
  return (
    <span
      ref={r}
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        borderRadius: radius || 12,
        display: "block",
      }}
    >
      {g && (
        <motion.span
          initial={{
            x: g.x,
            y: g.y,
            scaleX: g.sx,
            scaleY: g.sy,
            opacity: 1,
          }}
          animate={{
            x: 0,
            y: 0,
            scaleX: 1,
            scaleY: 1,
            opacity: 0,
            transition: {
              x: sp,
              y: sp,
              scaleX: sp,
              scaleY: sp,
              opacity: {
                duration: 0.28,
                delay: 0.24,
              },
            },
          }}
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: radius || 12,
            background: "var(--cz-turq-400)",
            display: "block",
          }}
        />
      )}
    </span>
  );
}
function AnimatedAlert({ size = 16 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{
        flexShrink: 0,
      }}
    >
      {
        <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
      }
      {<path d="M12 9v4" />}
      {<path d="M12 17h.01" />}
    </svg>
  );
}
function ConfirmationGlow() {
  const rm = prefersReducedMotion();
  return (
    <motion.div
      aria-hidden="true"
      initial={
        rm
          ? !1
          : {
              opacity: 0,
              scale: 0.6,
            }
      }
      animate={{
        opacity: 1,
        scale: 1,
      }}
      transition={{
        duration: 1.8,
        ease: EASE_OUT,
        delay: 0.2,
      }}
      style={{
        position: "absolute",
        right: "-4%",
        top: "6%",
        width: 640,
        height: 640,
        pointerEvents: "none",
      }}
    >
      {
        <motion.div
          animate={
            rm
              ? void 0
              : {
                  opacity: [0.75, 1, 0.75],
                }
          }
          transition={{
            duration: 9,
            repeat: 1 / 0,
            ease: "easeInOut",
          }}
          style={{
            width: "100%",
            height: "100%",
            borderRadius: "9999px",
            background:
              "radial-gradient(closest-side,rgba(var(--cz-blue-500-c),.55),rgba(var(--cz-blue-500-c),.18) 55%,transparent)",
            filter: "blur(14px)",
          }}
        />
      }
    </motion.div>
  );
}
export {
  SpotlightCard,
  Button,
  Section,
  SectionHeading,
  AvailabilityDot,
  CourtIllustration,
  Toast,
  FormField,
  inputClassName,
  AnimatedCheck,
  AnimatedClose,
  BallDecoration,
  CourtFrame,
  FlyingCard,
  AnimatedAlert,
  ConfirmationGlow,
};
