import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Pause, Play } from "lucide-react";
import { KlRefreshCw, KlX } from "@/components/icons";
import { GisAssetIcon } from "@/components/ui/GisAssetIcon";
import { SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { TransferPipeline } from "@/types/etl";

interface TransferDetailDrawerProps {
  transfer: TransferPipeline | null;
  onClose: () => void;
}

export function TransferDetailDrawer({ transfer, onClose }: TransferDetailDrawerProps) {
  const { syncTransferNow, toggleTransferPause } = useAgro();

  return createPortal(
    <AnimatePresence>
      {transfer && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[4px]"
          />

          <motion.aside
            initial={{ x: "105%", opacity: 0.6 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "105%", opacity: 0.6 }}
            transition={SPRINGS.liquid}
            className="liquid-glass-drawer fixed bottom-3 right-3 top-3 z-50 flex w-[480px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-[18px]"
            aria-label={`Детали трансфера ${transfer.code}`}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="rounded-[6px] bg-white/[0.07] px-1.5 py-0.5 font-mono-num text-[11px] font-semibold text-[#34D399]">
                    {transfer.code}
                  </span>
                  <span className="rounded-[6px] border border-white/[0.08] px-1.5 py-0.5 text-[11px] text-[#8A8F98]">
                    {transfer.modeLabel}
                  </span>
                </div>
                <h3 className="mt-1.5 font-display text-[15px] font-semibold leading-snug text-[#ECEEF2]">
                  {transfer.name}
                </h3>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] text-[#8A8F98] transition hover:bg-white/[0.08] hover:text-[#ECEEF2]"
              >
                <KlX size={14} />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <p className="text-[12.5px] leading-relaxed text-[#94A3B8]">
                {transfer.description}
              </p>

              {/* Key Telemetry Grid */}
              <div className="grid grid-cols-3 divide-x divide-white/[0.07] rounded-[11px] border border-white/[0.07] bg-white/[0.025] py-3">
                <div className="px-3">
                  <div className="text-[10.5px] text-[#565860]">Лаг CDC</div>
                  <div className="mt-0.5 font-mono-num text-[14px] font-semibold text-[#ECEEF2]">
                    {transfer.lagMs} мс
                  </div>
                </div>
                <div className="px-3">
                  <div className="text-[10.5px] text-[#565860]">Всего перенесено</div>
                  <div className="mt-0.5 font-mono-num text-[14px] font-semibold text-[#ECEEF2]">
                    {transfer.totalTransferred.toLocaleString("ru-RU")}
                  </div>
                </div>
                <div className="px-3">
                  <div className="text-[10.5px] text-[#565860]">ФЛК First-Pass</div>
                  <div className="mt-0.5 font-mono-num text-[14px] font-semibold text-[#34D399]">
                    {transfer.flkPassPct}%
                  </div>
                </div>
              </div>

              {/* Route Breakdown */}
              <div className="rounded-[12px] border border-white/[0.07] bg-white/[0.02] p-3.5">
                <div className="mb-2 text-[10.5px] font-semibold uppercase tracking-wider text-[#565860]">
                  Маршрут репликации
                </div>
                <div className="space-y-2 text-[12px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#8A8F98]">Источники</span>
                    <span className="font-medium text-[#ECEEF2]">{transfer.sourceLabels.join(" + ")}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#8A8F98]">Целевые ФГИС</span>
                    <div className="flex items-center gap-1.5">
                      {transfer.targetGis.map((gid) => (
                        <GisAssetIcon key={gid} id={gid} size={22} className="rounded-[6px]" />
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#8A8F98]">Регламент</span>
                    <span className="font-mono-num text-[#ECEEF2]">{transfer.schedule}</span>
                  </div>
                </div>
              </div>

              {/* Execution Logs (JetBrains Mono — neutral enterprise console) */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#565860]">
                    Журнал выполнения (Live Logs)
                  </span>
                  <span className="font-mono-num text-[10.5px] text-[#565860]">
                    Посл. синк: {transfer.lastSyncAt}
                  </span>
                </div>
                <div className="space-y-1.5 rounded-[12px] border border-white/[0.07] bg-[#090B0E] p-3 font-mono-num text-[11px]">
                  {transfer.logs.map((log, i) => (
                    <div key={i} className="flex items-start gap-2 leading-relaxed">
                      <span className="shrink-0 text-[#565860]">{log.time}</span>
                      <span
                        className={`shrink-0 font-semibold ${
                          log.level === "ERROR"
                            ? "text-red-400"
                            : log.level === "WARN"
                            ? "text-amber-400"
                            : "text-[#34D399]"
                        }`}
                      >
                        [{log.level}]
                      </span>
                      <span className="text-[#CBD5E1]">{log.message}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="flex items-center justify-between gap-2 border-t border-white/[0.08] bg-white/[0.02] px-5 py-3.5">
              <button
                type="button"
                onClick={() => toggleTransferPause(transfer.id)}
                className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-white/[0.10] bg-white/[0.04] px-3.5 text-[12.5px] font-medium text-[#ECEEF2] transition hover:bg-white/[0.08]"
              >
                {transfer.status === "paused" ? (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    <span>Возобновить</span>
                  </>
                ) : (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    <span>Приостановить</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={transfer.status === "syncing"}
                onClick={() => syncTransferNow(transfer.id)}
                className="btn-agro-primary inline-flex h-9 items-center gap-2 rounded-[9px] px-4 text-[12.5px] font-medium text-white disabled:opacity-60"
              >
                <KlRefreshCw
                  size={14}
                  className={transfer.status === "syncing" ? "animate-spin" : ""}
                />
                <span>
                  {transfer.status === "syncing" ? "Синхронизация..." : "Синхронизировать сейчас"}
                </span>
              </button>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}
