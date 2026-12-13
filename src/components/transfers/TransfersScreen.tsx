import { useMemo } from "react";
import { motion } from "framer-motion";
import { Plus, Wrench } from "lucide-react";
import { KlArrowRight, KlRefreshCw } from "@/components/icons";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { GisAssetIcon } from "@/components/ui/GisAssetIcon";
import { PAGE_VARIANTS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { GisId } from "@/types/etl";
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

export function TransfersScreen() {
  const {
    profile,
    transfers,
    activeTransferId,
    setActiveTransferId,
    syncTransferNow,
    gisNodes,
    setScreen,
    setDiagnosticsOpen,
  } = useAgro();

  const visibleTransfers = useMemo(
    () => transfers.filter((t) => profile === "all" || t.profile === "all" || t.profile === profile),
    [transfers, profile]
  );

  const visibleGis = useMemo(
    () => gisNodes.filter((g) => g.profiles.includes(profile)),
    [gisNodes, profile]
  );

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
          <h1 className="font-display text-[20px] font-semibold text-[#ECEEF2]">Трансферы</h1>
          <span className="rounded-[6px] bg-white/[0.06] px-2 py-0.5 font-mono-num text-[11.5px] text-[#8A8F98]">
            {visibleTransfers.length}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDiagnosticsOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-white/[0.09] bg-white/[0.03] px-3 text-[12px] font-medium text-[#94A3B8] transition hover:border-white/[0.16] hover:text-[#ECEEF2]"
          >
            <Wrench className="h-3.5 w-3.5" />
            <span>Тест отказа / Нагрузка</span>
          </button>
          <button
            type="button"
            onClick={() => setScreen("endpoints")}
            className="btn-agro-primary inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3.5 text-[12px] font-medium text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Подключить источник</span>
          </button>
        </div>
      </div>

      {/* Unified 4-Metric Hairline Telemetry Rail (Linear / Yandex Monitoring style) */}
      <section
        onMouseMove={spotlightMove}
        className="spotlight-border dark-surface grid grid-cols-2 divide-x divide-y divide-white/[0.07] rounded-[14px] lg:grid-cols-4 lg:divide-y-0"
      >
        <div className="p-4">
          <div className="text-[11px] font-medium text-[#8A8F98]">Перенесено в ФГИС</div>
          <div className="mt-1 font-display text-[22px] font-semibold text-[#ECEEF2]">
            <AnimatedNumber value={total24h} />
          </div>
          <div className="mt-0.5 text-[11px] text-[#565860]">партий, СДИЗ, ВСД и контуров</div>
        </div>

        <div className="p-4">
          <div className="text-[11px] font-medium text-[#8A8F98]">Средний лаг CDC</div>
          <div className="mt-1 font-display text-[22px] font-semibold text-[#ECEEF2]">
            <AnimatedNumber value={avgLag} suffix=" мс" />
          </div>
          <div className="mt-0.5 text-[11px] text-[#34D399]">SLA &lt; 2 000 мс · в норме</div>
        </div>

        <div className="p-4">
          <div className="text-[11px] font-medium text-[#8A8F98]">Исключено двойных вводов</div>
          <div className="mt-1 font-display text-[22px] font-semibold text-[#34D399]">
            <AnimatedNumber value={savedOps} />
          </div>
          <div className="mt-0.5 text-[11px] text-[#565860]">
            ~{savedHours.toLocaleString("ru-RU")} ч ручной работы операторов
          </div>
        </div>

        <div className="p-4">
          <div className="text-[11px] font-medium text-[#8A8F98]">Буфер Outbox / Карантин</div>
          <div className="mt-1 flex items-baseline gap-2 font-display text-[22px] font-semibold text-[#ECEEF2]">
            <AnimatedNumber value={totalQueued} />
            <span className="font-mono-num text-[12px] font-normal text-[#8A8F98]">в очереди</span>
          </div>
          <div className="mt-0.5 text-[11px] text-[#565860]">
            {totalQueued > 0 ? "Автодосылка при восстановлении ГИС" : "Потерь данных: 0"}
          </div>
        </div>
      </section>

      {/* Clean Architectural Dark Flow Strip (Vercel / Stripe optical precision, ZERO cartoon badges) */}
      <section
        onMouseMove={spotlightMove}
        className="spotlight-border dark-surface relative overflow-hidden rounded-[14px] px-5 py-4"
      >
        <div className="mb-3 flex items-center justify-between text-[11px]">
          <span className="font-semibold uppercase tracking-wider text-[#565860]">
            Сквозная топология N + M (1 ввод в 1С → {visibleGis.length} отраслевых ГИС)
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono-num text-[#34D399]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#10D683] shadow-[0_0_6px_rgba(16,214,131,0.6)]" />
            CDC Replication Active
          </span>
        </div>

        <div className="grid grid-cols-1 items-center gap-3 lg:grid-cols-[1fr_52px_228px_52px_252px] xl:grid-cols-[1fr_72px_236px_72px_276px]">
          {/* Left: Sources */}
          <div className="flex flex-wrap items-center gap-1.5">
            {["1С:Агрокомплекс", "Весовая КПП-1", "Агроскаутинг", "СЕЛЭКС / RFID"].map((s) => (
              <span
                key={s}
                className="whitespace-nowrap rounded-[8px] border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[11.5px] font-medium text-[#CBD5E1]"
              >
                {s}
              </span>
            ))}
          </div>

          {/* Left Optical Pulse Line */}
          <svg viewBox="0 0 90 24" className="hidden h-6 w-full lg:block" aria-hidden="true">
            <defs>
              <linearGradient id="pulseL" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#16A23A" stopOpacity="0" />
                <stop offset="50%" stopColor="#10D683" />
                <stop offset="100%" stopColor="#2DF9FC" stopOpacity="0" />
              </linearGradient>
            </defs>
            <line x1="0" y1="12" x2="90" y2="12" stroke="rgba(255,255,255,0.1)" strokeWidth="1.5" />
            <motion.line
              x1="0"
              y1="12"
              x2="90"
              y2="12"
              stroke="url(#pulseL)"
              strokeWidth="2.5"
              strokeLinecap="round"
              initial={{ pathLength: 0.35, pathOffset: 0 }}
              animate={{ pathOffset: [0, 1] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: "linear" }}
            />
          </svg>

          {/* Center Core */}
          <div className="flex items-center gap-3 rounded-[12px] border border-[#10D683]/25 bg-[#10D683]/[0.06] px-3.5 py-2.5">
            <GisAssetIcon id="agroshina" size={32} />
            <div className="min-w-0 leading-tight">
              <div className="whitespace-nowrap font-display text-[13px] font-semibold text-[#ECEEF2]">
                Ядро АгроШина
              </div>
              <div className="whitespace-nowrap font-mono-num text-[10.5px] text-[#8A8F98]">
                MDM · ФЛК · Outbox · УКЭП
              </div>
            </div>
          </div>

          {/* Right Optical Pulse Line */}
          <svg viewBox="0 0 90 24" className="hidden h-6 w-full lg:block" aria-hidden="true">
            <line x1="0" y1="12" x2="90" y2="12" stroke="rgba(255,255,255,0.1)" strokeWidth="1.5" />
            <motion.line
              x1="0"
              y1="12"
              x2="90"
              y2="12"
              stroke="url(#pulseL)"
              strokeWidth="2.5"
              strokeLinecap="round"
              initial={{ pathLength: 0.35, pathOffset: 0 }}
              animate={{ pathOffset: [0, 1] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: "linear", delay: 0.4 }}
            />
          </svg>

          {/* Right: 4 Nano Banana GIS Targets (2x2 crisp grid, zero truncation) */}
          <div className="grid grid-cols-2 gap-1.5">
            {visibleGis.map((g) => (
              <div
                key={g.id}
                className={`flex items-center gap-2 rounded-[9px] border px-2.5 py-1.5 transition ${
                  g.health === "down"
                    ? "border-red-500/30 bg-red-500/10"
                    : g.health === "throttled"
                    ? "border-amber-500/30 bg-amber-500/10"
                    : "border-white/[0.08] bg-white/[0.025]"
                }`}
              >
                <GisAssetIcon id={g.id} size={22} className="rounded-[6px]" />
                <div className="min-w-0 leading-tight">
                  <div className="whitespace-nowrap text-[11.5px] font-medium text-[#ECEEF2]">
                    {GIS_SHORT[g.id]}
                  </div>
                  <div className="whitespace-nowrap font-mono-num text-[10px] text-[#8A8F98]">
                    {g.health === "down" ? "503" : `${g.latencyMs}ms`}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Main Yandex Data Transfer Pipelines Table */}
      <section className="dark-surface overflow-hidden rounded-[14px]">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
          <div className="text-[13px] font-semibold text-[#ECEEF2]">Активные пайплайны репликации</div>
          <span className="text-[11.5px] text-[#565860]">Клик по строке — логи и управление</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="h-[36px] border-b border-white/[0.07] bg-white/[0.015] text-[11px] font-medium uppercase tracking-wider text-[#8A8F98]">
                <th className="whitespace-nowrap px-4">Трансфер / ID</th>
                <th className="whitespace-nowrap px-3">Статус</th>
                <th className="whitespace-nowrap px-3">Маршрут (Источник → ФГИС)</th>
                <th className="whitespace-nowrap px-3">Режим</th>
                <th className="whitespace-nowrap px-3 text-right">Лаг</th>
                <th className="whitespace-nowrap px-3 text-right">Перенесено</th>
                <th className="whitespace-nowrap px-4 text-right">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-[13px]">
              {visibleTransfers.map((tr) => (
                <tr
                  key={tr.id}
                  onClick={() => setActiveTransferId(tr.id)}
                  className="group cursor-pointer transition-colors hover:bg-[#1B1D22]"
                >
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#ECEEF2] group-hover:text-white">
                      {tr.name}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-num text-[11px] text-[#565860]">
                      <span className="whitespace-nowrap text-[#8A8F98]">{tr.code}</span>
                      <span>·</span>
                      <span className="whitespace-nowrap">{tr.schedule}</span>
                    </div>
                  </td>

                  <td className="whitespace-nowrap px-3 py-3">
                    {tr.status === "active" ? (
                      <span className="inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[#10D683]/22 bg-[#16A23A]/12 px-2 text-[11.5px] font-medium text-[#34D399]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#10D683]" />
                        Active
                      </span>
                    ) : tr.status === "syncing" ? (
                      <span className="inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-sky-400/25 bg-sky-500/12 px-2 text-[11.5px] font-medium text-sky-400">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-400" />
                        Syncing
                      </span>
                    ) : tr.status === "degraded" ? (
                      <span className="inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-red-400/25 bg-red-500/12 px-2 text-[11.5px] font-medium text-red-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                        Outbox 503
                      </span>
                    ) : (
                      <span className="inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-white/10 bg-white/[0.05] px-2 text-[11.5px] font-medium text-[#8A8F98]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#565860]" />
                        Paused
                      </span>
                    )}
                  </td>

                  <td className="whitespace-nowrap px-3 py-3">
                    <div className="flex items-center gap-2 text-[12px] text-[#94A3B8]">
                      <span className="max-w-[132px] truncate">{tr.sourceLabels[0]}</span>
                      <KlArrowRight size={12} className="shrink-0 text-[#565860]" />
                      <div className="flex items-center gap-1.5">
                        {tr.targetGis.map((gid) => (
                          <span
                            key={gid}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-[6px] border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5 text-[11px] text-[#ECEEF2]"
                          >
                            <GisAssetIcon id={gid} size={15} className="rounded-[4px]" />
                            {GIS_SHORT[gid]}
                          </span>
                        ))}
                      </div>
                    </div>
                  </td>

                  <td className="whitespace-nowrap px-3 py-3 text-[12px] text-[#8A8F98]">{tr.modeLabel}</td>

                  <td className="whitespace-nowrap px-3 py-3 text-right font-mono-num text-[12px] text-[#ECEEF2]">
                    {tr.status === "paused" ? "—" : `${tr.lagMs} ms`}
                  </td>

                  <td className="whitespace-nowrap px-3 py-3 text-right font-mono-num text-[12px] font-medium text-[#ECEEF2]">
                    {tr.totalTransferred.toLocaleString("ru-RU")}
                  </td>

                  <td
                    className="whitespace-nowrap px-4 py-3 text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      disabled={tr.status === "syncing"}
                      onClick={() => syncTransferNow(tr.id)}
                      className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-[7px] border border-white/[0.09] bg-white/[0.03] px-2.5 text-[11.5px] font-medium text-[#ECEEF2] transition hover:border-[#10D683]/40 hover:bg-[#16A23A]/15 hover:text-[#34D399] disabled:opacity-50"
                    >
                      <KlRefreshCw size={12} className={tr.status === "syncing" ? "animate-spin" : ""} />
                      <span>Синк</span>
                    </button>
                  </td>
                </tr>
              ))}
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
              <h3 className="font-display text-[14px] font-semibold text-[#ECEEF2]">
                Устранение двойного ввода
              </h3>
              <span className="rounded-[6px] border border-[#10D683]/22 bg-[#16A23A]/12 px-2 py-0.5 font-mono-num text-[11px] font-medium text-[#34D399]">
                1 → {activeMultiplier} ГИС
              </span>
            </div>
            <p className="mt-0.5 text-[11.5px] text-[#8A8F98]">
              Сравнение ручного дублирования операций в порталах и единого ETL-контура
            </p>

            <div className="mt-4 space-y-3">
              <div className="rounded-[10px] border border-white/[0.07] bg-white/[0.02] p-3">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[#8A8F98]">Ручной ввод (1С + {activeMultiplier} ГИС)</span>
                  <span className="font-mono-num font-medium text-red-400">
                    {(total24h * (1 + activeMultiplier)).toLocaleString("ru-RU")} опер.
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-white/[0.06]">
                  <div className="h-full w-full rounded-full bg-red-500/70" />
                </div>
              </div>

              <div className="rounded-[10px] border border-[#10D683]/20 bg-[#16A23A]/[0.07] p-3">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-medium text-[#ECEEF2]">АгроШина (1 запись в 1С)</span>
                  <span className="font-mono-num font-semibold text-[#34D399]">
                    {total24h.toLocaleString("ru-RU")} опер.
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-white/[0.06]">
                  <div
                    style={{ width: `${Math.round((1 / (1 + activeMultiplier)) * 100)}%` }}
                    className="h-full rounded-full bg-[#10D683]"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 divide-x divide-white/[0.07] rounded-[10px] border border-white/[0.07] bg-white/[0.02] py-2.5">
            <div className="px-3">
              <div className="text-[10.5px] text-[#565860]">Экономия ФОТ / часов</div>
              <div className="mt-0.5 font-mono-num text-[16px] font-semibold text-[#ECEEF2]">
                {savedHours.toLocaleString("ru-RU")} ч
              </div>
            </div>
            <div className="px-3">
              <div className="text-[10.5px] text-[#565860]">Снижение дублей</div>
              <div className="mt-0.5 font-mono-num text-[16px] font-semibold text-[#34D399]">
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
