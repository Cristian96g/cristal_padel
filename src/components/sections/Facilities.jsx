import { useClubCourts } from '../../hooks/useReservations.js';
import { React, ZoomIn, motion } from "../../vendor/runtime.js";
import {
  captureLightboxOrigin,
  lockBodyScroll,
  unlockBodyScroll,
} from "../../lib/dom.jsx";
import { Section, SectionHeading, SpotlightCard } from "../ui.jsx";
import {
  slideLeftVariants,
  slideRightVariants,
  staggerVariants,
  tileVariants,
} from "../../lib/animation.js";
import { formatPrice } from "../../lib/availability.js";
import { GALLERY_IMAGES } from "../../config/gallery.js";
import { Lightbox } from "../Lightbox.jsx";
function Facilities() {
  const COURTS = useClubCourts();
  const [activeImage, setActiveImage] = (0, React.useState)(null),
    [failedImages, setFailedImages] = (0, React.useState)({}),
    [hiddenImageId, setHiddenImageId] = (0, React.useState)(null),
    originRef = React.useRef(null),
    openLightbox = (o, el) => {
      lockBodyScroll();
      originRef.current = captureLightboxOrigin(o, el, failedImages[o.id]);
      setHiddenImageId(o.id);
      setActiveImage(o);
    };
  return (
    (0, React.useEffect)(() => {
      if (!activeImage) return;
      const o = (n) => n.key === "Escape" && setActiveImage(null);
      return (
        document.addEventListener("keydown", o),
        () => document.removeEventListener("keydown", o)
      );
    }, [activeImage]),
    React.createElement(
      Section,
      {
        id: "canchas",
      },
      <div className="mx-auto max-w-6xl px-5">
        {React.createElement(SectionHeading, {
          eyebrow: "Canchas e instalaciones",
          title: "Dos canchas exclusivas, calidad profesional",
          desc: "Jug\xE1 sin interrupciones en canchas de cristal con iluminaci\xF3n LED y vestuarios completos.",
        })}
        {
          <motion.div
            variants={staggerVariants(0.16)}
            className="mb-8 grid gap-4 md:grid-cols-2"
          >
            {COURTS.map((o, ix) => {
              const n = o.icon;
              return (
                <motion.div
                  key={o.id}
                  variants={ix % 2 ? slideRightVariants : slideLeftVariants}
                  className="flex"
                >
                  {React.createElement(
                    SpotlightCard,
                    {
                      className: "p-6 w-full",
                    },
                    <div className="flex items-start justify-between">
                      {
                        <div className="flex items-center gap-3.5">
                          {
                            <motion.span
                              variants={{
                                hidden: {
                                  scale: 0.5,
                                  rotate: ix ? 30 : -120,
                                  opacity: 0,
                                },
                                show: {
                                  scale: 1,
                                  rotate: 0,
                                  opacity: 1,
                                  transition: {
                                    type: "spring",
                                    stiffness: 160,
                                    damping: 14,
                                    delay: 0.2,
                                  },
                                },
                              }}
                              className="flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-400"
                            >
                              {React.createElement(n, {
                                size: 22,
                              })}
                            </motion.span>
                          }
                          {
                            <div>
                              {
                                <h3 className="text-lg font-semibold text-white">
                                  {o.name}
                                </h3>
                              }
                              {
                                <p className="text-sm text-zinc-400">
                                  {o.type}
                                </p>
                              }
                            </div>
                          }
                        </div>
                      }
                      {
                        <div className="text-right">
                          {
                            <span className="text-xl font-bold text-white">
                              {formatPrice(o.price)}
                            </span>
                          }
                          {
                            <span className="block text-xs text-zinc-500">
                              {"turno de 90 min"}
                            </span>
                          }
                        </div>
                      }
                    </div>,
                  )}
                </motion.div>
              );
            })}
          </motion.div>
        }
        {
          <div className="grid auto-rows-[200px] grid-cols-2 gap-3.5 md:auto-rows-[220px] md:grid-cols-4">
            {GALLERY_IMAGES.map((o, ix) => (
              <motion.button
                key={o.id}
                variants={tileVariants}
                custom={ix}
                whileHover={{
                  y: -3,
                }}
                whileTap={{
                  scale: 0.985,
                }}
                onClick={(ev) => openLightbox(o, ev.currentTarget)}
                className={`group relative overflow-hidden rounded-2xl border border-white/10 bg-zinc-900 text-left ${o.span}`}
              >
                {failedImages[o.id] ? (
                  <div
                    style={{
                      visibility: hiddenImageId === o.id ? "hidden" : "visible",
                    }}
                    className="h-full w-full bg-gradient-to-br from-zinc-800 to-zinc-900"
                  />
                ) : (
                  <img
                    style={{
                      visibility: hiddenImageId === o.id ? "hidden" : "visible",
                    }}
                    src={o.src}
                    alt={o.title}
                    loading="lazy"
                    onError={() =>
                      setFailedImages((n) => ({
                        ...n,
                        [o.id]: !0,
                      }))
                    }
                    className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                  />
                )}
                {
                  <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/85 via-zinc-950/20 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                }
                {
                  <div className="absolute inset-x-0 bottom-0 flex translate-y-2 items-end justify-between p-4 opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
                    {
                      <p className="text-sm font-medium text-white">
                        {o.title}
                      </p>
                    }
                    {
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-md">
                        {<ZoomIn size={15} />}
                      </span>
                    }
                  </div>
                }
              </motion.button>
            ))}
          </div>
        }
      </div>,
      <Lightbox
        item={activeImage}
        fr={originRef}
        onClose={() => setActiveImage(null)}
        onGone={() => {
          setHiddenImageId(null);
          unlockBodyScroll();
          const el = originRef.current && originRef.current.el;
          el &&
            el.isConnected &&
            el.focus({
              preventScroll: !0,
            });
        }}
      />,
    )
  );
}
export { Facilities };
