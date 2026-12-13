import type { GisId, SourceId } from "@/types/etl";

const BASE = import.meta.env.BASE_URL;

const ICON_SRC: Record<GisId | "agroshina" | "1c_erp" | "scales", string> = {
  agroshina: `${BASE}assets-v2/agroshina.jpg`,
  "1c_erp": `${BASE}assets-v2/src_1c.jpg`,
  scales: `${BASE}assets-v2/src_scales.jpg`,
  zerno: `${BASE}icons/zerno.jpg`,
  semena: `${BASE}icons/semena.jpg`,
  zemlya: `${BASE}icons/zemlya.jpg`,
  vetis: `${BASE}icons/vetis.jpg`,
};

interface GisAssetIconProps {
  id: GisId | "agroshina" | SourceId;
  size?: number;
  className?: string;
}

export function GisAssetIcon({ id, size = 32, className = "" }: GisAssetIconProps) {
  const src = ICON_SRC[id as keyof typeof ICON_SRC];

  if (!src) {
    // Bespoke Apple Light-Glass SVG fallback for scouting & rfid_farm
    return (
      <span
        style={{ width: size, height: size }}
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[9px] bg-[#0C1014] ring-1 ring-black/10 shadow-[0_6px_14px_rgba(15,36,24,0.16)] ${className}`}
      >
        {id === "scouting" ? (
          <svg viewBox="0 0 64 64" className="h-full w-full">
            <rect width="64" height="64" fill="#0E1318" />
            <path d="M12 42 L32 52 L52 42 L32 32 Z" fill="rgba(16,214,131,0.18)" stroke="#10D683" strokeWidth="1.6" />
            <circle cx="32" cy="22" r="9" fill="rgba(255,255,255,0.1)" stroke="#E2E8F0" strokeWidth="2" />
            <circle cx="32" cy="22" r="3.2" fill="#10D683" />
          </svg>
        ) : (
          <svg viewBox="0 0 64 64" className="h-full w-full">
            <rect width="64" height="64" fill="#0E1318" />
            <rect x="20" y="20" width="24" height="24" rx="6" fill="rgba(255,255,255,0.1)" stroke="#E2E8F0" strokeWidth="1.8" />
            <circle cx="32" cy="32" r="4" fill="#10D683" />
            <path d="M13 25 A18 18 0 0 0 13 39 M51 25 A18 18 0 0 1 51 39" fill="none" stroke="#10D683" strokeWidth="2" strokeLinecap="round" />
          </svg>
        )}
      </span>
    );
  }

  return (
    <span
      style={{ width: size, height: size }}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[9px] bg-[#0B0E11] ring-1 ring-black/10 shadow-[0_6px_14px_rgba(15,36,24,0.16)] ${className}`}
    >
      <img
        src={src}
        alt=""
        aria-hidden="true"
        className="h-full w-full scale-[1.44] object-cover"
      />
    </span>
  );
}
