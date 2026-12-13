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
            className="fixed inset-0 z-40 bg-[#0F1713]/20 backdrop-blur-[4px]"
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
            <div className="flex items-start justify-between gap-3 border-b border-[#0F1713]/[0.09] px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="rounded-[6px] bg-[#0F1713]/[0.06] px-1.5 py-0.5 font-mono-num text-[11px] font-semibold text-[#0F7A32]">
                    {transfer.code}
                  </span>
                  <span className="rounded-[6px] border border-[#0F1713]/[0.09] px-1.5 py-0.5 text-[11px] text-[#5B6B63]">
                    {transfer.modeLabel}
                  </span>
                </div>
                <h3 className="mt-1.5 font-display text-[15px] font-semibold leading-snug text-[#0F1713]">
                  {transfer.name}
                </h3>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#0F1713]/[0.09] text-[#5B6B63] transition hover:bg-[#0F1713]/[0.06] hover:text-[#0F1713]"
              >
                <KlX size={14} />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <p className="text-[12.5px] leading-relaxed text-[#4A5A52]">
                {transfer.description}
              </p>

              {/* Key Telemetry Grid */}
              <div className="grid grid-cols-3 divide-x divide-[#0F1713]/[0.08] rounded-[11px] border border-[#0F1713]/[0.08] bg-white/65 py-3">
                <div className="px-3">
                  <div className="text-[10.5px] text-[#7A8A82]">Лаг CDC</div>
                  <div className="mt-0.5 font-mono-num text-[14px] font-semibold text-[#0F1713]">
                    {transfer.lagMs} мс
                  </div>
                </div>
                <div className="px-3">
                  <div className="text-[10.5px] text-[#7A8A82]">Всего перенесено</div>
                  <div className="mt-0.5 font-mono-num text-[14px] font-semibold text-[#0F1713]">
                    {transfer.totalTransferred.toLocaleString("ru-RU")}
                  </div>
                </div>
                <div className="px-3">
                  <div className="text-[10.5px] text-[#7A8A82]">ФЛК First-Pass</div>
                  <div className="mt-0.5 font-mono-num text-[14px] font-semibold text-[#0F7A32]">
                    {transfer.flkPassPct}%
                  </div>
                </div>
              </div>

              {/* Route Breakdown */}
              <div className="rounded-[12px] border border-[#0F1713]/[0.08] bg-[#0F1713]/[0.025] p-3.5">
                <div className="mb-2 text-[10.5px] font-semibold uppercase tracking-wider text-[#7A8A82]">
                  Маршрут репликации
                </div>
                <div className="space-y-2 text-[12px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#5B6B63]">Источники</span>
                    <span className="font-medium text-[#0F1713]">{transfer.sourceLabels.join(" + ")}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#5B6B63]">Целевые ФГИС</span>
                    <div className="flex items-center gap-1.5">
                      {transfer.targetGis.map((gid) => (
                        <GisAssetIcon key={gid} id={gid} size={22} className="rounded-[6px]" />
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#5B6B63]">Регламент</span>
                    <span className="font-mono-num text-[#0F1713]">{transfer.schedule}</span>
                  </div>
                </div>
              </div>

              {/* Execution Logs (JetBrains Mono — neutral enterprise console) */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#7A8A82]">
                    Журнал выполнения (Live Logs)
                  </span>
                  <span className="font-mono-num text-[10.5px] text-[#7A8A82]">
                    Посл. синк: {transfer.lastSyncAt}
                  </span>
                </div>
                <div className="space-y-1.5 rounded-[12px] border border-[#0F1713]/[0.08] bg-[#F4F7F5] p-3 font-mono-num text-[11px]">
                  {transfer.logs.map((log, i) => (
                    <div key={i} className="flex items-start gap-2 leading-relaxed">
                      <span className="shrink-0 text-[#7A8A82]">{log.time}</span>
                      <span
                        className={`shrink-0 font-semibold ${
                          log.level === "ERROR"
                            ? "text-red-600"
                            : log.level === "WARN"
                            ? "text-amber-700"
                            : "text-[#0F7A32]"
                        }`}
                      >
                        [{log.level}]
                      </span>
                      <span className="text-[#28362F]">{log.message}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="flex items-center justify-between gap-2 border-t border-[#0F1713]/[0.09] bg-[#0F1713]/[0.025] px-5 py-3.5">
              <button
                type="button"
                onClick={() => toggleTransferPause(transfer.id)}
                className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-[#0F1713]/[0.11] bg-[#0F1713]/[0.035] px-3.5 text-[12.5px] font-medium text-[#0F1713] transition hover:bg-[#0F1713]/[0.06]"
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
