import { React } from "../vendor/runtime.js";

// Event-driven delays keep their original timing, but cannot outlive their owner.
export function useTimeouts() {
  const timers = React.useRef(new Set());
  React.useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      timers.current.clear();
    },
    [],
  );
  return React.useCallback((callback, delay) => {
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      callback();
    }, delay);
    timers.current.add(timer);
    return timer;
  }, []);
}
