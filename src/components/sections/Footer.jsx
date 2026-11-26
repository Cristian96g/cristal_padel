import { CLUB_LOGO } from "../../config/branding.js";
import { CLUB } from "../../config/club.js";
import { React, motion } from "../../vendor/runtime.js";
function Footer({ onLookup: onLookup, onClub: onClub }) {
  return (
    <footer className="border-t border-white/10 py-10">
      {
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-5 px-5 text-sm text-zinc-500 md:flex-row">
          {
            <div className="flex items-center gap-2 text-zinc-300">
              {
                <img
                  src={CLUB_LOGO}
                  alt=""
                  width={22}
                  height={22}
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 6,
                    objectFit: "cover",
                    border: "1px solid rgba(var(--cz-turq-300-c),.45)",
                  }}
                />
              }{" "}
              {CLUB.name}
            </div>
          }
          {
            <nav className="flex flex-wrap justify-center gap-6">
              {[
                ["Canchas", "#canchas"],
                ["Horarios", "#horarios"],
                ["Ubicación", "#ubicacion"],
                ["Contacto", "#contacto"],
              ].map(([e, t]) => (
                <a
                  key={e}
                  href={t}
                  className="transition-colors hover:text-white"
                >
                  {e}
                </a>
              ))}
            </nav>
          }
          {
            <div className="flex flex-col items-center gap-1">
              {
                <p>
                  {"© "}
                  {new Date().getFullYear()} {CLUB.name}
                  {". Todos los derechos reservados."}
                </p>
              }
              {
                <div>
                  {
                    <motion.button
                      whileTap={{
                        scale: 0.94,
                      }}
                      type="button"
                      className="pc-lnk"
                      onClick={onLookup}
                    >
                      {"Consultar mi reserva"}
                    </motion.button>
                  }
                  {
                    <motion.button
                      whileTap={{
                        scale: 0.94,
                      }}
                      type="button"
                      className="pc-lnk"
                      onClick={onClub}
                    >
                      {"Panel del club"}
                    </motion.button>
                  }
                </div>
              }
            </div>
          }
        </div>
      }
    </footer>
  );
}
export { Footer };
