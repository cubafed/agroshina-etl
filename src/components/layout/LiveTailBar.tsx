import { useMemo, useState } from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { Pause, Play, Trash2, X } from "lucide-react";
import { BACKDROP_VARIANTS, DRAWER_RIGHT_VARIANTS, EASE, SPRINGS, TAP_SCALE } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { EventTag } from "@/types/etl";

const TAG_OPTIONS: { id: EventTag | "ALL"; label: string }[] = [
  { id: "ALL", label: "Все" },
  { id: "ПОТОК", label: "Поток" },
  { id: "ФЛК", label: "ФЛК" },
  { id: "ПОДПИСЬ", label: "Подпись" },
  { id: "КВИТАНЦИЯ", label: "Квитанции" },
  { id: "БУФЕР", label: "Буфер" },
];

const TAG_DOT: Record<EventTag, string> = {
  ПОТОК: "bg-[#16A23A]",
  ФЛК: "bg-[#DC2626]",
  ПОДПИСЬ: "bg-[#2563EB]",
  КВИТАНЦИЯ: "bg-[#0D7A32]",
  БУФЕР: "bg-[#D97706]",
};

/**
 * Выдвижной Журнал событий справа (Vaul / Apple Sheet physics).
 * В закрытом состоянии НЕ перекрывает интерфейс. Открывается из Rail или клавишей L.
 */
export function LiveTailBar() {
  const {
    liveTailOpen,
    setLiveTailOpen,
    liveTailPaused,
    setLiveTailPaused,
    eventLogs,
    clearLiveTail,
  } = useAgro();

  const [filterTag, setFilterTag] = useState<EventTag | "ALL">("ALL");

  const visibleEvents = useMemo(
    () => (filterTag === "ALL" ? eventLogs : eventLogs.filter((e) => e.tag === filterTag)),
    [eventLogs, filterTag]
  );

  return (
    <AnimatePresence>
      {liveTailOpen && (
        <>
          <motion.div
            variants={BACKDROP_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={() => setLiveTailOpen(false)}
            className="fixed inset-0 z-40 bg-[#141A17]/[0.14] backdrop-blur-[2px]"
          />

          <motion.aside
            role="dialog"
            aria-label="Журнал событий"
            variants={DRAWER_RIGHT_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            className="porcelain-elevated fixed bottom-3 right-3 top-3 z-50 flex w-[460px] max-w-[92vw] flex-col overflow-hidden rounded-[18px]"
          >
            {/* Шапка журнала */}
            <div className="flex items-center justify-between border-b border-[#141A17]/[0.075] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span
                  className={`h-2 w-2 rounded-full ${
                    liveTailPaused ? "border border-[#848F88] bg-transparent" : "bg-[#16A23A]"
                  }`}
                />
                <h2 className="font-display text-[16px] font-medium text-[#141A17]">
                  Журнал событий
                </h2>
                <span className="font-mono-num text-[12px] text-[#848F88]">
                  {visibleEvents.length}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <motion.button
                  type="button"
                  whileTap={TAP_SCALE.compact}
                  transition={SPRINGS.tactile}
                  onClick={() => setLiveTailPaused(!liveTailPaused)}
                  className="inline-flex h-7 items-center gap-1 rounded-[7px] px-2 text-[12px] text-[#4F5B54] transition-colors hover:bg-[#141A17]/[0.05] hover:text-[#141A17]"
                >
                  {liveTailPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                  <span>{liveTailPaused ? "Возобновить" : "Пауза"}</span>
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={TAP_SCALE.compact}
                  transition={SPRINGS.tactile}
                  onClick={clearLiveTail}
                  title="Очистить ленту"
                  className="flex h-7 w-7 items-center justify-center rounded-[7px] text-[#848F88] transition-colors hover:bg-[#141A17]/[0.05] hover:text-[#141A17]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={TAP_SCALE.compact}
                  transition={SPRINGS.tactile}
                  onClick={() => setLiveTailOpen(false)}
                  aria-label="Закрыть журнал"
                  className="flex h-7 w-7 items-center justify-center rounded-[7px] text-[#848F88] transition-colors hover:bg-[#141A17]/[0.05] hover:text-[#141A17]"
                >
                  <X className="h-4 w-4" />
                </motion.button>
              </div>
            </div>

            {/* Тихие фильтры-вкладки */}
            <div className="border-b border-[#141A17]/[0.075] px-5 py-2.5">
              <LayoutGroup id="journal-tag-tabs">
                <div className="flex flex-wrap items-center gap-1">
                  {TAG_OPTIONS.map((opt) => {
                    const active = filterTag === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFilterTag(opt.id)}
                        className={`relative rounded-[7px] px-2.5 py-1 text-[12px] transition-colors ${
                          active ? "font-medium text-[#141A17]" : "text-[#4F5B54] hover:text-[#141A17]"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="journal-tag-pill"
                            transition={SPRINGS.snappy}
                            className="porcelain-nav-active absolute inset-0 rounded-[7px]"
                          />
                        )}
                        <span className="relative z-10">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </LayoutGroup>
            </div>

            {/* Лента событий */}
            <div className="flex-1 divide-y divide-[#141A17]/[0.06] overflow-y-auto px-5">
              {visibleEvents.length === 0 ? (
                <div className="py-12 text-center text-[13px] text-[#848F88]">
                  Записей по выбранному фильтру пока нет
                </div>
              ) : (
                visibleEvents.slice(0, 45).map((ev) => (
                  <motion.div
                    key={ev.id}
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16, ease: EASE.out }}
                    className="flex items-start gap-3 py-3"
                  >
                    <span className="mt-0.5 shrink-0 font-mono-num text-[11.5px] text-[#848F88]">
                      {ev.time}
                    </span>
                    <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${TAG_DOT[ev.tag]}`} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] leading-[1.45] text-[#141A17]">{ev.message}</p>
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-[#848F88]">
                        <span>{ev.tag.charAt(0) + ev.tag.slice(1).toLowerCase()}</span>
                        {ev.latencyMs !== undefined && ev.latencyMs > 0 && (
                          <span className="font-mono-num">· {ev.latencyMs} мс</span>
                        )}
                      </div>
                    </div>
                  </motion.div>
                ))
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
