import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ChevronUp, Pause, Play, Terminal, Trash2 } from "lucide-react";
import { SPRINGS } from "@/lib/motion";
import { useAgro, type LiveTailTag } from "@/store/AgroContext";

const TAG_STYLE: Record<LiveTailTag, string> = {
  CDC: "border-sky-400/25 bg-sky-500/12 text-sky-300",
  FLK: "border-red-400/25 bg-red-500/12 text-red-400",
  DSS: "border-purple-400/25 bg-purple-500/12 text-purple-300",
  "WRITE-BACK": "border-[#10D683]/25 bg-[#16A23A]/14 text-[#34D399]",
  OUTBOX: "border-amber-400/25 bg-amber-500/12 text-amber-300",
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
              className="liquid-glass-dark ml-auto flex h-8 max-w-full items-center gap-2.5 rounded-[10px] px-3 text-[11.5px] transition hover:border-white/20"
            >
              <span className="inline-flex shrink-0 items-center gap-1.5 font-mono-num font-medium text-[#34D399]">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#10D683]" />
                Live Tail
              </span>
              {latest && (
                <span className="hidden max-w-[420px] truncate font-mono-num text-[11px] text-[#8A8F98] md:inline">
                  [{latest.tag}] {latest.message}
                </span>
              )}
              <kbd className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono-num text-[9.5px] text-[#8A8F98]">
                L
              </kbd>
              <ChevronUp className="h-3.5 w-3.5 text-[#8A8F98]" />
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
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-3.5 py-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 font-mono-num text-[11.5px] font-semibold text-[#ECEEF2]">
                    <Terminal className="h-3.5 w-3.5 text-[#10D683]" />
                    Live Tail
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono-num text-[10.5px] text-[#8A8F98]">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        liveTailPaused ? "bg-amber-400" : "animate-pulse bg-[#10D683]"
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
                            ? "bg-white/[0.12] text-[#ECEEF2]"
                            : "text-[#8A8F98] hover:text-[#ECEEF2]"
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
                    className="inline-flex h-6 items-center gap-1 rounded-[6px] border border-white/[0.09] bg-white/[0.03] px-2 text-[11px] text-[#CBD5E1] hover:bg-white/[0.08]"
                  >
                    {liveTailPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                    <span>{liveTailPaused ? "Продолжить" : "Пауза"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={clearLiveTail}
                    title="Очистить буфер"
                    className="flex h-6 w-6 items-center justify-center rounded-[6px] border border-white/[0.09] bg-white/[0.03] text-[#8A8F98] hover:text-[#ECEEF2]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLiveTailOpen(false)}
                    title="Свернуть (L)"
                    className="flex h-6 w-6 items-center justify-center rounded-[6px] border border-white/[0.09] bg-white/[0.03] text-[#8A8F98] hover:text-[#ECEEF2]"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Log Stream */}
              <div className="h-[176px] space-y-1 overflow-y-auto bg-[#08090B]/90 px-3.5 py-2.5 font-mono-num text-[11.5px]">
                {filtered.length === 0 ? (
                  <div className="py-10 text-center text-[#565860]">
                    Ожидание событий репликации...
                  </div>
                ) : (
                  filtered.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-baseline gap-2.5 rounded px-1.5 py-0.5 hover:bg-white/[0.03]"
                    >
                      <span className="shrink-0 text-[10.5px] text-[#565860]">{ev.time}</span>
                      <span
                        className={`shrink-0 rounded border px-1.5 py-[0.5px] text-[9.5px] font-semibold ${TAG_STYLE[ev.tag]}`}
                      >
                        {ev.tag}
                      </span>
                      <span className="text-[#CBD5E1]">{ev.message}</span>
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
