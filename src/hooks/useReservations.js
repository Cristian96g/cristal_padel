import { React } from "../vendor/runtime.js";
import { api } from "../lib/api.js";
import { COURTS } from "../config/club.js";
export const ClubDataContext = React.createContext(null);
export function useClubCourts() {
  const snapshot = React.useContext(ClubDataContext);
  return (
    snapshot?.courts?.map((court) => ({
      ...COURTS.find((c) => c.id === court.id),
      ...court,
    })) || COURTS
  );
}
export function useReservations() {
  const [availability, setAvailability] = React.useState(null);
  const [error, setError] = React.useState("");
  const active = React.useRef(true),
    sequence = React.useRef(0);
  const sync = React.useCallback(async () => {
    const request = ++sequence.current;
    try {
      const snapshot = await api("/availability");
      if (active.current && request === sequence.current) {
        setAvailability(snapshot);
        setError("");
      }
      return snapshot;
    } catch (error) {
      if (active.current && request === sequence.current)
        setError(error.message);
      return null;
    }
  }, []);
  React.useEffect(() => {
    active.current = true;
    sync();
    const timer = setInterval(sync, 5000);
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      active.current = false;
      clearInterval(timer);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [sync]);
  return { availability, sync, error };
}
