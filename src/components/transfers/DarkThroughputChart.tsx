import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { EASE } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { GisId } from "@/types/etl";

const SERIES_META: { id: GisId; label: string; color: string }[] = [
  { id: "zerno", label: "Зерно", color: "#D97706" },
  { id: "semena", label: "Семена", color: "#16A23A" },
  { id: "zemlya", label: "Земля", color: "#0284C7" },
  { id: "vetis", label: "ВетИС", color: "#6366F1" },
];

interface DarkThroughputChartProps {
  compact?: boolean;
  filterGisIds?: GisId[];
}

export function DarkThroughputChart({ compact = false, filterGisIds }: DarkThroughputChartProps) {
  const { hourlyData, profile } = useAgro();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [isolatedGis, setIsolatedGis] = useState<GisId | null>(null);

  const visibleSeries = useMemo(() => {
    if (filterGisIds && filterGisIds.length > 0) {
      return SERIES_META.filter((s) => filterGisIds.includes(s.id));
    }
    if (profile === "crop") return SERIES_META.filter((s) => s.id !== "vetis");
    if (profile === "livestock") return SERIES_META.filter((s) => s.id === "vetis");
    return SERIES_META;
  }, [profile, filterGisIds]);

  const W = 640;
  const H = compact ? 132 : 178;
  const padL = 40;
  const padR = 14;
  const padT = 10;
  const padB = 22;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;

  const maxVal = useMemo(() => {
    let m = 500;
    hourlyData.forEach((pt) => {
      visibleSeries.forEach((s) => {
        if (isolatedGis && isolatedGis !== s.id) return;
        if (pt[s.id] > m) m = pt[s.id];
      });
    });
    return Math.ceil(m / 1000) * 1000;
  }, [hourlyData, visibleSeries, isolatedGis]);

  const xOf = (idx: number) =>
    padL + (idx / Math.max(1, hourlyData.length - 1)) * chartW;
  const yOf = (val: number) => padT + chartH - (val / maxVal) * chartH;

  const buildSmoothPath = (gisId: GisId) => {
    const pts = hourlyData.map((pt, i) => ({ x: xOf(i), y: yOf(pt[gisId]) }));
    if (pts.length === 0) return "";
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const curr = pts[i];
      const next = pts[i + 1];
      const cx = (curr.x + next.x) / 2;
      d += ` C ${cx} ${curr.y}, ${cx} ${next.y}, ${next.x} ${next.y}`;
    }
    return d;
  };

  const buildAreaPath = (gisId: GisId) => {
    const line = buildSmoothPath(gisId);
    if (!line) return "";
    const lastX = xOf(hourlyData.length - 1);
    const firstX = xOf(0);
    const baseY = padT + chartH;
    return `${line} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
  };

  const hoveredPoint = hoverIdx !== null ? hourlyData[hoverIdx] : null;
  const ticks = [0, maxVal * 0.5, maxVal];

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-[#4F5B54]">Документов в час</span>

        <div className="flex flex-wrap items-center gap-3">
          {visibleSeries.map((s) => {
            const isDim = isolatedGis !== null && isolatedGis !== s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setIsolatedGis((prev) => (prev === s.id ? null : s.id))}
                className={`inline-flex items-center gap-1.5 text-[11.5px] transition-opacity ${
                  isDim ? "opacity-35" : "text-[#4F5B54] hover:text-[#141A17]"
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: s.color }} />
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full select-none overflow-visible"
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            {visibleSeries.map((s) => (
              <linearGradient
                key={`grad-${s.id}`}
                id={`porcelain-area-${s.id}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor={s.color} stopOpacity={0.14} />
                <stop offset="100%" stopColor={s.color} stopOpacity={0.0} />
              </linearGradient>
            ))}
          </defs>

          {/* Горизонтальные линии сетки */}
          {ticks.map((val, idx) => {
            const y = yOf(val);
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke="var(--border-hairline)"
                  strokeWidth={1}
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="font-mono-num fill-[#848F88] text-[10px]"
                >
                  {val === 0 ? "0" : `${(val / 1000).toFixed(1)}k`}
                </text>
              </g>
            );
          })}

          {/* Подписи времени */}
          {hourlyData.map((pt, i) => {
            if (i % 2 !== 0 && i !== hourlyData.length - 1) return null;
            return (
              <text
                key={pt.hour}
                x={xOf(i)}
                y={H - 4}
                textAnchor="middle"
                className="font-mono-num fill-[#848F88] text-[10px]"
              >
                {pt.hour}
              </text>
            );
          })}

          {/* Плавные кривые и заливка */}
          {visibleSeries.map((s) => {
            const isDim = isolatedGis !== null && isolatedGis !== s.id;
            const areaPath = buildAreaPath(s.id);
            const smoothPath = buildSmoothPath(s.id);
            if (!smoothPath || !areaPath) return null;
            return (
              <g key={s.id} style={{ opacity: isDim ? 0.14 : 1, transition: "opacity 180ms ease" }}>
                <motion.path
                  initial={false}
                  d={areaPath}
                  animate={{ d: areaPath }}
                  transition={{ duration: 0.34, ease: EASE.out }}
                  fill={`url(#porcelain-area-${s.id})`}
                />
                <motion.path
                  initial={false}
                  d={smoothPath}
                  animate={{ d: smoothPath }}
                  transition={{ duration: 0.34, ease: EASE.out }}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={1.75}
                  strokeLinecap="round"
                />
              </g>
            );
          })}

          {/* Направляющая курсора */}
          {hoverIdx !== null && (
            <g>
              <line
                x1={xOf(hoverIdx)}
                y1={padT}
                x2={xOf(hoverIdx)}
                y2={padT + chartH}
                stroke="rgba(20, 26, 23, 0.18)"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              {visibleSeries.map((s) => {
                if (isolatedGis && isolatedGis !== s.id) return null;
                return (
                  <circle
                    key={`dot-${s.id}`}
                    cx={xOf(hoverIdx)}
                    cy={yOf(hourlyData[hoverIdx][s.id])}
                    r={3.5}
                    fill="#FFFFFF"
                    stroke={s.color}
                    strokeWidth={2}
                  />
                );
              })}
            </g>
          )}

          {/* Невидимые зоны наведения */}
          {hourlyData.map((pt, i) => {
            const x = xOf(i);
            const sliceW = chartW / Math.max(1, hourlyData.length - 1);
            return (
              <rect
                key={`hit-${pt.hour}`}
                x={Math.max(padL, x - sliceW / 2)}
                y={padT}
                width={sliceW}
                height={chartH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
              />
            );
          })}
        </svg>

        {/* Тултип */}
        {hoveredPoint && hoverIdx !== null && (
          <div
            style={{
              left: `${Math.min(72, Math.max(4, (hoverIdx / Math.max(1, hourlyData.length - 1)) * 78))}%`,
            }}
            className="porcelain-elevated pointer-events-none absolute top-1 z-20 min-w-[144px] rounded-[10px] px-3 py-2 text-[11.5px]"
          >
            <div className="mb-1 font-mono-num text-[11px] font-medium text-[#141A17]">
              {hoveredPoint.hour}
            </div>
            <div className="space-y-0.5">
              {visibleSeries.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 text-[#4F5B54]">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: s.color }} />
                    {s.label}
                  </span>
                  <span className="font-mono-num font-medium text-[#141A17]">
                    {hoveredPoint[s.id].toLocaleString("ru-RU")}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
