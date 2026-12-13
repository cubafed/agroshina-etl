import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Keyboard } from "lucide-react";
import { KlX } from "@/components/icons";
import { SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";

const GROUPS = [
  {
    title: "Навигация",
    items: [
      { keys: ["⌘", "K"], label: "Командная палитра и поиск" },
      { keys: ["1"], label: "Раздел «Трансферы»" },
      { keys: ["2"], label: "Раздел «Эндпоинты»" },
      { keys: ["3"], label: "Раздел «Схемы и НСИ»" },
      { keys: ["4"], label: "Раздел «Реестр и Карантин»" },
      { keys: ["⌘", "B"], label: "Свернуть / развернуть сайдбар (или [)" },
    ],
  },
  {
    title: "Таблицы и консоль",
    items: [
      { keys: ["J", "K"], label: "Перемещение по строкам таблицы" },
      { keys: ["Enter"], label: "Открыть инспектор выбранной строки" },
      { keys: ["←", "→"], label: "Листать документы внутри Drawer" },
      { keys: ["L"], label: "Открыть / свернуть Live Tail логов" },
      { keys: ["D"], label: "Панель «Диагностика / Тест 503»" },
      { keys: ["?"], label: "Показать эту шпаргалку" },
    ],
  },
];

export function ShortcutsModal() {
  const { shortcutsOpen, setShortcutsOpen } = useAgro();

  return createPortal(
    <AnimatePresence>
      {shortcutsOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShortcutsOpen(false)}
            className="fixed inset-0 z-[80] bg-[#0F1713]/22 backdrop-blur-[4px]"
          />

          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={SPRINGS.snappy}
            role="dialog"
            aria-label="Горячие клавиши АгроШина"
            className="liquid-glass-drawer fixed left-1/2 top-1/2 z-[85] w-[580px] max-w-[calc(100vw-24px)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[16px]"
          >
            <div className="flex items-center justify-between border-b border-[#0F1713]/[0.09] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Keyboard className="h-4 w-4 text-[#16A23A]" />
                <h2 className="font-display text-[14.5px] font-semibold text-[#0F1713]">
                  Горячие клавиши (Keyboard-First)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#0F1713]/[0.09] text-[#5B6B63] hover:text-[#0F1713]"
              >
                <KlX size={14} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-5 p-5 sm:grid-cols-2">
              {GROUPS.map((g) => (
                <div key={g.title}>
                  <div className="mb-2.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#7A8A82]">
                    {g.title}
                  </div>
                  <div className="space-y-2">
                    {g.items.map((it) => (
                      <div key={it.label} className="flex items-center justify-between gap-2 text-[12px]">
                        <span className="text-[#28362F]">{it.label}</span>
                        <span className="flex shrink-0 items-center gap-1">
                          {it.keys.map((k) => (
                            <kbd
                              key={k}
                              className="min-w-[22px] rounded-[5px] border border-[#0F1713]/[0.13] bg-[#0F1713]/[0.045] px-1.5 py-0.5 text-center font-mono-num text-[10.5px] text-[#0F1713]"
                            >
                              {k}
                            </kbd>
                          ))}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}
