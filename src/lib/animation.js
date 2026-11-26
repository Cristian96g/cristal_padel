const EASE_OUT = [0.22, 1, 0.36, 1];
const SPRING = {
  type: "spring",
  stiffness: 380,
  damping: 30,
};
const BOUNCE_SPRING = {
  type: "spring",
  stiffness: 450,
  damping: 24,
};
const staggerChildren = {
  hidden: {
    opacity: 0,
  },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.05,
    },
  },
};
const prefersReducedMotion = () => {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) {
    return !1;
  }
};
const staggerVariants = (g, dl = 0) => ({
  hidden: {},
  show: {
    transition: {
      staggerChildren: g,
      delayChildren: dl,
    },
  },
});
const slideLeftVariants = {
  hidden: {
    opacity: 0,
    x: -42,
  },
  show: {
    opacity: 1,
    x: 0,
    transition: {
      duration: 0.7,
      ease: EASE_OUT,
    },
  },
};
const slideRightVariants = {
  hidden: {
    opacity: 0,
    x: 42,
  },
  show: {
    opacity: 1,
    x: 0,
    transition: {
      duration: 0.7,
      ease: EASE_OUT,
    },
  },
};
const slideUpVariants = {
  hidden: {
    opacity: 0,
    y: 38,
  },
  show: {
    opacity: 1,
    y: 0,
    transition: {
      type: "spring",
      stiffness: 130,
      damping: 20,
    },
  },
};
const listItemVariants = {
  hidden: {
    opacity: 0,
    x: 16,
  },
  show: {
    opacity: 1,
    x: 0,
    transition: {
      duration: 0.4,
      ease: EASE_OUT,
    },
  },
};
const tileVariants = {
  hidden: {
    opacity: 0,
    y: 30,
    scale: 0.93,
  },
  show: (i) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.6,
      ease: EASE_OUT,
      delay: (i % 3) * 0.07 + Math.floor(i / 3) * 0.12,
    },
  }),
};
const fadeVariants = {
  hidden: {
    opacity: 0,
  },
  show: {
    opacity: 1,
    transition: {
      duration: 0.45,
    },
  },
};
const mapVariants = {
  hidden: {
    opacity: 0,
    clipPath: "circle(0% at 50% 50%)",
  },
  show: {
    opacity: 1,
    clipPath: "circle(150% at 50% 50%)",
    transition: {
      duration: 1,
      ease: EASE_OUT,
    },
  },
};
const pinVariants = {
  hidden: {
    y: -70,
    opacity: 0,
  },
  show: {
    y: 0,
    opacity: 1,
    transition: {
      type: "spring",
      stiffness: 260,
      damping: 13,
      delay: 0.6,
    },
  },
};
const headingVariants = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.1,
    },
  },
};
const eyebrowVariants = {
  hidden: {
    opacity: 0,
    x: -14,
  },
  show: {
    opacity: 1,
    x: 0,
    transition: {
      duration: 0.45,
      ease: EASE_OUT,
    },
  },
};
const maskVariants = {
  hidden: {
    y: "108%",
  },
  show: {
    y: 0,
    transition: {
      duration: 0.7,
      ease: EASE_OUT,
    },
  },
};
const descriptionVariants = {
  hidden: {
    opacity: 0,
    y: 10,
  },
  show: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.5,
      ease: EASE_OUT,
    },
  },
};
const stepVariants = {
  enter: (c) => ({
    opacity: 0,
    x: c * 20,
  }),
  center: {
    opacity: 1,
    x: 0,
    transition: {
      duration: 0.2,
      ease: EASE_OUT,
    },
  },
  exit: (c) => ({
    opacity: 0,
    x: c * -20,
    transition: {
      duration: 0.05,
    },
  }),
};
const dayVariants = {
  enter: (c) => ({
    opacity: 0,
    x: c * 30,
  }),
  center: {
    opacity: 1,
    x: 0,
    transition: {
      duration: 0.24,
      ease: EASE_OUT,
    },
  },
  exit: (c) => ({
    opacity: 0,
    x: c * -30,
    transition: {
      duration: 0.14,
    },
  }),
};
const slotVariants = {
  enter: {
    opacity: 0,
    scale: 0.9,
    y: 6,
  },
  center: (i) => ({
    opacity: 1,
    scale: 1,
    y: 0,
    transition: {
      duration: 0.22,
      ease: EASE_OUT,
      delay: 0.05 + i * 0.03,
    },
  }),
};
const hoverAnimation = {
  g: {
    hidden: {},
    show: {},
  },
  badge: {
    hidden: {
      opacity: 0,
      x: -20,
      scale: 0.94,
    },
    show: {
      opacity: 1,
      x: 0,
      scale: 1,
      transition: {
        duration: 0.55,
        ease: EASE_OUT,
        delay: 0.08,
      },
    },
  },
  h1: {
    hidden: {},
    show: {
      transition: {
        staggerChildren: 0.14,
        delayChildren: 0.14,
      },
    },
  },
  line: {
    hidden: {
      y: "112%",
    },
    show: {
      y: 0,
      transition: {
        duration: 0.85,
        ease: EASE_OUT,
      },
    },
  },
  p: {
    hidden: {
      opacity: 0,
      y: 18,
    },
    show: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.65,
        ease: EASE_OUT,
        delay: 0.5,
      },
    },
  },
  st: {
    hidden: {},
    show: {
      transition: {
        delay: 0.62,
        staggerChildren: 0.08,
      },
    },
  },
  si: {
    hidden: {
      opacity: 0,
      y: 12,
    },
    show: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.45,
        ease: EASE_OUT,
      },
    },
  },
  sep: {
    hidden: {
      opacity: 0,
      scaleY: 0,
    },
    show: {
      opacity: 1,
      scaleY: 1,
      transition: {
        duration: 0.4,
        ease: EASE_OUT,
      },
    },
  },
  card: {
    hidden: {
      opacity: 0,
      y: 30,
      scale: 0.96,
    },
    show: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: {
        duration: 0.5,
        ease: EASE_OUT,
        delay: 0.05,
      },
    },
  },
};
const lightboxVariants = {
  from: (c) => ({
    x: c.x,
    y: c.y,
    scale: c.s,
    clipPath: c.from,
    opacity: 1,
  }),
  to: (c) => ({
    x: 0,
    y: 0,
    scale: 1,
    clipPath: c.to,
    opacity: 1,
    transition: {
      type: "spring",
      stiffness: 210,
      damping: 28,
      mass: 0.9,
    },
  }),
  exit: (c) => ({
    x: c.x,
    y: c.y,
    scale: c.s,
    clipPath: c.from,
    transition: {
      type: "spring",
      stiffness: 250,
      damping: 32,
    },
  }),
};
export {
  EASE_OUT,
  SPRING,
  BOUNCE_SPRING,
  staggerChildren,
  prefersReducedMotion,
  staggerVariants,
  slideLeftVariants,
  slideRightVariants,
  slideUpVariants,
  listItemVariants,
  tileVariants,
  fadeVariants,
  mapVariants,
  pinVariants,
  headingVariants,
  eyebrowVariants,
  maskVariants,
  descriptionVariants,
  stepVariants,
  dayVariants,
  slotVariants,
  hoverAnimation,
  lightboxVariants,
};
