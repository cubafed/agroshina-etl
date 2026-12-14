import { useMemo } from "react";
import QRCode from "qrcode";

interface QrCodeSvgProps {
  seed: string;
  size?: number;
}

export function QrCodeSvg({ seed, size = 104 }: QrCodeSvgProps) {
  const { modules, count } = useMemo(() => {
    const qr = QRCode.create(seed || "AGROSHINA", { errorCorrectionLevel: "M" });
    const n = qr.modules.size;
    const cells: Array<{ r: number; c: number }> = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (qr.modules.get(r, c)) {
          cells.push({ r, c });
        }
      }
    }
    return { modules: cells, count: n };
  }, [seed]);

  const quietZone = 2;
  const total = count + quietZone * 2;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${total} ${total}`}
      style={{ backgroundColor: "#ffffff" }}
      className="rounded-xl p-1 shadow-xs ring-1 ring-[#015421]/12"
      role="img"
      aria-label={`QR-код ${seed}`}
    >
      <rect x={0} y={0} width={total} height={total} fill="#ffffff" />
      {modules.map(({ r, c }) => {
        const isFinder =
          (r < 7 && c < 7) || (r < 7 && c >= count - 7) || (r >= count - 7 && c < 7);
        return (
          <rect
            key={`${r}-${c}`}
            x={c + quietZone}
            y={r + quietZone}
            width={1.02}
            height={1.02}
            fill={isFinder ? "#015421" : "#111312"}
          />
        );
      })}
    </svg>
  );
}
