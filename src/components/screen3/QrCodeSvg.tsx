import { useMemo } from "react";
import { buildQrMatrix } from "@/data/generators";

interface QrCodeSvgProps {
  seed: string;
  size?: number;
}

export function QrCodeSvg({ seed, size = 104 }: QrCodeSvgProps) {
  const matrix = useMemo(() => buildQrMatrix(seed), [seed]);
  const n = matrix.length;
  const cell = 100 / n;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      style={{ backgroundColor: "#ffffff" }}
      className="rounded-xl p-1.5 shadow-xs ring-1 ring-[#015421]/12"
      aria-label={`QR-код квитанции ${seed}`}
    >
      {matrix.map((row, r) =>
        row.map((on, c) =>
          on ? (
            <rect
              key={`${r}-${c}`}
              x={c * cell}
              y={r * cell}
              width={cell * 0.92}
              height={cell * 0.92}
              rx={0.5}
              fill={
                (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7)
                  ? "#015421"
                  : "#0D1F15"
              }
            />
          ) : null
        )
      )}
    </svg>
  );
}
