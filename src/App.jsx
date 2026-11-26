import { useTimeouts } from "./hooks/useTimeouts.js";
import { React } from "./vendor/runtime.js";
import {
  buildDays,
  reservationDateKey,
  availableSlots,
} from "./lib/availability.js";
import { ClubDataContext, useReservations } from "./hooks/useReservations.js";
import { modalSession } from "./lib/modalSession.js";
import { COURTS } from "./config/club.js";
import { prefersReducedMotion } from "./lib/animation.js";
import { Navbar } from "./components/sections/Navbar.jsx";
import { createElement } from "./lib/react.js";
import { Hero } from "./components/sections/Hero.jsx";
import { Facilities } from "./components/sections/Facilities.jsx";
import { Schedule } from "./components/sections/Schedule.jsx";
import { Location } from "./components/sections/Location.jsx";
import { Contact } from "./components/sections/Contact.jsx";
import { Footer } from "./components/sections/Footer.jsx";
import { BookingModal } from "./components/booking/BookingModal.jsx";
import { ReservationLookup } from "./components/reservations/ReservationLookup.jsx";

import { Toast } from "./components/ui.jsx";
function App() {
  const scheduleTimeout = useTimeouts();
  const [booking, setBooking] = React.useState({
      open: !1,
      initial: null,
    }),
    [panel, setPanel] = React.useState({
      k: null,
      code: "",
    }),
    [toast, setToast] = React.useState(null),
    toastTimer = React.useRef();
  const { availability: taken, sync, error } = useReservations();
  const days = React.useMemo(() => buildDays(taken), [taken?.today]);
  const courts =
    taken?.courts?.map((court) => ({
      ...COURTS.find((c) => c.id === court.id),
      ...court,
    })) || COURTS;
  React.useEffect(() => {
    if (error) showToast("Sin conexión", error, false);
  }, [error]);
  React.useEffect(() => {
    const openPrivateLink = () => {
      const token = new URLSearchParams(location.hash.slice(1)).get("reserva");
      if (token) setPanel({ k: "look", code: token });
    };
    openPrivateLink();
    window.addEventListener("hashchange", openPrivateLink);
    return () => window.removeEventListener("hashchange", openPrivateLink);
  }, []);
  React.useEffect(() => {
    const b = (ev) => {
        const q = ev.target.closest && ev.target.closest("button,a");
        q && !q.closest("[role=dialog]") && (modalSession.lastTrigger = q);
      },
      c = (ev) => {
        const q = document.activeElement;
        (ev.key === "Enter" || ev.key === " ") &&
          q &&
          q.closest &&
          !q.closest("[role=dialog]") &&
          (modalSession.lastTrigger = q);
      };

    document.addEventListener("pointerdown", b, !0);
    document.addEventListener("keydown", c, !0);
    return () => {
      document.removeEventListener("pointerdown", b, !0);
      document.removeEventListener("keydown", c, !0);
    };
  }, []);
  const showToast = (p, m, ok = !0) => {
      (clearTimeout(toastTimer.current),
        setToast({
          id: Date.now(),
          title: p,
          text: m,
          ok,
        }),
        (toastTimer.current = scheduleTimeout(() => setToast(null), 4200)));
    },
    nextAvailable = React.useMemo(() => {
      for (const day of days) {
        const options = courts.flatMap((court) =>
          availableSlots(day, court, taken).map((start) => ({
            day,
            court,
            start,
          })),
        );
        options.sort((a, b) => a.start - b.start || a.court.id - b.court.id);
        if (options.length) return options[0];
      }
      return null;
    }, [days, taken]),
    openBooking = (p = null) => {
      sync();
      setBooking({
        open: !0,
        initial: p,
      });
    },
    closeBooking = () =>
      setBooking((p) => ({
        ...p,
        open: !1,
      })),
    restoreFocus = () =>
      scheduleTimeout(() => {
        if (document.querySelector("[role=dialog]")) return;
        if (modalSession.returnHome) {
          modalSession.returnHome = !1;
          modalSession.lastTrigger = null;
          window.scrollTo({
            top: 0,
            behavior: prefersReducedMotion() ? "auto" : "smooth",
          });
          const hq = document.querySelector("header a,header button");
          hq &&
            hq.focus({
              preventScroll: !0,
            });
          return;
        }
        if (!modalSession.lastTrigger) return;
        let q = modalSession.lastTrigger;
        (!q.isConnected || q.disabled) &&
          (q = q.closest && q.closest("section"));
        q &&
          (q.tabIndex < 0 &&
            !q.hasAttribute("tabindex") &&
            q.setAttribute("tabindex", "-1"),
          q.focus({
            preventScroll: !0,
          }));
      }, 30),
    closePanel = () =>
      setPanel({
        k: null,
        code: "",
      }),
    goHome = () => {
      modalSession.returnHome = !0;
      setBooking((p) => ({
        ...p,
        open: !1,
      }));
      closePanel();
    },
    retry = (r) => {
      const i = days.findIndex((z) => reservationDateKey(z) === r.iso);
      closePanel();
      openBooking({
        dayIdx: i >= 0 ? i : 0,
        sel: null,
        courtId: r.courtId,
        name: r.name,
        phone: r.phone,
      });
    };
  return (
    <ClubDataContext.Provider value={taken}>
      <div className="min-h-screen bg-zinc-950 font-sans text-zinc-200 antialiased selection:bg-emerald-400/30">
        {<style>{"html{scroll-behavior:smooth}"}</style>}
        {
          <Navbar
            onReserve={() => openBooking()}
            onLookup={() => {
              sync();
              setPanel({
                k: "look",
                code: "",
              });
            }}
          />
        }
        {
          <main>
            {createElement(Hero, {
              next: nextAvailable,
              onQuick: () =>
                nextAvailable &&
                openBooking({
                  dayIdx: nextAvailable.day.index,
                  sel: {
                    courtId: nextAvailable.court.id,
                    start: nextAvailable.start,
                  },
                }),
              onAll: () => openBooking(),
            })}
            {<Facilities />}
            {<Schedule days={days} taken={taken} onPick={openBooking} />}
            {<Location />}
            {
              <Contact
                onSent={() =>
                  showToast(
                    "Mensaje enviado",
                    "Te responderemos a la brevedad.",
                  )
                }
              />
            }
          </main>
        }
        {
          <Footer
            onLookup={() => {
              sync();
              setPanel({
                k: "look",
                code: "",
              });
            }}
            onClub={() => {
              window.location.href = "/admin";
            }}
          />
        }
        {
          <BookingModal
            open={booking.open}
            onClose={closeBooking}
            days={days}
            initial={booking.initial}
            taken={taken}
            onExited={restoreFocus}
            onLookup={(code) => {
              history.replaceState(null, "", "/#reserva=" + code);
              sync();
              closeBooking();
              setPanel({
                k: "look",
                code,
              });
            }}
            onHome={goHome}
            onBooked={(reservation) => {
              history.replaceState(null, "", "/#reserva=" + reservation.token);
              sync();
            }}
            onRefresh={sync}
          />
        }
        {
          <ReservationLookup
            open={panel.k === "look"}
            code0={panel.code}
            onSync={sync}
            onRetry={retry}
            onHome={goHome}
            onClose={closePanel}
            onExited={restoreFocus}
          />
        }
        {createElement(Toast, {
          toast: toast,
        })}
      </div>
    </ClubDataContext.Provider>
  );
}
export default App;
