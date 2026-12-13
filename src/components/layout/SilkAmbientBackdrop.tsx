import { motion } from "framer-motion";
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
    o1: { x: "-10%", y: "-16%", scale: 1 },
    o2: { x: "60%", y: "-12%", scale: 1.05 },
    o3: { x: "26%", y: "58%", scale: 1 },
    o4: { x: "66%", y: "50%", scale: 0.96 },
  },
  endpoints: {
    o1: { x: "4%", y: "-10%", scale: 1.04 },
    o2: { x: "52%", y: "-18%", scale: 1.12 },
    o3: { x: "14%", y: "54%", scale: 0.96 },
    o4: { x: "62%", y: "42%", scale: 1.02 },
  },
  schemas: {
    o1: { x: "-4%", y: "10%", scale: 0.96 },
    o2: { x: "58%", y: "-6%", scale: 1.02 },
    o3: { x: "38%", y: "60%", scale: 1.08 },
    o4: { x: "12%", y: "-16%", scale: 0.95 },
  },
  registry: {
    o1: { x: "-14%", y: "-8%", scale: 1.06 },
    o2: { x: "64%", y: "4%", scale: 0.98 },
    o3: { x: "22%", y: "62%", scale: 1.04 },
    o4: { x: "54%", y: "56%", scale: 1.06 },
  },
};

export function SilkAmbientBackdrop() {
  const { screen } = useAgro();
  const pos = SCREEN_ORBS[screen];

  return (
    <div className="silk-backdrop" aria-hidden="true">
      {/* Orb 1: Soft Emerald Silk */}
      <motion.div
        className="silk-orb silk-orb-1"
        animate={{ left: pos.o1.x, top: pos.o1.y, scale: pos.o1.scale }}
        transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
      />
      {/* Orb 2: Airy Sky Mist */}
      <motion.div
        className="silk-orb silk-orb-2"
        animate={{ left: pos.o2.x, top: pos.o2.y, scale: pos.o2.scale }}
        transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
      />
      {/* Orb 3: Botanical Mint Glow */}
      <motion.div
        className="silk-orb silk-orb-3"
        animate={{ left: pos.o3.x, top: pos.o3.y, scale: pos.o3.scale }}
        transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
      />
      {/* Orb 4: Warm Sunlit Grain Cream */}
      <motion.div
        className="silk-orb silk-orb-4"
        animate={{ left: pos.o4.x, top: pos.o4.y, scale: pos.o4.scale }}
        transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
      />
    </div>
  );
}
