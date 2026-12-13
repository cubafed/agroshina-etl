import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Pause, Play, RotateCcw, Wrench } from "lucide-react";
import { KlX } from "@/components/icons";
import { GisAssetIcon } from "@/components/ui/GisAssetIcon";
import { SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { GisHealth, VolumePreset } from "@/types/etl";

export function DiagnosticsModal() {
  const {
    diagnosticsOpen,
    setDiagnosticsOpen,
    gisNodes,
    setGisHealth,
    volumePreset,
    setVolumePreset,
    runMode,
    setRunMode,
    runStatus,
    processedRows,
    startOrResumeRun,
    pauseRun,
    resetRun,
  } = useAgro();

  const pct = volumePreset > 0 ? Math.min(100, Math.round((processedRows / volumePreset) * 100)) : 0;

  return createPortal(
    <AnimatePresence>
      {diagnosticsOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setDiagnosticsOpen(false)}
            className="fixed inset-0 z-[75] bg-[#0F1713]/22 backdrop-blur-[4px]"
          />
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={SPRINGS.snappy}
            className="liquid-glass-drawer fixed left-1/2 top-1/2 z-[80] w-[580px] max-w-[calc(100vw-24px)] -translate-x-1/2 -translate-y-1/2 rounded-[16px] p-5"
            role="dialog"
            aria-label="Инженерная диагностика и стресс-тестирование"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#0F1713]/[0.09] pb-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-[9px] border border-[#0F1713]/[0.11] bg-[#0F1713]/[0.045] text-[#16A23A]">
                  <Wrench className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="font-display text-[15px] font-semibold text-[#0F1713]">
                    Диагностика отказоустойчивости и нагрузки
                  </h2>
                  <p className="text-[11.5px] text-[#5B6B63]">
                    Тестирование Circuit Breaker, Outbox-очереди и пиковых нагрузок уборочной
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDiagnosticsOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#0F1713]/[0.09] text-[#5B6B63] transition hover:bg-[#0F1713]/[0.06] hover:text-[#0F1713]"
              >
                <KlX size={14} />
              </button>
            </div>

            {/* Section 1: GIS Failover / Outbox Test */}
            <div className="mt-4">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#7A8A82]">
                1. Тест отказа шлюзов ФГИС (Circuit Breaker → Outbox)
              </div>
              <div className="space-y-1.5">
                {gisNodes.map((g) => (
                  <div
                    key={g.id}
                    className="flex items-center justify-between gap-3 rounded-[10px] border border-[#0F1713]/[0.08] bg-white/65 px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <GisAssetIcon id={g.id} size={24} className="rounded-[6px]" />
                      <div>
                        <div className="text-[12.5px] font-medium text-[#0F1713]">{g.fullName}</div>
                        <div className="font-mono-num text-[10.5px] text-[#5B6B63]">
                          {g.health === "down" ? "503 Service Unavailable" : `${g.latencyMs} мс`}
                          {g.queuedCount > 0 && (
                            <span className="ml-2 text-amber-700">
                              · Outbox: {g.queuedCount.toLocaleString("ru-RU")}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="inline-flex rounded-[8px] border border-[#0F1713]/[0.08] bg-[#F0F5F2]/90 p-0.5">
                      {(
                        [
                          { h: "healthy", label: "Штатно" },
                          { h: "throttled", label: "Лимит 30%" },
                          { h: "down", label: "Сбой 503" },
                        ] as { h: GisHealth; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.h}
                          type="button"
                          onClick={() => setGisHealth(g.id, opt.h)}
                          className={`rounded-[6px] px-2 py-1 text-[11px] font-medium transition ${
                            g.health === opt.h
                              ? opt.h === "healthy"
                                ? "bg-emerald-500/20 text-[#0F7A32]"
                                : opt.h === "throttled"
                                ? "bg-amber-500/20 text-amber-700"
                                : "bg-red-500/20 text-red-600"
                              : "text-[#5B6B63] hover:text-[#0F1713]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Section 2: Peak Harvest Load Run */}
            <div className="mt-5 border-t border-[#0F1713]/[0.08] pt-4">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#7A8A82]">
                2. Нагрузочный прогон большого пакета (пик уборочной)
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#0F1713]/[0.08] bg-white/65 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-[8px] border border-[#0F1713]/[0.08] bg-[#F0F5F2]/90 p-0.5">
                    {([5000, 25000, 100000] as VolumePreset[]).map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setVolumePreset(v)}
                        className={`rounded-[6px] px-2.5 py-1 font-mono-num text-[11px] font-medium transition ${
                          volumePreset === v ? "bg-white shadow-xs text-[#0F1713]" : "text-[#5B6B63]"
                        }`}
                      >
                        {(v / 1000).toFixed(0)}k
                      </button>
                    ))}
                  </div>
                  <div className="inline-flex rounded-[8px] border border-[#0F1713]/[0.08] bg-[#F0F5F2]/90 p-0.5">
                    {(["stream", "batch"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setRunMode(m)}
                        className={`rounded-[6px] px-2.5 py-1 text-[11px] font-medium transition ${
                          runMode === m ? "bg-white shadow-xs text-[#0F1713]" : "text-[#5B6B63]"
                        }`}
                      >
                        {m === "stream" ? "CDC Поток" : "Батч ×500"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {runStatus === "running" ? (
                    <button
                      type="button"
                      onClick={pauseRun}
                      className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[#0F1713]/[0.15] bg-white shadow-xs px-3 text-[12px] font-medium text-[#0F1713]"
                    >
                      <Pause className="h-3.5 w-3.5" />
                      <span>Пауза {pct}%</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={startOrResumeRun}
                      className="btn-agro-primary inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3 text-[12px] font-medium text-white"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Запустить тест</span>
                    </button>
                  )}
                  {processedRows > 0 && (
                    <button
                      type="button"
                      onClick={resetRun}
                      className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#0F1713]/[0.11] text-[#5B6B63] hover:text-[#0F1713]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {processedRows > 0 && (
                <div className="mt-2.5">
                  <div className="mb-1 flex justify-between font-mono-num text-[11px] text-[#5B6B63]">
                    <span>Прогресс прогона</span>
                    <span className="text-[#0F7A32]">
                      {processedRows.toLocaleString("ru-RU")} / {volumePreset.toLocaleString("ru-RU")} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0F1713]/[0.07]">
                    <div
                      style={{ width: `${pct}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-[#16A23A] to-[#10D683] transition-all duration-200"
                    />
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}
