// Shared across overlapping exit animations; keep one scroll-lock counter.
export const modalSession = {
  lastTrigger: null,
  scrollLockCount: 0,
  previousOverflow: "",
  returnHome: false,
  flightOrigin: null,
};
