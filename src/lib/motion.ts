import type { Transition, Variants } from "framer-motion";

/**
 * Curated Cubic-Bezier Easing Tokens
 * Emil Kowalski (animations.dev / Vaul) × Linear × Apple HIG
 */
export const EASE = {
  /** Основной ease-out для UI-входов */
  out: [0.23, 1, 0.32, 1] as const,
  /** Резкий «невесомый» вход для компактных панелей и cross-slide */
  outExpo: [0.16, 1, 0.3, 1] as const,
  /** Кривая Apple Sheet / Vaul Drawer / Sidebar Rail */
  sheet: [0.32, 0.72, 0, 1] as const,
  /** Быстрое чистое исчезновение */
  exit: [0.4, 0, 1, 1] as const,
  /** Спокойный дрейф фоновых световых пятен */
  ambient: [0.22, 1, 0.36, 1] as const,
} as const;

/**
 * Physically Grounded Spring Presets (ζ >= 0.88 — 0% игрушечного отскока)
 */
export const SPRINGS = {
  /** Табы, сегмент-фильтры, активная капсула layoutId в Master-списке */
  snappy: {
    type: "spring",
    stiffness: 460,
    damping: 38,
    mass: 0.9,
  } satisfies Transition,

  /** Сглаженные переходы графиков, карточек и shared-element блоков */
  fluid: {
    type: "spring",
    stiffness: 300,
    damping: 33,
    mass: 0.95,
  } satisfies Transition,

  /** Совместимость со старым именем liquid */
  liquid: {
    type: "spring",
    stiffness: 300,
    damping: 33,
    mass: 0.95,
  } satisfies Transition,

  /** Панели и сплит-контейнеры */
  panel: {
    type: "spring",
    stiffness: 340,
    damping: 36,
    mass: 0.9,
  } satisfies Transition,

  /** Раскрытие/сворачивание левого Rail */
  rail: {
    type: "spring",
    stiffness: 360,
    damping: 38,
    mass: 0.9,
  } satisfies Transition,

  /** Мягкое каскадное появление строк списка */
  listStagger: {
    type: "spring",
    stiffness: 420,
    damping: 36,
    mass: 0.85,
  } satisfies Transition,

  /** Тактильный отклик кнопок (whileTap scale: 0.98) */
  tactile: {
    type: "spring",
    stiffness: 560,
    damping: 34,
    mass: 0.65,
  } satisfies Transition,

  /** Совместимость со старым именем stamp (успокоенный) */
  stamp: {
    type: "spring",
    stiffness: 440,
    damping: 36,
    mass: 0.85,
  } satisfies Transition,

  /** Плавное перетекание цифр (useSpring в AnimatedNumber) */
  number: {
    stiffness: 180,
    damping: 28,
    mass: 0.7,
    restDelta: 0.5,
  },

  /** Инерционный кроссхейр и тултип графика */
  cursor: {
    stiffness: 380,
    damping: 34,
    mass: 0.35,
  },
} as const;

export const TRANSITIONS = {
  railWidth: { duration: 0.26, ease: EASE.sheet } satisfies Transition,
  detailEnter: {
    opacity: { duration: 0.16, ease: EASE.out },
    y: { duration: 0.22, ease: EASE.outExpo },
  } satisfies Transition,
  detailExit: {
    opacity: { duration: 0.1, ease: EASE.exit },
    y: { duration: 0.12, ease: EASE.exit },
  } satisfies Transition,
  drawerEnter: { duration: 0.3, ease: EASE.sheet } satisfies Transition,
  drawerExit: { duration: 0.2, ease: EASE.sheet } satisfies Transition,
  dialogEnter: { duration: 0.22, ease: EASE.out } satisfies Transition,
  dialogExit: { duration: 0.14, ease: EASE.exit } satisfies Transition,
  cmdkEnter: { duration: 0.13, ease: EASE.outExpo } satisfies Transition,
  cmdkExit: { duration: 0.09, ease: EASE.exit } satisfies Transition,
  backdrop: { duration: 0.18, ease: EASE.out } satisfies Transition,
} as const;

export const TAP_SCALE = {
  button: { scale: 0.98 },
  compact: { scale: 0.97 },
  row: { scale: 0.994 },
} as const;

export const DETAIL_CROSS_SLIDE: Variants = {
  initial: { opacity: 0, y: 6 },
  animate: {
    opacity: 1,
    y: 0,
    transition: TRANSITIONS.detailEnter,
    transitionEnd: { transform: "none" },
  },
  exit: {
    opacity: 0,
    y: -4,
    transition: TRANSITIONS.detailExit,
  },
};

export const PAGE_VARIANTS: Variants = {
  initial: { opacity: 0, y: 6 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.2, ease: EASE.outExpo },
    transitionEnd: { transform: "none" },
  },
  exit: {
    opacity: 0,
    y: -3,
    transition: { duration: 0.12, ease: EASE.exit },
  },
};

export const STAGGER_CONTAINER: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.026, delayChildren: 0.01 },
  },
};

export const STAGGER_ITEM: Variants = {
  hidden: { opacity: 0, y: 5 },
  show: {
    opacity: 1,
    y: 0,
    transition: SPRINGS.listStagger,
  },
};

export const DRAWER_RIGHT_VARIANTS: Variants = {
  initial: { x: "100%" },
  animate: { x: 0, transition: TRANSITIONS.drawerEnter },
  exit: { x: "100%", transition: TRANSITIONS.drawerExit },
};

export const DIALOG_VARIANTS: Variants = {
  initial: { opacity: 0, scale: 0.96, y: 8 },
  animate: { opacity: 1, scale: 1, y: 0, transition: TRANSITIONS.dialogEnter },
  exit: { opacity: 0, scale: 0.98, y: 4, transition: TRANSITIONS.dialogExit },
};

export const CMDK_VARIANTS: Variants = {
  initial: { opacity: 0, scale: 0.985, y: -6 },
  animate: { opacity: 1, scale: 1, y: 0, transition: TRANSITIONS.cmdkEnter },
  exit: { opacity: 0, scale: 0.99, y: -4, transition: TRANSITIONS.cmdkExit },
};

export const BACKDROP_VARIANTS: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: TRANSITIONS.backdrop },
  exit: { opacity: 0, transition: { duration: 0.14, ease: EASE.exit } },
};
