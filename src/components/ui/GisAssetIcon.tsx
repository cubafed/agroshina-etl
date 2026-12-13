import type { GisId, SourceId } from "@/types/etl";

export type AssetIconId = GisId | SourceId | "agroshina";

interface GisAssetIconProps {
  id: AssetIconId;
  size?: number;
  className?: string;
}

const BASE = import.meta.env.BASE_URL;

const IMAGE_SRC: Partial<Record<AssetIconId, string>> = {
  agroshina: `${BASE}assets-v2/agroshina.jpg`,
  "1c_erp": `${BASE}assets-v2/src_1c.jpg`,
  scales: `${BASE}assets-v2/src_scales.jpg`,
  zerno: `${BASE}icons/zerno.jpg`,
  semena: `${BASE}icons/semena.jpg`,
  zemlya: `${BASE}icons/zemlya.jpg`,
  vetis: `${BASE}icons/vetis.jpg`,
};

function VectorGlyph({ id }: { id: "scouting" | "rfid_farm" }) {
  if (id === "scouting") {
    return (
      <svg viewBox="0 0 32 32" className="h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id="scoutingBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1D2622" />
            <stop offset="100%" stopColor="#0E1411" />
          </linearGradient>
          <linearGradient id="scoutingStroke" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#34D399" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" fill="url(#scoutingBg)" />
        <path
          d="M7 11.5L14.5 7.5L24.5 11L22.5 23L11.5 24.5L7 17.5Z"
          fill="rgba(52, 211, 153, 0.16)"
          stroke="url(#scoutingStroke)"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path
          d="M14.5 7.5L15.8 23.8M9.5 15.5L23.5 16.5"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="1.1"
          strokeDasharray="2 2"
        />
        <circle cx="15.8" cy="15.8" r="2.2" fill="#34D399" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 32 32" className="h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id="rfidBg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1F2233" />
          <stop offset="100%" stopColor="#11131D" />
        </linearGradient>
        <linearGradient id="rfidStroke" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#818CF8" />
          <stop offset="100%" stopColor="#34D399" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" fill="url(#rfidBg)" />
      <rect
        x="7.5"
        y="9.5"
        width="17"
        height="13"
        rx="4"
        fill="rgba(129, 140, 248, 0.14)"
        stroke="url(#rfidStroke)"
        strokeWidth="1.65"
      />
      <circle cx="13" cy="16" r="2" fill="#A5B4FC" />
      <path
        d="M17.5 13.4C19.1 14.8 19.1 17.2 17.5 18.6M20.3 11.8C22.7 14 22.7 18 20.3 20.2"
        stroke="#34D399"
        strokeWidth="1.6"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

/**
 * Существующие иконки Nano Banana v2 в ювелирной фарфоровой оправе (Porcelain Bezel):
 * scale-[1.62] срезает тёмные поля JPG, а тонкий белый кант гармонизирует значок на светлом стекле.
 */
export function GisAssetIcon({ id, size = 24, className = "" }: GisAssetIconProps) {
  const effectiveSize = Math.max(20, size);
  const outerRadius = Math.max(6, Math.round(effectiveSize * 0.28));
  const innerRadius = Math.max(4, outerRadius - 2);
  const bezelPad = effectiveSize >= 28 ? 2 : 1.5;
  const src = IMAGE_SRC[id];

  return (
    <span
      style={{
        width: effectiveSize,
        height: effectiveSize,
        padding: bezelPad,
        borderRadius: outerRadius,
      }}
      className={`relative inline-flex shrink-0 items-center justify-center bg-white/95 ring-1 ring-[#141A17]/[0.085] shadow-[0_1px_2px_rgba(20,26,23,0.06),0_3px_8px_-3px_rgba(20,26,23,0.08)] ${className}`}
    >
      <span
        style={{ borderRadius: innerRadius }}
        className="relative h-full w-full overflow-hidden bg-[#161B19]"
      >
        {src ? (
          <img
            src={src}
            alt=""
            aria-hidden="true"
            className="h-full w-full scale-[1.62] object-cover brightness-[1.08] contrast-[1.02] saturate-[1.06]"
          />
        ) : (
          <VectorGlyph id={id === "scouting" ? "scouting" : "rfid_farm"} />
        )}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/[0.18] via-transparent to-transparent"
        />
      </span>
    </span>
  );
}
