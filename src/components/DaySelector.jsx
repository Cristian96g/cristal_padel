import { React, motion } from "../vendor/runtime.js";
import { SPRING } from "../lib/animation.js";
function DaySelector({
  days: days,
  value: value,
  onChange: onChange,
  layoutId: layoutId,
}) {
  return (
    <div className="flex gap-1.5 overflow-x-auto pb-1">
      {days.map((o) => {
        const n = o.index === value;
        return (
          <motion.button
            key={o.index}
            whileTap={{
              scale: 0.93,
            }}
            onClick={() => onChange(o.index)}
            className={`relative min-w-[68px] flex-1 rounded-xl px-3 py-2.5 text-center transition-colors ${n ? "text-zinc-950" : "text-zinc-400 hover:bg-white/5 hover:text-white"}`}
          >
            {n && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-xl bg-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.4)]"
                transition={SPRING}
              />
            )}
            {
              <span className="relative block text-[11px] font-semibold uppercase tracking-wider">
                {o.label}
              </span>
            }
            {<span className="relative block text-lg font-bold">{o.num}</span>}
          </motion.button>
        );
      })}
    </div>
  );
}
export { DaySelector };
