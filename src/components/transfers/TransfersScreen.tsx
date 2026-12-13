import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowUpDown, Plus, Wrench } from "lucide-react";
import { KlArrowRight, KlRefreshCw } from "@/components/icons";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { CopyBadge } from "@/components/ui/CopyBadge";
import { GisAssetIcon } from "@/components/ui/GisAssetIcon";
import { PAGE_VARIANTS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { GisId, SourceId } from "@/types/etl";
import { DarkThroughputChart } from "./DarkThroughputChart";
import { TransferDetailDrawer } from "./TransferDetailDrawer";

function spotlightMove(e: React.MouseEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
}

const GIS_SHORT: Record<GisId, string> = {
  zerno: "Зерно",
  semena: "Семена",
  zemlya: "ЕФИС",
  vetis: "ВетИС",
};

const BUS_SOURCES: { id: SourceId; label: string; match: string }[] = [
  { id: "1c_erp", label: "1С:Агрокомплекс", match: "1с" },
  { id: "scales", label: "Весовая КПП-1", match: "весов" },
  { id: "scouting", label: "Агроскаутинг", match: "скаутинг" },
  { id: "rfid_farm", label: "СЕЛЭКС / RFID", match: "селэкс" },
];

function extractSourceIds(labels: string[]): SourceId[] {
  const joined = labels.join(" ").toLowerCase();
  const matched = BUS_SOURCES.filter((s) => joined.includes(s.match)).map((s) => s.id);
  return matched.length > 0 ? matched : ["1c_erp"];
}

type SortField = "none" | "lag" | "total";

export function TransfersScreen() {
  const {
    profile,
    transfers,
    activeTransferId,
    setActiveTransferId,
    syncTransferNow,
    gisNodes,
    setCreateTransferOpen,
    setDiagnosticsOpen,
  } = useAgro();

  const [hoveredTrId, setHoveredTrId] = useState<string | null>(null);
  const [pinnedGis, setPinnedGis] = useState<GisId | null>(null);
  const [pinnedSource, setPinnedSource] = useState<SourceId | null>(null);
  const [sortField, setSortField] = useState<SortField>("none");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [compact, setCompact] = useState(false);
  const [focusedIdx, setFocusedIdx] = useState<number>(-1);

  const visibleTransfers = useMemo(() => {
    let list = transfers.filter((t) => {
      if (profile !== "all" && t.profile !== "all" && t.profile !== profile) return false;
      if (pinnedGis && !t.targetGis.includes(pinnedGis)) return false;
      if (pinnedSource && !extractSourceIds(t.sourceLabels).includes(pinnedSource)) return false;
      return true;
    });
    if (sortField !== "none") {
      list = [...list].sort((a, b) => {
        const av = sortField === "lag" ? a.lagMs : a.totalTransferred;
        const bv = sortField === "lag" ? b.lagMs : b.totalTransferred;
        return sortDir === "asc" ? av - bv : bv - av;
      });
    }
    return list;
  }, [transfers, profile, pinnedGis, pinnedSource, sortField, sortDir]);

  // Keyboard J / K / Enter row navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.metaKey || e.ctrlKey || e.altKey || visibleTransfers.length === 0) return;

      if (e.key.toLowerCase() === "j") {
        e.preventDefault();
        setFocusedIdx((i) => Math.min(visibleTransfers.length - 1, i + 1));
      } else if (e.key.toLowerCase() === "k") {
        e.preventDefault();
        setFocusedIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "Enter" && focusedIdx >= 0 && visibleTransfers[focusedIdx]) {
        e.preventDefault();
        setActiveTransferId(visibleTransfers[focusedIdx].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visibleTransfers, focusedIdx, setActiveTransferId]);

  const visibleGis = useMemo(
    () => gisNodes.filter((g) => g.profiles.includes(profile)),
    [gisNodes, profile]
  );

  // Interactive topology highlighting derived from hovered row or pinned GIS/source
  const hoveredTr = useMemo(
    () => transfers.find((t) => t.id === hoveredTrId) ?? null,
    [transfers, hoveredTrId]
  );

  const highlightActive = Boolean(hoveredTr || pinnedGis || pinnedSource);
  const activeSourceSet = useMemo(() => {
    if (hoveredTr) return new Set<SourceId>(extractSourceIds(hoveredTr.sourceLabels));
    if (pinnedSource) return new Set<SourceId>([pinnedSource]);
    if (pinnedGis) {
      return new Set<SourceId>(
        transfers
          .filter((t) => t.targetGis.includes(pinnedGis))
          .flatMap((t) => extractSourceIds(t.sourceLabels))
      );
    }
    return null;
  }, [hoveredTr, pinnedSource, pinnedGis, transfers]);

  const activeGisSet = useMemo(() => {
    if (hoveredTr) return new Set<GisId>(hoveredTr.targetGis);
    if (pinnedGis) return new Set<GisId>([pinnedGis]);
    if (pinnedSource) {
      return new Set<GisId>(
        transfers
          .filter((t) => extractSourceIds(t.sourceLabels).includes(pinnedSource))
          .flatMap((t) => t.targetGis)
      );
    }
    return null;
  }, [hoveredTr, pinnedGis, pinnedSource, transfers]);

  const toggleSort = (field: SortField) => {
    if (sortField !== field) {
      setSortField(field);
      setSortDir("desc");
    } else if (sortDir === "desc") {
      setSortDir("asc");
    } else {
      setSortField("none");
    }
  };

  const total24h = visibleTransfers.reduce((a, t) => a + t.totalTransferred, 0);
  const avgLag = visibleTransfers.length
    ? Math.round(visibleTransfers.reduce((a, t) => a + t.lagMs, 0) / visibleTransfers.length)
    : 0;
  const totalQueued = visibleGis.reduce((a, g) => a + g.queuedCount, 0);
  const activeMultiplier = Math.max(1, visibleGis.length);
  const savedOps = total24h * activeMultiplier;
  const savedHours = Math.round((savedOps * 3.2) / 60);

  const selectedTransfer = useMemo(
    () => transfers.find((t) => t.id === activeTransferId) ?? null,
    [transfers, activeTransferId]
  );

  return (
    <motion.div
      variants={PAGE_VARIANTS}
      initial="initial"
      animate="animate"
      exit="exit"
      className="space-y-4"
    >
      {/* Page Action Header (Yandex Data Transfer style) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="font-display text-[20px] font-semibold text-[#0F1713]">Трансферы</h1>
          <span className="rounded-[6px] bg-[#0F1713]/[0.055] px-2 py-0.5 font-mono-num text-[11.5px] text-[#5B6B63]">
            {visibleTransfers.length}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDiagnosticsOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[#0F1713]/[0.10] bg-white/70 px-3 text-[12px] font-medium text-[#4A5A52] transition hover:border-[#0F1713]/[0.20] hover:text-[#0F1713]"
          >
            <Wrench className="h-3.5 w-3.5" />
            <span>Тест отказа / Нагрузка</span>
          </button>
          <button
            type="button"
            onClick={() => setCreateTransferOpen(true)}
            className="btn-agro-primary inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3.5 text-[12px] font-medium text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Создать трансфер</span>
          </button>
        </div>
      </div>

      {/* Unified 4-Metric Hairline Telemetry Rail */}
      <section
        onMouseMove={spotlightMove}
        className="spotlight-border dark-surface grid grid-cols-2 divide-x divide-y divide-[#0F1713]/[0.08] rounded-[14px] lg:grid-cols-4 lg:divide-y-0"
      >
        <div className="p-4">
          <div className="text-[11px] font-medium text-[#5B6B63]">Перенесено в ФГИС</div>
          <div className="mt-1 font-display text-[22px] font-semibold text-[#0F1713]">
            <AnimatedNumber value={total24h} />
          </div>
          <div className="mt-0.5 text-[11px] text-[#7A8A82]">партий, СДИЗ, ВСД и контуров</div>
        </div>

        <div className="p-4">
          <div className="text-[11px] font-medium text-[#5B6B63]">Средний лаг CDC</div>
          <div className="mt-1 font-display text-[22px] font-semibold text-[#0F1713]">
            <AnimatedNumber value={avgLag} suffix=" мс" />
          </div>
          <div className="mt-0.5 text-[11px] text-[#0F7A32]">SLA &lt; 2 000 мс · в норме</div>
        </div>

        <div className="p-4">
          <div className="text-[11px] font-medium text-[#5B6B63]">Исключено двойных вводов</div>
          <div className="mt-1 font-display text-[22px] font-semibold text-[#0F7A32]">
            <AnimatedNumber value={savedOps} />
          </div>
          <div className="mt-0.5 text-[11px] text-[#7A8A82]">
            ~{savedHours.toLocaleString("ru-RU")} ч ручной работы операторов
          </div>
        </div>

        <div className="p-4">
          <div className="text-[11px] font-medium text-[#5B6B63]">Буфер Outbox / Карантин</div>
          <div className="mt-1 flex items-baseline gap-2 font-display text-[22px] font-semibold text-[#0F1713]">
            <AnimatedNumber value={totalQueued} />
            <span className="font-mono-num text-[12px] font-normal text-[#5B6B63]">в очереди</span>
          </div>
          <div className="mt-0.5 text-[11px] text-[#7A8A82]">
            {totalQueued > 0 ? "Автодосылка при восстановлении ГИС" : "Потерь данных: 0"}
          </div>
        </div>
      </section>

      {/* Interactive Architectural Dark Flow Strip (hover/click highlights active route) */}
      <section
        onMouseMove={spotlightMove}
        className="spotlight-border dark-surface relative overflow-hidden rounded-[14px] px-5 py-4"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2">
            <span className="font-semibold uppercase tracking-wider text-[#7A8A82]">
              Сквозная топология N + M (1 ввод в 1С → {visibleGis.length} отраслевых ГИС)
            </span>
            {(pinnedGis || pinnedSource) && (
              <button
                type="button"
                onClick={() => {
                  setPinnedGis(null);
                  setPinnedSource(null);
                }}
                className="rounded-[5px] border border-[#16A23A]/30 bg-[#16A23A]/15 px-1.5 py-0.5 font-mono-num text-[10px] text-[#0F7A32] hover:bg-[#16A23A]/25"
              >
                Сбросить фильтр маршрута ×
              </button>
            )}
          </div>
          <span className="inline-flex items-center gap-1.5 font-mono-num text-[#0F7A32]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#16A23A] shadow-[0_0_6px_rgba(16,214,131,0.6)]" />
            {hoveredTr ? `Маршрут ${hoveredTr.code}` : "CDC Replication Active"}
          </span>
        </div>

        <div className="grid grid-cols-1 items-center gap-3 lg:grid-cols-[1fr_52px_228px_52px_252px] xl:grid-cols-[1fr_68px_236px_68px_276px]">
          {/* Left: Clickable Sources with v2 Nano Banana Icons */}
          <div className="grid grid-cols-2 gap-1.5">
            {BUS_SOURCES.map((s) => {
              const isMatch = !activeSourceSet || activeSourceSet.has(s.id);
              const isPinned = pinnedSource === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setPinnedSource((cur) => (cur === s.id ? null : s.id))}
                  className={`flex items-center gap-2 whitespace-nowrap rounded-[10px] border px-2.5 py-1.5 text-left text-[11.5px] font-medium transition ${
                    isPinned || (highlightActive && isMatch)
                      ? "border-[#16A23A]/45 bg-[#16A23A]/12 text-[#0F1713] shadow-[0_6px_18px_rgba(22,162,58,0.14)]"
                      : highlightActive
                      ? "border-[#0F1713]/[0.06] bg-white/40 text-[#7A8A82] opacity-40"
                      : "border-[#0F1713]/[0.09] bg-white/80 text-[#28362F] hover:border-[#16A23A]/35 hover:bg-white"
                  }`}
                >
                  <GisAssetIcon id={s.id} size={20} className="rounded-[6px]" />
                  <span className="truncate">{s.label}</span>
                </button>
              );
            })}
          </div>

          {/* Left Optical Pulse Line */}
          <svg viewBox="0 0 90 24" className="hidden h-6 w-full lg:block" aria-hidden="true">
            <defs>
              <linearGradient id="pulseL" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#16A23A" stopOpacity="0" />
                <stop offset="50%" stopColor="#16A23A" />
                <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
              </linearGradient>
            </defs>
            <line
              x1="0"
              y1="12"
              x2="90"
              y2="12"
              stroke={highlightActive ? "rgba(22,162,58,0.42)" : "rgba(15,23,19,0.12)"}
              strokeWidth="1.5"
            />
            <motion.line
              x1="0"
              y1="12"
              x2="90"
              y2="12"
              stroke="url(#pulseL)"
              strokeWidth="2.8"
              strokeLinecap="round"
              initial={{ pathLength: 0.35, pathOffset: 0 }}
              animate={{ pathOffset: [0, 1] }}
              transition={{ duration: highlightActive ? 1.05 : 1.75, repeat: Infinity, ease: "linear" }}
            />
          </svg>

          {/* Center Core */}
          <div
            className={`flex items-center gap-3 rounded-[14px] border px-3.5 py-2.5 transition ${
              highlightActive
                ? "border-[#16A23A]/45 bg-emerald-50/90 shadow-[0_10px_28px_rgba(22,162,58,0.16)]"
                : "border-[#16A23A]/25 bg-white/85 shadow-[0_8px_22px_rgba(22,162,58,0.08)]"
            }`}
          >
            <GisAssetIcon id="agroshina" size={32} />
            <div className="min-w-0 leading-tight">
              <div className="whitespace-nowrap font-display text-[13px] font-semibold text-[#0F1713]">
                Ядро АгроШина
              </div>
              <div className="whitespace-nowrap font-mono-num text-[10.5px] text-[#5B6B63]">
                MDM · ФЛК · Outbox · УКЭП
              </div>
            </div>
          </div>

          {/* Right Optical Pulse Line */}
          <svg viewBox="0 0 90 24" className="hidden h-6 w-full lg:block" aria-hidden="true">
            <line
              x1="0"
              y1="12"
              x2="90"
              y2="12"
              stroke={highlightActive ? "rgba(22,162,58,0.42)" : "rgba(15,23,19,0.12)"}
              strokeWidth="1.5"
            />
            <motion.line
              x1="0"
              y1="12"
              x2="90"
              y2="12"
              stroke="url(#pulseL)"
              strokeWidth="2.8"
              strokeLinecap="round"
              initial={{ pathLength: 0.35, pathOffset: 0 }}
              animate={{ pathOffset: [0, 1] }}
              transition={{ duration: highlightActive ? 1.1 : 1.8, repeat: Infinity, ease: "linear", delay: 0.4 }}
            />
          </svg>

          {/* Right: 4 Interactive Nano Banana GIS Targets (2x2 crisp grid) */}
          <div className="grid grid-cols-2 gap-1.5">
            {visibleGis.map((g) => {
              const isMatch = !activeGisSet || activeGisSet.has(g.id);
              const isPinned = pinnedGis === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setPinnedGis((cur) => (cur === g.id ? null : g.id))}
                  className={`flex items-center gap-2 rounded-[9px] border px-2.5 py-1.5 text-left transition ${
                    g.health === "down"
                      ? "border-red-500/30 bg-red-500/10"
                      : isPinned || (highlightActive && isMatch)
                      ? "border-[#16A23A]/45 bg-[#16A23A]/14 shadow-[0_0_12px_rgba(16,214,131,0.14)]"
                      : highlightActive
                      ? "border-[#0F1713]/[0.06] bg-[#0F1713]/[0.02] opacity-35"
                      : g.health === "throttled"
                      ? "border-amber-500/30 bg-amber-500/10"
                      : "border-[#0F1713]/[0.09] bg-white/65 hover:border-[#0F1713]/[0.22]"
                  }`}
                >
                  <GisAssetIcon id={g.id} size={22} className="rounded-[6px]" />
                  <div className="min-w-0 leading-tight">
                    <div className="whitespace-nowrap text-[11.5px] font-medium text-[#0F1713]">
                      {GIS_SHORT[g.id]}
                    </div>
                    <div className="whitespace-nowrap font-mono-num text-[10px] text-[#5B6B63]">
                      {g.health === "down" ? "503" : `${g.latencyMs}ms`}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Yandex Data Transfer Pipelines Table */}
      <section className="dark-surface overflow-hidden rounded-[14px]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0F1713]/[0.08] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-semibold text-[#0F1713]">Активные пайплайны репликации</span>
            <span className="hidden text-[11px] text-[#7A8A82] sm:inline">
              · Наведите строку для подсветки маршрута · J/K + Enter
            </span>
          </div>

          <div className="inline-flex rounded-[7px] border border-[#0F1713]/[0.09] bg-[#F0F5F2]/90 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setCompact(false)}
              className={`rounded-[5px] px-2 py-0.5 font-medium transition ${
                !compact ? "bg-white shadow-xs text-[#0F1713]" : "text-[#5B6B63]"
              }`}
            >
              Стандарт
            </button>
            <button
              type="button"
              onClick={() => setCompact(true)}
              className={`rounded-[5px] px-2 py-0.5 font-medium transition ${
                compact ? "bg-white shadow-xs text-[#0F1713]" : "text-[#5B6B63]"
              }`}
            >
              Компакт
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="h-[36px] border-b border-[#0F1713]/[0.08] bg-[#0F1713]/[0.02] text-[11px] font-medium uppercase tracking-wider text-[#5B6B63]">
                <th className="whitespace-nowrap px-4">Трансфер / ID</th>
                <th className="whitespace-nowrap px-3">Статус</th>
                <th className="whitespace-nowrap px-3">Маршрут (Источник → ФГИС)</th>
                <th className="whitespace-nowrap px-3">Режим</th>
                <th className="whitespace-nowrap px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("lag")}
                    className={`inline-flex items-center gap-1 uppercase transition hover:text-[#0F1713] ${
                      sortField === "lag" ? "text-[#0F7A32]" : ""
                    }`}
                  >
                    <span>Лаг</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="whitespace-nowrap px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("total")}
                    className={`inline-flex items-center gap-1 uppercase transition hover:text-[#0F1713] ${
                      sortField === "total" ? "text-[#0F7A32]" : ""
                    }`}
                  >
                    <span>Перенесено</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="whitespace-nowrap px-4 text-right">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0F1713]/[0.07] text-[13px]">
              {visibleTransfers.map((tr, idx) => {
                const isFocused = idx === focusedIdx;
                const isSyncing = tr.status === "syncing";
                const padY = compact ? "py-1.5" : "py-3";
                return (
                  <tr
                    key={tr.id}
                    onMouseEnter={() => setHoveredTrId(tr.id)}
                    onMouseLeave={() => setHoveredTrId(null)}
                    onClick={() => {
                      setFocusedIdx(idx);
                      setActiveTransferId(tr.id);
                    }}
                    className={`group cursor-pointer transition-colors ${
                      isSyncing
                        ? "bg-sky-500/[0.07]"
                        : isFocused
                        ? "bg-[#0F1713]/[0.045] ring-1 ring-inset ring-[#16A23A]/30"
                        : "hover:bg-[#16A23A]/[0.045]"
                    }`}
                  >
                    <td className={`px-4 ${padY}`}>
                      <div className="font-medium text-[#0F1713] group-hover:text-[#015421]">
                        {tr.name}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono-num text-[11px] text-[#7A8A82]">
                        <CopyBadge
                          value={tr.code}
                          className="-ml-1 text-[11px] text-[#5B6B63]"
                          title="Скопировать ID трансфера"
                        />
                        <span>·</span>
                        <span className="whitespace-nowrap">{tr.schedule}</span>
                      </div>
                    </td>

                    <td className={`whitespace-nowrap px-3 ${padY}`}>
                      {tr.status === "active" ? (
                        <span className="inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[#16A23A]/22 bg-[#16A23A]/12 px-2 text-[11.5px] font-medium text-[#0F7A32]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#16A23A]" />
                          Active
                        </span>
                      ) : tr.status === "syncing" ? (
                        <span className="inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-sky-400/25 bg-sky-500/12 px-2 text-[11.5px] font-medium text-sky-700">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-400" />
                          Syncing
                        </span>
                      ) : tr.status === "degraded" ? (
                        <span className="inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-red-400/25 bg-red-500/12 px-2 text-[11.5px] font-medium text-red-600">
                          <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                          Outbox 503
                        </span>
                      ) : (
                        <span className="inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[#0F1713]/[0.11] bg-[#0F1713]/[0.045] px-2 text-[11.5px] font-medium text-[#5B6B63]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#565860]" />
                          Paused
                        </span>
                      )}
                    </td>

                    <td className={`whitespace-nowrap px-3 ${padY}`}>
                      <div className="flex items-center gap-2 text-[12px] text-[#4A5A52]">
                        <span className="max-w-[132px] truncate">{tr.sourceLabels[0]}</span>
                        <KlArrowRight size={12} className="shrink-0 text-[#7A8A82]" />
                        <div className="flex items-center gap-1.5">
                          {tr.targetGis.map((gid) => (
                            <span
                              key={gid}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-[6px] border border-[#0F1713]/[0.09] bg-white/70 px-1.5 py-0.5 text-[11px] text-[#0F1713]"
                            >
                              <GisAssetIcon id={gid} size={15} className="rounded-[4px]" />
                              {GIS_SHORT[gid]}
                            </span>
                          ))}
                        </div>
                      </div>
                    </td>

                    <td className={`whitespace-nowrap px-3 text-[12px] text-[#5B6B63] ${padY}`}>
                      {tr.modeLabel}
                    </td>

                    <td className={`whitespace-nowrap px-3 text-right font-mono-num text-[12px] text-[#0F1713] ${padY}`}>
                      {tr.status === "paused" ? "—" : `${tr.lagMs} ms`}
                    </td>

                    <td className={`whitespace-nowrap px-3 text-right font-mono-num text-[12px] font-medium text-[#0F1713] ${padY}`}>
                      {tr.totalTransferred.toLocaleString("ru-RU")}
                    </td>

                    <td
                      className={`whitespace-nowrap px-4 text-right ${padY}`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={isSyncing}
                        onClick={() => syncTransferNow(tr.id)}
                        className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-[7px] border border-[#0F1713]/[0.10] bg-white/70 px-2.5 text-[11.5px] font-medium text-[#0F1713] transition hover:border-[#16A23A]/40 hover:bg-[#16A23A]/15 hover:text-[#015421] disabled:opacity-50"
                      >
                        <KlRefreshCw size={12} className={isSyncing ? "animate-spin text-sky-700" : ""} />
                        <span>{isSyncing ? "Синк..." : "Синк"}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bottom 12-Col Analytics & Double-Entry Impact */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <DarkThroughputChart />
        </div>

        <section
          onMouseMove={spotlightMove}
          className="spotlight-border dark-surface flex flex-col justify-between rounded-[14px] p-4 lg:col-span-5"
        >
          <div>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-[14px] font-semibold text-[#0F1713]">
                Устранение двойного ввода
              </h3>
              <span className="rounded-[6px] border border-[#16A23A]/22 bg-[#16A23A]/12 px-2 py-0.5 font-mono-num text-[11px] font-medium text-[#0F7A32]">
                1 → {activeMultiplier} ГИС
              </span>
            </div>
            <p className="mt-0.5 text-[11.5px] text-[#5B6B63]">
              Сравнение ручного дублирования операций в порталах и единого ETL-контура
            </p>

            <div className="mt-4 space-y-3">
              <div className="rounded-[10px] border border-[#0F1713]/[0.08] bg-[#0F1713]/[0.025] p-3">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[#5B6B63]">Ручной ввод (1С + {activeMultiplier} ГИС)</span>
                  <span className="font-mono-num font-medium text-red-600">
                    {(total24h * (1 + activeMultiplier)).toLocaleString("ru-RU")} опер.
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-[#0F1713]/[0.055]">
                  <div className="h-full w-full rounded-full bg-red-500/70" />
                </div>
              </div>

              <div className="rounded-[10px] border border-[#16A23A]/20 bg-[#16A23A]/[0.07] p-3">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-medium text-[#0F1713]">АгроШина (1 запись в 1С)</span>
                  <span className="font-mono-num font-semibold text-[#0F7A32]">
                    {total24h.toLocaleString("ru-RU")} опер.
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-[#0F1713]/[0.055]">
                  <div
                    style={{ width: `${Math.round((1 / (1 + activeMultiplier)) * 100)}%` }}
                    className="h-full rounded-full bg-[#16A23A]"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 divide-x divide-[#0F1713]/[0.08] rounded-[10px] border border-[#0F1713]/[0.08] bg-[#0F1713]/[0.025] py-2.5">
            <div className="px-3">
              <div className="text-[10.5px] text-[#7A8A82]">Экономия ФОТ / часов</div>
              <div className="mt-0.5 font-mono-num text-[16px] font-semibold text-[#0F1713]">
                {savedHours.toLocaleString("ru-RU")} ч
              </div>
            </div>
            <div className="px-3">
              <div className="text-[10.5px] text-[#7A8A82]">Снижение дублей</div>
              <div className="mt-0.5 font-mono-num text-[16px] font-semibold text-[#0F7A32]">
                −{Math.round((activeMultiplier / (1 + activeMultiplier)) * 100)}%
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Floating Dark Liquid Glass Transfer Inspector */}
      <TransferDetailDrawer
        transfer={selectedTransfer}
        onClose={() => setActiveTransferId(null)}
      />
    </motion.div>
  );
}
