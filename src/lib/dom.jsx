import { modalSession } from "./modalSession.js";
import { React } from "../vendor/runtime.js";
const focusDialogTop = (el, sel) => {
  const dlg = el && el.closest && el.closest("[role=dialog]");
  if (!dlg) return;
  const bd = dlg.querySelector("[data-pp-body]");
  bd && (bd.scrollTop = 0);
  dlg.scrollTop = 0;
  const t = dlg.querySelector(sel || "[data-pp-title]");
  t &&
    t.focus({
      preventScroll: !0,
    });
};
const copyText = async (t) => {
  try {
    await navigator.clipboard.writeText(t);
    return !0;
  } catch (e) {
    const prev = document.activeElement;
    try {
      const a = <textarea />;
      a.value = t;
      a.setAttribute("readonly", "");
      a.style.cssText = "position:fixed;top:0;left:0;opacity:0";
      document.body.appendChild(a);
      a.select();
      const ok = document.execCommand("copy");
      a.remove();
      prev &&
        prev.focus &&
        prev.focus({
          preventScroll: !0,
        });
      return !!ok;
    } catch (e2) {
      return !1;
    }
  }
};
const elementRect = (el) => {
  const b = el.getBoundingClientRect();
  return {
    left: b.left,
    top: b.top,
    width: b.width,
    height: b.height,
  };
};
const timestampedRect = (el) => ({
  ...elementRect(el),
  t: Date.now(),
});
const capturePickerRect = () => {
  const el = document.querySelector("[role=dialog] [data-pp-pick]");
  modalSession.flightOrigin = el ? timestampedRect(el) : null;
};
const lockBodyScroll = () => {
  modalSession.scrollLockCount++ === 0 &&
    ((modalSession.previousOverflow = document.body.style.overflow),
    (document.body.style.overflow = "hidden"));
};
const unlockBodyScroll = () => {
  --modalSession.scrollLockCount === 0 &&
    (document.body.style.overflow = modalSession.previousOverflow);
};
const lightboxGeometry = (T, ratio, fail) => {
  const vw = document.documentElement.clientWidth,
    vh = document.documentElement.clientHeight || window.innerHeight;
  let W, H;
  if (fail) {
    W = Math.min(0.8 * vw, 768);
    H = 0.6 * vh;
  } else {
    W = Math.min(896, vw - 32, 0.8 * vh * ratio);
    H = W / ratio;
  }
  const cx = vw / 2,
    cy = (vh - (H + 32)) / 2 + H / 2,
    tcx = T.left + T.width / 2,
    tcy = T.top + T.height / 2,
    s = Math.max(T.width / W, T.height / H),
    ix = Math.max(0, (W - T.width / s) / 2),
    iy = Math.max(0, (H - T.height / s) / 2);
  return {
    W,
    H,
    x: tcx - cx,
    y: tcy - cy,
    s,
    from: `inset(${iy}px ${ix}px ${iy}px ${ix}px round ${16 / s}px)`,
    to: "inset(0px 0px 0px 0px round 16px)",
  };
};
const captureLightboxOrigin = (o, el, fail) => {
  const im = el.querySelector("img"),
    T = elementRect(el),
    ratio =
      im && im.naturalWidth
        ? im.naturalWidth / im.naturalHeight
        : T.width / T.height || 1.5;
  return {
    el,
    T,
    ratio,
    fail: !!fail,
    geo: lightboxGeometry(T, ratio, !!fail),
  };
};
const scrollFieldIntoView = (el, scheduleTimeout) =>
  scheduleTimeout(() => {
    try {
      const b = el.closest("[data-pp-body]");
      if (!b) return;
      const r = el.getBoundingClientRect(),
        br = b.getBoundingClientRect(),
        margin = 12;
      let delta = 0;
      if (r.bottom > br.bottom - margin) delta = r.bottom - br.bottom + margin;
      else if (r.top < br.top + margin) delta = r.top - br.top - margin;
      if (delta)
        b.scrollTo({
          top: Math.max(0, b.scrollTop + delta),
          behavior: "auto",
        });
    } catch (e) {}
  }, 260);
export {
  focusDialogTop,
  copyText,
  elementRect,
  timestampedRect,
  capturePickerRect,
  lockBodyScroll,
  unlockBodyScroll,
  lightboxGeometry,
  captureLightboxOrigin,
  scrollFieldIntoView,
};
