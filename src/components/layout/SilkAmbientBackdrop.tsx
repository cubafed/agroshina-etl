import { motion, useReducedMotion } from "framer-motion";
import { EASE } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { ScreenId } from "@/types/etl";

const SCREEN_ORBS: Record<
  ScreenId,
  {
    o1: { x: string; y: string; scale: number };
    o2: { x: string; y: string; scale: number };
    o3: { x: string; y: string; scale: number };
    o4: { x: string; y: string; scale: number };
  }
> = {
  transfers: {
    o1: { x: "-8vw", y: "-12vh", scale: 1 },
    o2: { x: "48vw", y: "52vh", scale: 1.03 },
    o3: { x: "56vw", y: "-10vh", scale: 1 },
    o4: { x: "18vw", y: "56vh", scale: 0.98 },
  },
  endpoints: {
    o1: { x: "-2vw", y: "-10vh", scale: 1.04 },
    o2: { x: "54vw", y: "44vh", scale: 1.06 },
    o3: { x: "48vw", y: "-14vh", scale: 0.98 },
    o4: { x: "12vw", y: "52vh", scale: 1.02 },
  },
  schemas: {
    o1: { x: "-6vw", y: "6vh", scale: 0.98 },
    o2: { x: "56vw", y: "-6vh", scale: 1.02 },
    o3: { x: "28vw", y: "56vh", scale: 1.04 },
    o4: { x: "14vw", y: "-14vh", scale: 0.96 },
  },
  registry: {
    o1: { x: "-10vw", y: "-6vh", scale: 1.04 },
    o2: { x: "60vw", y: "4vh", scale: 0.98 },
    o3: { x: "22vw", y: "58vh", scale: 1.03 },
    o4: { x: "50vw", y: "52vh", scale: 1.02 },
  },
};

export function SilkAmbientBackdrop() {
  const { screen, gisNodes } = useAgro();
  const reduced = useReducedMotion();
  const pos = SCREEN_ORBS[screen];

  const hasDown = gisNodes.some((g) => g.enabled && g.health === "down");
  const hasWarn = gisNodes.some(
    (g) => g.enabled && (g.health === "throttled" || g.queuedCount > 0)
  );
  const alertOpacity = hasDown ? 0.95 : hasWarn ? 0.62 : 0;

  const orbTransition = reduced
    ? { duration: 0.01 }
    : { duration: 2.0, ease: EASE.ambient };

  return (
    <div className="silk-backdrop" aria-hidden="true">
      {(["o1", "o2", "o3", "o4"] as const).map((key, idx) => (
        <motion.div
          key={key}
          className="silk-orb-anchor"
          initial={false}
          animate={{ x: pos[key].x, y: pos[key].y, scale: pos[key].scale }}
          transition={orbTransition}
        >
          <div className={`silk-orb silk-orb-${idx + 1}`} />
        </motion.div>
      ))}

      {/* Деликатный янтарный отблеск на краю градиента при сбое ГИС или активном буфере */}
      <motion.div
        className="silk-orb-alert"
        initial={false}
        animate={{ opacity: alertOpacity }}
        transition={reduced ? { duration: 0.01 } : { duration: 1.2, ease: EASE.ambient }}
      />
    </div>
  );
}
