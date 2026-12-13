import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ChevronUp, Pause, Play, Terminal, Trash2 } from "lucide-react";
import { SPRINGS } from "@/lib/motion";
import { useAgro, type LiveTailTag } from "@/store/AgroContext";

const TAG_STYLE: Record<LiveTailTag, string> = {
  CDC: "border-sky-400/25 bg-sky-500/12 text-sky-700",
  FLK: "border-red-400/25 bg-red-500/12 text-red-600",
  DSS: "border-purple-400/25 bg-purple-500/12 text-purple-700",
  "WRITE-BACK": "border-[#16A23A]/25 bg-[#16A23A]/14 text-[#0F7A32]",
  OUTBOX: "border-amber-400/25 bg-amber-500/12 text-amber-700",
};

interface LiveTailBarProps {
  sidebarCollapsed: boolean;
}

export function LiveTailBar({ sidebarCollapsed }: LiveTailBarProps) {
  const {
    liveTailOpen,
    setLiveTailOpen,
    liveTailPaused,
    setLiveTailPaused,
    liveTailEvents,
    clearLiveTail,
  } = useAgro();
  const [filterTag, setFilterTag] = useState<LiveTailTag | "ALL">("ALL");

  const filtered =
    filterTag === "ALL"
      ? liveTailEvents
      : liveTailEvents.filter((e) => e.tag === filterTag);

  const latest = liveTailEvents[0];

  return (
    <motion.div
      initial={false}
      animate={{ left: sidebarCollapsed ? 92 : 268 }}
      transition={SPRINGS.liquid}
      className="pointer-events-none fixed bottom-3 right-4 z-30 flex justify-end"
    >
      <div className="pointer-events-auto w-full max-w-[1320px]">
        <AnimatePresence mode="wait" initial={false}>
          {!liveTailOpen ? (
            <motion.button
              key="tail-pill"
              type="button"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={SPRINGS.snappy}
              onClick={() => setLiveTailOpen(true)}
              className="liquid-glass-dark ml-auto flex h-8 max-w-full items-center gap-2.5 rounded-[10px] px-3 text-[11.5px] transition hover:border-[#0F1713]/[0.22]"
            >
              <span className="inline-flex shrink-0 items-center gap-1.5 font-mono-num font-medium text-[#0F7A32]">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#16A23A]" />
                Live Tail
              </span>
              {latest && (
                <span className="hidden max-w-[420px] truncate font-mono-num text-[11px] text-[#5B6B63] md:inline">
                  [{latest.tag}] {latest.message}
                </span>
              )}
              <kbd className="rounded bg-[#0F1713]/[0.055] px-1.5 py-0.5 font-mono-num text-[9.5px] text-[#5B6B63]">
                L
              </kbd>
              <ChevronUp className="h-3.5 w-3.5 text-[#5B6B63]" />
            </motion.button>
          ) : (
            <motion.section
              key="tail-panel"
              initial={{ opacity: 0, y: 18, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.99 }}
              transition={SPRINGS.snappy}
              className="liquid-glass-drawer overflow-hidden rounded-[14px]"
              aria-label="Консоль событий Live Tail"
            >
              {/* Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0F1713]/[0.09] px-3.5 py-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 font-mono-num text-[11.5px] font-semibold text-[#0F1713]">
                    <Terminal className="h-3.5 w-3.5 text-[#16A23A]" />
                    Live Tail
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono-num text-[10.5px] text-[#5B6B63]">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        liveTailPaused ? "bg-amber-400" : "animate-pulse bg-[#16A23A]"
                      }`}
                    />
                    {liveTailPaused ? "Пауза" : "Поток активен"}
                  </span>

                  <div className="ml-1 hidden items-center gap-1 sm:flex">
                    {(["ALL", "CDC", "FLK", "DSS", "WRITE-BACK", "OUTBOX"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setFilterTag(t)}
                        className={`rounded-[5px] px-2 py-0.5 font-mono-num text-[10px] font-medium transition ${
                          filterTag === t
                            ? "bg-white shadow-xs text-[#0F1713]"
                            : "text-[#5B6B63] hover:text-[#0F1713]"
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setLiveTailPaused(!liveTailPaused)}
                    className="inline-flex h-6 items-center gap-1 rounded-[6px] border border-[#0F1713]/[0.10] bg-white/70 px-2 text-[11px] text-[#28362F] hover:bg-[#0F1713]/[0.06]"
                  >
                    {liveTailPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                    <span>{liveTailPaused ? "Продолжить" : "Пауза"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={clearLiveTail}
                    title="Очистить буфер"
                    className="flex h-6 w-6 items-center justify-center rounded-[6px] border border-[#0F1713]/[0.10] bg-white/70 text-[#5B6B63] hover:text-[#0F1713]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLiveTailOpen(false)}
                    title="Свернуть (L)"
                    className="flex h-6 w-6 items-center justify-center rounded-[6px] border border-[#0F1713]/[0.10] bg-white/70 text-[#5B6B63] hover:text-[#0F1713]"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Log Stream */}
              <div className="h-[176px] space-y-1 overflow-y-auto bg-[#F4F8F5]/95 px-3.5 py-2.5 font-mono-num text-[11.5px]">
                {filtered.length === 0 ? (
                  <div className="py-10 text-center text-[#7A8A82]">
                    Ожидание событий репликации...
                  </div>
                ) : (
                  filtered.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-baseline gap-2.5 rounded px-1.5 py-0.5 hover:bg-white/70"
                    >
                      <span className="shrink-0 text-[10.5px] text-[#7A8A82]">{ev.time}</span>
                      <span
                        className={`shrink-0 rounded border px-1.5 py-[0.5px] text-[9.5px] font-semibold ${TAG_STYLE[ev.tag]}`}
                      >
                        {ev.tag}
                      </span>
                      <span className="text-[#28362F]">{ev.message}</span>
                    </div>
                  ))
                )}
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
