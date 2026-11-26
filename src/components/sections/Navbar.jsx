import {
  AnimatePresence,
  Menu,
  React,
  X,
  motion,
  useScroll,
  useSpring,
} from "../../vendor/runtime.js";
import { EASE_OUT } from "../../lib/animation.js";
import { CLUB_LOGO } from "../../config/branding.js";
import { CLUB } from "../../config/club.js";
import { Button } from "../ui.jsx";
function NavLink({ href, children }) {
  return (
    <motion.a
      href={href}
      initial="rest"
      animate="rest"
      whileHover="hover"
      whileTap={{
        scale: 0.95,
      }}
      className="relative text-sm text-zinc-400 transition-colors hover:text-white"
    >
      {children}
      {
        <motion.span
          variants={{
            rest: {
              scaleX: 0,
            },
            hover: {
              scaleX: 1,
            },
          }}
          transition={{
            duration: 0.22,
            ease: EASE_OUT,
          }}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: -4,
            height: 1,
            background: "var(--cz-turq-400)",
            transformOrigin: "left",
            display: "block",
          }}
        />
      }
    </motion.a>
  );
}
function Navbar({ onReserve: onReserve, onLookup: onLookup }) {
  const [menuOpen, setMenuOpen] = (0, React.useState)(!1),
    { scrollYProgress: scrollProgress } = useScroll(),
    smoothScrollProgress = useSpring(scrollProgress, {
      stiffness: 200,
      damping: 30,
    }),
    links = [
      ["Canchas", "#canchas"],
      ["Horarios", "#horarios"],
      ["Ubicaci\xF3n", "#ubicacion"],
      ["Contacto", "#contacto"],
    ];
  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-zinc-950/75 backdrop-blur-xl">
      {
        <motion.div
          style={{
            scaleX: smoothScrollProgress,
          }}
          className="absolute inset-x-0 bottom-0 h-[2px] origin-left bg-gradient-to-r from-emerald-400 to-teal-300"
        />
      }
      {
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          {
            <a href="#top" className="flex items-center gap-2.5 text-white">
              {
                <img
                  src={CLUB_LOGO}
                  alt=""
                  width={32}
                  height={32}
                  className="h-8 w-8 rounded-lg object-cover"
                  style={{
                    border: "1px solid rgba(var(--cz-turq-300-c),.5)",
                    boxShadow: "0 0 16px -3px rgba(var(--cz-turq-400-c),.65)",
                  }}
                />
              }
              {
                <span className="font-semibold tracking-tight">
                  {CLUB.name}
                </span>
              }
            </a>
          }
          {
            <nav className="hidden items-center gap-8 md:flex">
              {links.map(([s, i]) => (
                <NavLink key={s} href={i}>
                  {s}
                </NavLink>
              ))}
            </nav>
          }
          {
            <div className="flex items-center gap-2">
              {
                <motion.button
                  whileTap={{
                    scale: 0.94,
                  }}
                  type="button"
                  className="pc-lnk pc-hide"
                  onClick={onLookup}
                >
                  {"Consultar mi reserva"}
                </motion.button>
              }
              {React.createElement(
                Button,
                {
                  className: "!px-4 !py-2",
                  onClick: onReserve,
                },
                "Reservar Turno",
              )}
              {
                <motion.button
                  whileTap={{
                    scale: 0.86,
                  }}
                  aria-label="Menú"
                  className="rounded-lg p-2 text-zinc-300 hover:bg-white/10 md:hidden"
                  onClick={() => setMenuOpen((s) => !s)}
                >
                  {
                    <AnimatePresence mode="wait" initial={!1}>
                      {
                        <motion.span
                          key={menuOpen ? "x" : "m"}
                          initial={{
                            rotate: -80,
                            opacity: 0,
                          }}
                          animate={{
                            rotate: 0,
                            opacity: 1,
                          }}
                          exit={{
                            rotate: 80,
                            opacity: 0,
                          }}
                          transition={{
                            duration: 0.14,
                          }}
                          style={{
                            display: "inline-flex",
                          }}
                        >
                          {menuOpen
                            ? React.createElement(X, {
                                size: 20,
                              })
                            : React.createElement(Menu, {
                                size: 20,
                              })}
                        </motion.span>
                      }
                    </AnimatePresence>
                  }
                </motion.button>
              }
            </div>
          }
        </div>
      }
      {
        <AnimatePresence>
          {menuOpen && (
            <motion.nav
              initial={{
                height: 0,
                opacity: 0,
              }}
              animate={{
                height: "auto",
                opacity: 1,
              }}
              exit={{
                height: 0,
                opacity: 0,
              }}
              transition={{
                duration: 0.24,
                ease: EASE_OUT,
              }}
              className="overflow-hidden border-t border-white/10 md:hidden"
            >
              {
                <div className="flex flex-col px-5 py-3">
                  {[
                    ...links.map(([s, i], ix) => (
                      <motion.a
                        key={s}
                        href={i}
                        onClick={() => setMenuOpen(!1)}
                        initial={{
                          opacity: 0,
                          x: -12,
                        }}
                        animate={{
                          opacity: 1,
                          x: 0,
                        }}
                        transition={{
                          delay: 0.04 * ix + 0.05,
                          duration: 0.22,
                        }}
                        whileTap={{
                          scale: 0.97,
                        }}
                        className="py-3 text-zinc-300"
                      >
                        {s}
                      </motion.a>
                    )),
                    <motion.button
                      key="lk"
                      type="button"
                      initial={{
                        opacity: 0,
                        x: -12,
                      }}
                      animate={{
                        opacity: 1,
                        x: 0,
                      }}
                      transition={{
                        delay: 0.21,
                        duration: 0.22,
                      }}
                      whileTap={{
                        scale: 0.97,
                      }}
                      onClick={() => {
                        setMenuOpen(!1);
                        onLookup();
                      }}
                      className="py-3 text-left text-zinc-300"
                    >
                      {"Consultar mi reserva"}
                    </motion.button>,
                  ]}
                </div>
              }
            </motion.nav>
          )}
        </AnimatePresence>
      }
    </header>
  );
}
export { NavLink, Navbar };
