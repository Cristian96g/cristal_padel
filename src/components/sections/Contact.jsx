import { useTimeouts } from "../../hooks/useTimeouts.js";
import {
  AnimatePresence,
  ChevronRight,
  Instagram,
  LoaderCircle,
  Mail,
  MessageCircle,
  Phone,
  React,
  Send,
  motion,
} from "../../vendor/runtime.js";
import { CLUB } from "../../config/club.js";
import {
  AnimatedCheck,
  Button,
  FormField,
  Section,
  SectionHeading,
  SpotlightCard,
  inputClassName,
} from "../ui.jsx";
import {
  SPRING,
  slideRightVariants,
  slideUpVariants,
  staggerVariants,
} from "../../lib/animation.js";
function Contact({ onSent: onSent }) {
  const scheduleTimeout = useTimeouts();
  const [form, setForm] = (0, React.useState)({
      name: "",
      email: "",
      msg: "",
    }),
    [touched, setTouched] = (0, React.useState)({}),
    [status, setStatus] = (0, React.useState)("idle"),
    errors = {
      name: form.name.trim().length < 2 ? "Contanos c\xF3mo te llam\xE1s" : "",
      email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email)
        ? ""
        : "Ingres\xE1 un email v\xE1lido",
      msg:
        form.msg.trim().length < 10 ? "Escrib\xED al menos 10 caracteres" : "",
    },
    isValid = !errors.name && !errors.email && !errors.msg,
    changeField = (m) => (x) =>
      setForm({
        ...form,
        [m]: x.target.value,
      }),
    blurField = (m) => () =>
      setTouched((x) => ({
        ...x,
        [m]: !0,
      })),
    c = (m) => {
      (m.preventDefault(),
        setTouched({
          name: !0,
          email: !0,
          msg: !0,
        }),
        isValid &&
          (setStatus("loading"),
          scheduleTimeout(() => {
            (setStatus("done"), onSent());
          }, 1200)));
    },
    p = [
      {
        icon: MessageCircle,
        label: "WhatsApp",
        sub: "Reservas y consultas al instante",
        href: `https://wa.me/${CLUB.whatsapp}`,
      },
      {
        icon: Instagram,
        label: "Instagram",
        sub: CLUB.instagram,
        href: "https://instagram.com",
      },
      {
        icon: Phone,
        label: "Llamar",
        sub: CLUB.phone,
        href: `tel:+${CLUB.whatsapp}`,
      },
    ];
  return React.createElement(
    Section,
    {
      id: "contacto",
      className: "border-t border-white/5 bg-zinc-900/20",
    },
    <div className="mx-auto max-w-6xl px-5">
      {React.createElement(SectionHeading, {
        eyebrow: "Contacto",
        title: "\xBFTorneos, clases o turnos fijos?",
        desc: "Escribinos para reservar un abono semanal, coordinar clases o consultar disponibilidad.",
      })}
      {
        <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr]">
          {
            <motion.div variants={slideUpVariants}>
              {React.createElement(
                SpotlightCard,
                {
                  className: "p-6 sm:p-8",
                },
                <AnimatePresence mode="wait">
                  {status === "done" ? (
                    <motion.div
                      key="done"
                      initial={{
                        opacity: 0,
                        scale: 0.96,
                      }}
                      animate={{
                        opacity: 1,
                        scale: 1,
                      }}
                      className="flex min-h-[320px] flex-col items-center justify-center text-center"
                    >
                      {
                        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-400 text-zinc-950">
                          {<AnimatedCheck size={26} w={3} delay={0.15} />}
                        </span>
                      }
                      {
                        <p className="mt-5 text-lg font-semibold text-white">
                          {"\xA1Mensaje enviado!"}
                        </p>
                      }
                      {
                        <p className="mt-1 text-sm text-zinc-400">
                          {"Gracias "}
                          {form.name.trim().split(" ")[0]}
                          {", te escribimos a "}
                          {form.email}
                          {"."}
                        </p>
                      }
                      {React.createElement(
                        Button,
                        {
                          variant: "ghost",
                          className: "mt-6",
                          onClick: () => {
                            (setStatus("idle"),
                              setForm({
                                name: "",
                                email: "",
                                msg: "",
                              }),
                              setTouched({}));
                          },
                        },
                        "Enviar otro mensaje",
                      )}
                    </motion.div>
                  ) : (
                    <motion.form
                      key="form"
                      onSubmit={c}
                      noValidate={!0}
                      exit={{
                        opacity: 0,
                      }}
                      className="space-y-5"
                    >
                      {
                        <div className="grid gap-5 sm:grid-cols-2">
                          {
                            <FormField
                              label="Nombre"
                              error={touched.name && errors.name}
                              valid={touched.name && !errors.name}
                            >
                              {
                                <input
                                  className={inputClassName(
                                    touched.name && errors.name,
                                    touched.name && !errors.name,
                                  )}
                                  placeholder="Tu nombre"
                                  value={form.name}
                                  onChange={changeField("name")}
                                  onBlur={blurField("name")}
                                />
                              }
                            </FormField>
                          }
                          {
                            <FormField
                              label="Email"
                              error={touched.email && errors.email}
                              valid={touched.email && !errors.email}
                            >
                              {
                                <input
                                  type="email"
                                  className={inputClassName(
                                    touched.email && errors.email,
                                    touched.email && !errors.email,
                                  )}
                                  placeholder="vos@correo.com"
                                  value={form.email}
                                  onChange={changeField("email")}
                                  onBlur={blurField("email")}
                                />
                              }
                            </FormField>
                          }
                        </div>
                      }
                      {
                        <FormField
                          label="Mensaje"
                          error={touched.msg && errors.msg}
                          valid={touched.msg && !errors.msg}
                        >
                          {
                            <textarea
                              rows={5}
                              className={`${inputClassName(touched.msg && errors.msg, touched.msg && !errors.msg)} resize-none`}
                              placeholder="¿En qué podemos ayudarte?"
                              value={form.msg}
                              onChange={changeField("msg")}
                              onBlur={blurField("msg")}
                            />
                          }
                        </FormField>
                      }
                      {React.createElement(
                        Button,
                        {
                          type: "submit",
                          className: "w-full sm:w-auto",
                          disabled: status === "loading",
                        },
                        status === "loading" ? (
                          <React.Fragment>
                            {
                              <LoaderCircle
                                size={16}
                                className="animate-spin"
                              />
                            }
                            {" Enviando\u2026"}
                          </React.Fragment>
                        ) : (
                          <React.Fragment>
                            {<Send size={15} />}
                            {" Enviar mensaje"}
                          </React.Fragment>
                        ),
                      )}
                    </motion.form>
                  )}
                </AnimatePresence>,
              )}
            </motion.div>
          }
          {
            <motion.div
              variants={staggerVariants(0.1, 0.2)}
              className="space-y-3"
            >
              {p.map(({ icon: icon, label: label, sub: sub, href: href }) => (
                <motion.a
                  key={label}
                  variants={slideRightVariants}
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  whileHover={{
                    x: 5,
                  }}
                  whileTap={{
                    scale: 0.98,
                  }}
                  transition={SPRING}
                  className="group flex items-center gap-4 rounded-2xl border border-white/10 bg-zinc-900/60 p-5 backdrop-blur-md transition-colors hover:border-emerald-400/30"
                >
                  {
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-emerald-400">
                      {React.createElement(icon, {
                        size: 19,
                      })}
                    </span>
                  }
                  {
                    <span className="flex-1">
                      {
                        <span className="block font-semibold text-white">
                          {label}
                        </span>
                      }
                      {<span className="text-sm text-zinc-400">{sub}</span>}
                    </span>
                  }
                  {React.createElement(ChevronRight, {
                    size: 18,
                    className:
                      "text-zinc-600 transition-transform group-hover:translate-x-1 group-hover:text-emerald-400",
                  })}
                </motion.a>
              ))}
              {
                <p className="flex items-center gap-2 px-1 pt-2 text-sm text-zinc-500">
                  {<Mail size={14} className="text-emerald-400" />} {CLUB.email}
                </p>
              }
            </motion.div>
          }
        </div>
      }
    </div>,
  );
}
export { Contact };
