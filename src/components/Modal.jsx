import { AnimatePresence, React, X, motion } from "../vendor/runtime.js";
import { focusDialogTop } from "../lib/dom.jsx";
import { EASE_OUT, prefersReducedMotion } from "../lib/animation.js";
import { modalSession } from "../lib/modalSession.js";
import { createElement } from "../lib/react.js";
function DialogFocus({ sel }) {
  const r = React.useRef();
  React.useEffect(() => {
    const id = requestAnimationFrame(() => focusDialogTop(r.current, sel));
    return () => cancelAnimationFrame(id);
  }, [sel]);
  return <span ref={r} hidden={!0} />;
}
function useShortViewport() {
  const g = () =>
      Math.min(
        window.innerHeight,
        window.visualViewport ? window.visualViewport.height : 1e5,
      ) < 500,
    [s, ss] = React.useState(g);
  React.useEffect(() => {
    const f = () => ss(g());
    window.addEventListener("resize", f);
    const vv = window.visualViewport;
    vv && vv.addEventListener("resize", f);
    return () => {
      window.removeEventListener("resize", f);
      vv && vv.removeEventListener("resize", f);
    };
  }, []);
  return s;
}
function DialogContent({ onClose, title, sub, footer, tall, chip, children }) {
  const closeRef = React.useRef(onClose);
  closeRef.current = onClose;
  const ref = React.useRef(),
    rm = prefersReducedMotion(),
    sh = useShortViewport();
  React.useEffect(() => {
    const el = ref.current;
    modalSession.scrollLockCount++ === 0 &&
      ((modalSession.previousOverflow = document.body.style.overflow),
      (document.body.style.overflow = "hidden"));
    const tm = setTimeout(() => {
        if (!el) return;
        const ae = document.activeElement;
        if (ae && ae !== el && el.contains(ae)) return;
        const t = el.querySelector("[data-pp-title]") || el;
        t.focus({
          preventScroll: !0,
        });
      }, 30),
      kd = (e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          closeRef.current();
        } else if (e.key === "Tab" && el) {
          const f = [
            ...el.querySelectorAll(
              "button:not(:disabled),input,textarea,a[href]",
            ),
          ];
          if (!f.length) return;
          const a = f[0],
            z = f[f.length - 1],
            c = document.activeElement;
          if (
            e.shiftKey &&
            (c === a ||
              c === el ||
              (c && c.hasAttribute && c.hasAttribute("data-pp-title")))
          ) {
            e.preventDefault();
            z.focus();
          } else if (!e.shiftKey && c === z) {
            e.preventDefault();
            a.focus();
          }
        }
      };
    document.addEventListener("keydown", kd);
    return () => {
      clearTimeout(tm);
      document.removeEventListener("keydown", kd);
      --modalSession.scrollLockCount === 0 &&
        (document.body.style.overflow = modalSession.previousOverflow);
    };
  }, []);
  return (
    <motion.div
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      initial={{
        opacity: 0,
        y: rm ? 0 : 26,
      }}
      animate={{
        opacity: 1,
        y: 0,
        transition: rm
          ? {
              duration: 0.01,
            }
          : {
              type: "spring",
              stiffness: 420,
              damping: 34,
            },
      }}
      exit={{
        opacity: 0,
        y: rm ? 0 : 12,
        transition: {
          duration: rm ? 0.01 : 0.14,
          ease: EASE_OUT,
        },
      }}
      style={{
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        overscrollBehavior: "contain",
        outline: "none",
        boxSizing: "border-box",
        width: "100%",
        maxWidth: "min(42rem, 100%)",
        height: tall ? `min(92${VIEWPORT_UNIT}, 640px)` : void 0,
        maxHeight: `min(92${VIEWPORT_UNIT}, 100%)`,
      }}
      className="w-full max-w-2xl rounded-t-3xl border border-white/15 bg-zinc-900 shadow-2xl sm:rounded-3xl"
    >
      {
        <div
          style={{
            flexShrink: 0,
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 12,
            paddingTop: sh ? 14 : 22,
            paddingRight: "max(24px, env(safe-area-inset-right, 0px))",
            paddingBottom: sh ? 6 : 12,
            paddingLeft: "max(24px, env(safe-area-inset-left, 0px))",
          }}
        >
          {
            <div
              style={{
                minWidth: 0,
              }}
            >
              {
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    flexWrap: "wrap",
                  }}
                >
                  {
                    <h3
                      tabIndex={-1}
                      data-pp-title=""
                      className="text-xl font-semibold tracking-tight text-white"
                    >
                      {title}
                    </h3>
                  }
                  {chip && (
                    <span
                      data-pp-chip=""
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        letterSpacing: ".08em",
                        padding: "2px 8px",
                        borderRadius: 9999,
                        border: "1px solid rgba(var(--cz-blue-400-c),.65)",
                        color: "var(--cz-blue-300)",
                        background: "rgba(var(--cz-blue-500-c),.2)",
                      }}
                    >
                      {chip}
                    </span>
                  )}
                </div>
              }
              {!sh && <p className="mt-1 text-sm text-zinc-400">{sub}</p>}
            </div>
          }
          {
            <motion.button
              type="button"
              whileHover={{
                rotate: 90,
              }}
              whileTap={{
                scale: 0.85,
              }}
              transition={{
                duration: 0.18,
              }}
              onClick={onClose}
              aria-label="Cerrar"
              style={{
                flexShrink: 0,
              }}
              className="rounded-full p-2 text-zinc-400 transition hover:bg-white/10 hover:text-white"
            >
              {createElement(X, {
                size: 18,
              })}
            </motion.button>
          }
        </div>
      }
      {
        <div
          data-pp-body=""
          style={{
            flex: "1 1 auto",
            minHeight: 0,
            overflowY: "auto",
            overscrollBehavior: "contain",
            WebkitOverflowScrolling: "touch",
            paddingTop: 4,
            paddingRight: "max(24px, env(safe-area-inset-right, 0px))",
            paddingBottom: footer
              ? 20
              : "calc(24px + env(safe-area-inset-bottom, 0px))",
            paddingLeft: "max(24px, env(safe-area-inset-left, 0px))",
          }}
        >
          {children}
        </div>
      }
      {
        <AnimatePresence initial={!1}>
          {footer && (
            <motion.div
              key="ft"
              exit={{
                opacity: 0,
                transition: {
                  duration: 0.1,
                },
              }}
              data-pp-foot=""
              style={{
                flexShrink: 0,
                borderTop: "1px solid rgba(255,255,255,.1)",
                background: "rgb(var(--cz-navy-900-rgb))",
                boxShadow: "0 -14px 22px -14px rgba(var(--cz-ink-c),.55)",
                paddingTop: 12,
                paddingRight: "max(24px, env(safe-area-inset-right, 0px))",
                paddingBottom: "calc(12px + env(safe-area-inset-bottom, 0px))",
                paddingLeft: "max(24px, env(safe-area-inset-left, 0px))",
              }}
            >
              {footer}
            </motion.div>
          )}
        </AnimatePresence>
      }
    </motion.div>
  );
}
const VIEWPORT_UNIT = (() => {
  try {
    return CSS.supports("height", "1dvh") ? "dvh" : "vh";
  } catch (e) {
    return "vh";
  }
})();
function useVisualViewport() {
  const [v, sv] = React.useState(null);
  React.useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const k = window.innerHeight - vv.height > 80 && vv.scale <= 1.02;
      sv((q) =>
        k
          ? q && q.h === vv.height && q.t === vv.offsetTop
            ? q
            : {
                h: vv.height,
                t: vv.offsetTop,
              }
          : null,
      );
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    vv.addEventListener("resize", schedule);
    vv.addEventListener("scroll", schedule);
    window.addEventListener("resize", schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      vv.removeEventListener("resize", schedule);
      vv.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);
  return v;
}
const Modal = ({
  open: open,
  onClose: onClose,
  title: title,
  sub: sub,
  onExited: onExited,
  lock: lock,
  footer: footer,
  tall: tall,
  chip: chip,
  children,
}) => {
  const vv = useVisualViewport();
  return (
    <AnimatePresence onExitComplete={onExited}>
      {open && (
        <motion.div
          key="ov"
          initial={{
            opacity: 0,
          }}
          animate={{
            opacity: 1,
          }}
          exit={{
            opacity: 0,
          }}
          transition={{
            duration: prefersReducedMotion() ? 0.01 : 0.16,
          }}
          data-pp-vv={vv ? "kb" : ""}
          style={
            vv
              ? {
                  top: vv.t,
                  bottom: "auto",
                  height: vv.h,
                }
              : void 0
          }
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/75 backdrop-blur-md sm:items-center sm:p-4"
          onMouseDown={(e) =>
            e.target === e.currentTarget && !lock && onClose()
          }
        >
          {
            <DialogContent
              onClose={onClose}
              title={title}
              sub={sub}
              footer={footer}
              tall={tall}
              chip={chip}
            >
              {children}
            </DialogContent>
          }
        </motion.div>
      )}
    </AnimatePresence>
  );
};
export {
  DialogFocus,
  useShortViewport,
  DialogContent,
  VIEWPORT_UNIT,
  useVisualViewport,
  Modal,
};
