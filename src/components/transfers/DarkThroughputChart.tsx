import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useSpring } from "framer-motion";
import { SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { GisId } from "@/types/etl";

const SERIES: { id: GisId; label: string; color: string }[] = [
  { id: "zerno", label: "Зерно", color: "#F59E0B" },
  { id: "semena", label: "Семена", color: "#10D683" },
  { id: "zemlya", label: "Земля", color: "#38BDF8" },
  { id: "vetis", label: "ВетИС", color: "#818CF8" },
];

function smoothPath(pts: { x: number; y: number }[]) {
  if (pts.length === 0) return "";
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const cx = (pts[i].x + pts[i + 1].x) / 2;
    d += ` C ${cx} ${pts[i].y}, ${cx} ${pts[i + 1].y}, ${pts[i + 1].x} ${pts[i + 1].y}`;
  }
  return d;
}

export function DarkThroughputChart() {
  const { hourlyData, profile } = useAgro();
  const [isolated, setIsolated] = useState<GisId | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const visible = useMemo(() => {
    const allow: GisId[] =
      profile === "crop"
        ? ["zerno", "semena", "zemlya"]
        : profile === "livestock"
        ? ["vetis"]
        : ["zerno", "semena", "zemlya", "vetis"];
    return SERIES.filter((s) => allow.includes(s.id));
  }, [profile]);

  const W = 640;
  const H = 205;
  const pad = { top: 14, right: 14, bottom: 26, left: 40 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const maxVal = useMemo(() => {
    let m = 1000;
    hourlyData.forEach((pt) => {
      visible.forEach((s) => {
        if (isolated && isolated !== s.id) return;
        if (pt[s.id] > m) m = pt[s.id];
      });
    });
    return Math.ceil((m * 1.15) / 500) * 500;
  }, [hourlyData, visible, isolated]);

  const xFor = (i: number) => pad.left + (i / Math.max(1, hourlyData.length - 1)) * plotW;
  const yFor = (val: number) => pad.top + plotH - (val / maxVal) * plotH;
  const springX = useSpring(pad.left, SPRINGS.cursor);

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return;
    const relX = ((e.clientX - r.left) / r.width) * W;
    const clamped = Math.max(pad.left, Math.min(W - pad.right, relX));
    const idx = Math.round(((clamped - pad.left) / plotW) * (hourlyData.length - 1));
    setHoverIdx(idx);
    springX.set(xFor(idx));
  };

  const active = hoverIdx !== null ? hourlyData[hoverIdx] : null;
  const activeSum = active ? visible.reduce((a, s) => a + active[s.id], 0) : 0;

  return (
    <section
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
        e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
      }}
      className="spotlight-border dark-surface rounded-[14px] p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-[14px] font-semibold text-[#0F1713]">
            Пропускная способность по шлюзам ФГИС (24ч)
          </h3>
          <p className="text-[11.5px] text-[#5B6B63]">
            Документов в час · клик по легенде изолирует канал
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {visible.map((s) => {
            const dim = isolated !== null && isolated !== s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setIsolated((p) => (p === s.id ? null : s.id))}
                className={`inline-flex items-center gap-1.5 rounded-[7px] border px-2 py-1 text-[11px] font-medium transition ${
                  isolated === s.id
                    ? "border-[#0F1713]/[0.18] bg-[#0F1713]/[0.07] text-[#0F1713]"
                    : dim
                    ? "border-transparent bg-transparent text-[#7A8A82]"
                    : "border-[#0F1713]/[0.08] bg-white/65 text-[#5B6B63] hover:text-[#0F1713]"
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                {s.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="h-[205px] w-full select-none overflow-visible"
          onMouseMove={onMove}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            {visible.map((s) => (
              <linearGradient key={s.id} id={`dk-area-${s.id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity="0.22" />
                <stop offset="100%" stopColor={s.color} stopOpacity="0.0" />
              </linearGradient>
            ))}
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = pad.top + plotH * (1 - t);
            const val = Math.round(maxVal * t);
            return (
              <g key={t}>
                <line
                  x1={pad.left}
                  x2={W - pad.right}
                  y1={y}
                  y2={y}
                  stroke="rgba(15,23,19,0.08)"
                  strokeDasharray={t === 0 ? undefined : "3 4"}
                />
                <text
                  x={pad.left - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#7A8A82"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val}
                </text>
              </g>
            );
          })}

          {hourlyData.map((pt, i) =>
            i % 2 === 0 || i === hourlyData.length - 1 ? (
              <text
                key={pt.hour}
                x={xFor(i)}
                y={H - 5}
                textAnchor="middle"
                fill={i === hourlyData.length - 1 ? "#34D399" : "#565860"}
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {pt.hour}
              </text>
            ) : null
          )}

          {visible.map((s) => {
            const hide = isolated !== null && isolated !== s.id;
            const pts = hourlyData.map((pt, i) => ({ x: xFor(i), y: yFor(pt[s.id]) }));
            const line = smoothPath(pts);
            const area = `${line} L ${pts[pts.length - 1].x} ${pad.top + plotH} L ${pts[0].x} ${pad.top + plotH} Z`;
            return (
              <motion.g key={s.id} animate={{ opacity: hide ? 0.08 : 1 }} transition={{ duration: 0.18 }}>
                <path d={area} fill={`url(#dk-area-${s.id})`} />
                <motion.path
                  d={line}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={isolated === s.id ? 2.4 : 1.8}
                  strokeLinecap="round"
                  initial={{ pathLength: 0.3, opacity: 0.4 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.55 }}
                />
              </motion.g>
            );
          })}

          {hoverIdx !== null && active && (
            <g>
              <motion.line
                x1={springX}
                x2={springX}
                y1={pad.top}
                y2={pad.top + plotH}
                stroke="rgba(15,23,19,0.28)"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              {visible.map((s) => {
                if (isolated !== null && isolated !== s.id) return null;
                return (
                  <circle
                    key={`d-${s.id}`}
                    cx={xFor(hoverIdx)}
                    cy={yFor(active[s.id])}
                    r={3.5}
                    fill={s.color}
                    stroke="#FFFFFF"
                    strokeWidth={1.6}
                  />
                );
              })}
            </g>
          )}
        </svg>

        <AnimatePresence>
          {hoverIdx !== null && active && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={SPRINGS.snappy}
              style={{
                left: `${Math.min(72, Math.max(4, (hoverIdx / (hourlyData.length - 1)) * 78))}%`,
              }}
              className="liquid-glass-drawer pointer-events-none absolute top-2 z-20 w-[195px] rounded-[11px] p-2.5"
            >
              <div className="mb-1.5 flex items-center justify-between border-b border-[#0F1713]/[0.09] pb-1 font-mono-num text-[11px]">
                <span className="text-[#0F7A32]">{active.hour}</span>
                <span className="font-semibold text-[#0F1713]">{activeSum.toLocaleString("ru-RU")}</span>
              </div>
              <div className="space-y-1">
                {visible.map((s) => (
                  <div key={s.id} className="flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1.5 text-[#5B6B63]">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: s.color }} />
                      {s.label}
                    </span>
                    <span className="font-mono-num text-[#0F1713]">
                      {active[s.id].toLocaleString("ru-RU")}
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
