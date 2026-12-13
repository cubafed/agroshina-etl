import type { Transition, Variants } from "framer-motion";

export const SPRINGS = {
  /** Snappy, tactile response for tabs, segmented pills, switches */
  snappy: { type: "spring", stiffness: 440, damping: 32, mass: 0.8 } satisfies Transition,
  /** Liquid material glide for floating glass drawers, popovers, panels */
  liquid: { type: "spring", stiffness: 310, damping: 30, mass: 0.9 } satisfies Transition,
  /** Inertial tracking for chart crosshair & floating tooltip */
  cursor: { stiffness: 340, damping: 28, mass: 0.4 },
  /** Micro-tactile press bounce for buttons & nodes */
  tactile: { type: "spring", stiffness: 520, damping: 24 } satisfies Transition,
  /** Dramatic settle for QR stamp & completed run badge */
  stamp: { type: "spring", stiffness: 360, damping: 20, mass: 0.85 } satisfies Transition,
};

export const PAGE_VARIANTS: Variants = {
  initial: { opacity: 0, y: 8 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.24, ease: [0.16, 1, 0.3, 1] },
    transitionEnd: { transform: "none" },
  },
  exit: {
    opacity: 0,
    y: -5,
    transition: { duration: 0.14, ease: [0.4, 0, 1, 1] },
  },
};

export const STAGGER_CONTAINER: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.04, delayChildren: 0.02 },
  },
};

export const STAGGER_ITEM: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: {
    opacity: 1,
    y: 0,
    transition: SPRINGS.snappy,
  },
};
