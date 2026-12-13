import type { GisId } from "@/types/etl";

const BASE = import.meta.env.BASE_URL;

const ICON_SRC: Record<GisId | "agroshina", string> = {
  agroshina: `${BASE}icons/agroshina.jpg`,
  zerno: `${BASE}icons/zerno.jpg`,
  semena: `${BASE}icons/semena.jpg`,
  zemlya: `${BASE}icons/zemlya.jpg`,
  vetis: `${BASE}icons/vetis.jpg`,
};

interface GisAssetIconProps {
  id: GisId | "agroshina";
  size?: number;
  className?: string;
}

export function GisAssetIcon({ id, size = 32, className = "" }: GisAssetIconProps) {
  return (
    <span
      style={{ width: size, height: size }}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[9px] bg-[#0B0E11] ring-1 ring-white/12 shadow-[0_2px_10px_rgba(0,0,0,0.45)] ${className}`}
    >
      <img
        src={ICON_SRC[id]}
        alt=""
        aria-hidden="true"
        className="h-full w-full scale-[1.46] object-cover"
      />
    </span>
  );
}
