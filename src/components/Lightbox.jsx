import { AnimatePresence, React, X, motion } from "../vendor/runtime.js";
import { lightboxVariants, prefersReducedMotion } from "../lib/animation.js";
import { createElement } from "../lib/react.js";
import { elementRect, lightboxGeometry } from "../lib/dom.jsx";
function LightboxContent({
  e: image,
  g: origin,
  fl,
  cl: onClose,
  rm: reducedMotion,
}) {
  const closeButtonRef = React.useRef(),
    [loaded, setLoaded] = React.useState(!1),
    geometry = origin.geo;
  React.useEffect(() => {
    const b = closeButtonRef.current;
    b &&
      b.focus({
        preventScroll: !0,
      });
    const kd = (ev) => {
      ev.key === "Tab" &&
        (ev.preventDefault(),
        b &&
          b.focus({
            preventScroll: !0,
          }));
    };
    document.addEventListener("keydown", kd);
    return () => document.removeEventListener("keydown", kd);
  }, []);
  const fill = {
    position: "absolute",
    inset: 0,
    width: "100%",
    height: "100%",
  };
  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={image.title}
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
        duration: 0.25,
      }}
      onClick={onClose}
      className="fixed inset-0 z-[95] flex cursor-zoom-out items-center justify-center bg-black/85 p-4 backdrop-blur-lg"
    >
      {
        <motion.figure
          className="relative max-h-full max-w-4xl"
          onClick={(o) => o.stopPropagation()}
        >
          {
            <div
              style={{
                position: "relative",
                width: geometry.W,
                height: geometry.H,
              }}
            >
              {!reducedMotion && (
                <motion.div
                  initial={{
                    opacity: 0,
                  }}
                  animate={{
                    opacity: 1,
                    transition: {
                      delay: 0.2,
                      duration: 0.25,
                    },
                  }}
                  exit={{
                    opacity: 0,
                    transition: {
                      duration: 0.08,
                    },
                  }}
                  style={{
                    position: "absolute",
                    inset: 0,
                    borderRadius: 16,
                    boxShadow: "0 25px 50px -12px rgba(var(--cz-ink-c),.6)",
                  }}
                />
              )}
              {
                <motion.div
                  {...(reducedMotion
                    ? {
                        initial: {
                          opacity: 0,
                        },
                        animate: {
                          opacity: 1,
                        },
                        exit: {
                          opacity: 0,
                        },
                        style: {
                          position: "absolute",
                          inset: 0,
                        },
                      }
                    : {
                        variants: lightboxVariants,
                        custom: geometry,
                        initial: "from",
                        animate: "to",
                        exit: "exit",
                        style: {
                          position: "absolute",
                          inset: 0,
                          transformOrigin: "50% 50%",
                        },
                      })}
                >
                  {origin.fail ? (
                    <div
                      className="flex items-center justify-center bg-zinc-900 text-zinc-500"
                      style={{
                        width: "100%",
                        height: "100%",
                        borderRadius: 16,
                      }}
                    >
                      {"Imagen no disponible"}
                    </div>
                  ) : (
                    <React.Fragment>
                      {
                        <img
                          src={image.src}
                          alt=""
                          style={{
                            ...fill,
                            objectFit: "cover",
                          }}
                        />
                      }
                      {
                        <img
                          src={image.src.replace("w=900", "w=1600")}
                          alt={image.title}
                          onLoad={() => setLoaded(!0)}
                          style={{
                            ...fill,
                            objectFit: "contain",
                            opacity: loaded ? 1 : 0,
                            transition: "opacity .3s",
                          }}
                        />
                      }
                    </React.Fragment>
                  )}
                  {
                    <span
                      style={{
                        position: "absolute",
                        inset: 0,
                        border: "1px solid rgba(255,255,255,.1)",
                        borderRadius: 16,
                        pointerEvents: "none",
                      }}
                    />
                  }
                </motion.div>
              }
            </div>
          }
          {
            <motion.figcaption
              initial={
                reducedMotion
                  ? {
                      opacity: 0,
                    }
                  : {
                      opacity: 0,
                      y: 8,
                    }
              }
              animate={{
                opacity: 1,
                y: 0,
                transition: {
                  delay: 0.18,
                  duration: 0.25,
                },
              }}
              exit={{
                opacity: 0,
                transition: {
                  duration: 0.08,
                },
              }}
              className="mt-3 text-center text-sm font-medium text-zinc-300"
            >
              {image.title}
            </motion.figcaption>
          }
          {
            <motion.button
              ref={closeButtonRef}
              onClick={onClose}
              aria-label="Cerrar"
              initial={{
                opacity: 0,
                scale: 0.6,
              }}
              animate={{
                opacity: 1,
                scale: 1,
                transition: {
                  delay: 0.22,
                  type: "spring",
                  stiffness: 420,
                  damping: 22,
                },
              }}
              exit={{
                opacity: 0,
                scale: 0.6,
                transition: {
                  duration: 0.08,
                },
              }}
              whileHover={{
                rotate: 90,
              }}
              whileTap={{
                scale: 0.88,
              }}
              className="absolute -right-2 -top-2 rounded-full border border-white/15 bg-zinc-900 p-2 text-white hover:bg-zinc-800"
            >
              {createElement(X, {
                size: 16,
              })}
            </motion.button>
          }
        </motion.figure>
      }
    </motion.div>
  );
}
function Lightbox({ item: item, fr, onGone: onGone, onClose: onClose }) {
  const rm = prefersReducedMotion(),
    last = React.useRef(null);
  item && fr.current && (last.current = fr.current);
  const g = last.current;
  let ex = null;
  if (!item && g) {
    const T = g.el && g.el.isConnected ? elementRect(g.el) : g.T;
    ex = lightboxGeometry(T, g.ratio, g.fail);
  }
  return (
    <AnimatePresence onExitComplete={onGone} custom={ex || void 0}>
      {item && g && (
        <LightboxContent key="lb" e={item} g={g} cl={() => onClose()} rm={rm} />
      )}
    </AnimatePresence>
  );
}
export { LightboxContent, Lightbox };
