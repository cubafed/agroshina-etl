import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Terminal } from "lucide-react";
import {
  KlActivity,
  KlArrowRight,
  KlBell,
  KlBellFill,
  KlBellSharpFill,
  KlChevronRight,
  KlCircleCheck,
  KlTriangleAlertFill,
} from "@/components/icons";
import { SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { ScreenId } from "@/types/etl";

const SCREEN_META: Record<ScreenId, { title: string; subtitle: string }> = {
  transfers: {
    title: "Трансферы",
    subtitle: "Потоковая и батч-репликация 1С / Весовые / СЕЛЭКС → Отраслевые ГИС",
  },
  endpoints: {
    title: "Эндпоинты",
    subtitle: "Подключения учётных систем хозяйства и государственных шлюзов ФГИС",
  },
  schemas: {
    title: "Схемы и НСИ",
    subtitle: "Правила трансформации полей, Pre-Flight ФЛК и Золотой словарь Smart MDM",
  },
  registry: {
    title: "Реестр и Карантин",
    subtitle: "Партии зерна, СДИЗ, ВСД, разбор ошибок ФЛК и пакетная подпись УКЭП / МЧД 003",
  },
};

export function TopHeader() {
  const {
    screen,
    setScreen,
    profile,
    activeGisCount,
    nsiConflicts,
    docs,
    navigateToRegistryFiltered,
    notifications,
    unreadCount,
    bellShakeKey,
    markAllNotificationsRead,
    triggerNotificationAction,
    topProgressBusy,
    liveTailOpen,
    setLiveTailOpen,
    setShortcutsOpen,
  } = useAgro();

  const [bellOpen, setBellOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) setBellOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setBellOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onEsc);
    };
  }, []);

  const flkErrors = docs.filter(
    (d) => (profile === "all" || d.profile === profile) && d.status === "error"
  ).length;
  const meta = SCREEN_META[screen];

  return (
    <header className="sticky top-3 z-20 mb-4">
      <div className="liquid-glass-dark relative flex h-[52px] items-center justify-between gap-3 overflow-hidden rounded-[14px] px-4">
        {/* Linear/GitHub Top Activity Progress Bar */}
        <AnimatePresence>
          {topProgressBusy && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px] overflow-hidden bg-[#0F1713]/[0.035]"
            >
              <motion.div
                initial={{ x: "-45%" }}
                animate={{ x: "145%" }}
                transition={{ duration: 1.05, repeat: Infinity, ease: "easeInOut" }}
                className="h-full w-[42%] bg-gradient-to-r from-transparent via-[#10D683] to-transparent"
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Left: Breadcrumb */}
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex shrink-0 items-center gap-1.5 text-[12px] text-[#5B6B63]">
            <span className="font-medium text-[#5B6B63]">АО «Агропромцифра»</span>
            <KlChevronRight size={13} className="text-[#7A8A82]" />
            <span className="whitespace-nowrap font-display text-[14px] font-semibold text-[#0F1713]">
              {meta.title}
            </span>
          </div>
          <span className="hidden h-3.5 w-px bg-[#0F1713]/[0.07] xl:inline-block" />
          <span className="hidden truncate text-[12px] text-[#5B6B63] xl:inline">
            {meta.subtitle}
          </span>
        </div>

        {/* Right: Single-Entry Badge + Contextual Deep-Links + Live Tail + ? + @keyline/bell */}
        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden items-center gap-1.5 rounded-[8px] border border-[#0F1713]/[0.08] bg-white/70 px-2.5 py-1 text-[11.5px] text-[#4A5A52] md:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-[#16A23A]" />
            <span>1 ввод 1С</span>
            <KlArrowRight size={11} className="text-[#7A8A82]" />
            <span className="font-mono-num font-medium text-[#0F1713]">{activeGisCount} ГИС</span>
          </div>

          {screen !== "schemas" && nsiConflicts.length > 0 && (
            <button
              type="button"
              onClick={() => setScreen("schemas")}
              className="hidden items-center gap-1.5 rounded-[8px] border border-amber-500/20 bg-amber-500/10 px-2.5 py-1 text-[11.5px] font-medium text-amber-700 transition hover:bg-amber-500/18 lg:inline-flex"
            >
              <span>НСИ: {nsiConflicts.length}</span>
              <KlArrowRight size={11} />
            </button>
          )}

          {screen !== "registry" && flkErrors > 0 && (
            <button
              type="button"
              onClick={() => navigateToRegistryFiltered({ status: "error" })}
              className="hidden items-center gap-1.5 rounded-[8px] border border-red-500/22 bg-red-500/10 px-2.5 py-1 text-[11.5px] font-medium text-red-600 transition hover:bg-red-500/18 lg:inline-flex"
            >
              <span>Карантин ФЛК: {flkErrors}</span>
              <KlArrowRight size={11} />
            </button>
          )}

          <button
            type="button"
            onClick={() => setLiveTailOpen(!liveTailOpen)}
            title="Live Tail событий (L)"
            className={`flex h-8 w-8 items-center justify-center rounded-[9px] border transition ${
              liveTailOpen
                ? "border-[#16A23A]/35 bg-[#16A23A]/14 text-[#0F7A32]"
                : "border-[#0F1713]/[0.09] bg-white/70 text-[#4A5A52] hover:border-[#0F1713]/[0.18] hover:text-[#0F1713]"
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            title="Горячие клавиши (?)"
            className="hidden h-8 w-8 items-center justify-center rounded-[9px] border border-[#0F1713]/[0.09] bg-white/70 font-mono-num text-[12px] font-semibold text-[#4A5A52] transition hover:border-[#0F1713]/[0.18] hover:text-[#0F1713] sm:flex"
          >
            ?
          </button>

          {/* @keyline/bell Notification Center */}
          <div className="relative" ref={bellRef}>
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => setBellOpen((v) => !v)}
              aria-label="Центр уведомлений"
              className={`relative flex h-8 w-8 items-center justify-center rounded-[9px] border transition ${
                bellOpen
                  ? "border-[#0F1713]/[0.18] bg-white shadow-xs text-[#0F1713]"
                  : "border-[#0F1713]/[0.09] bg-white/70 text-[#4A5A52] hover:border-[#0F1713]/[0.18] hover:text-[#0F1713]"
              }`}
            >
              <motion.span
                key={bellShakeKey}
                animate={bellShakeKey > 0 ? { rotate: [0, -14, 12, -8, 4, 0] } : undefined}
                transition={{ duration: 0.5 }}
                className="inline-flex"
              >
                {bellOpen ? (
                  <KlBellSharpFill size={15} />
                ) : unreadCount > 0 ? (
                  <KlBellFill size={15} className="text-[#0F1713]" />
                ) : (
                  <KlBell size={15} strokeWidth={1.8} />
                )}
              </motion.span>
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 font-mono-num text-[9.5px] font-bold text-white ring-2 ring-white">
                  {unreadCount}
                </span>
              )}
            </motion.button>

            <AnimatePresence>
              {bellOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.97 }}
                  transition={SPRINGS.snappy}
                  className="liquid-glass-drawer absolute right-0 top-[42px] z-50 w-[370px] rounded-[14px] p-3"
                >
                  <div className="mb-2.5 flex items-center justify-between border-b border-[#0F1713]/[0.08] px-1 pb-2">
                    <div className="flex items-center gap-2">
                      <KlBellFill size={14} className="text-[#16A23A]" />
                      <span className="font-display text-[13px] font-semibold text-[#0F1713]">
                        События и алерты шины
                      </span>
                    </div>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-[11px] font-medium text-[#0F7A32] hover:underline"
                      >
                        Прочитать все
                      </button>
                    )}
                  </div>
                  <div className="max-h-[340px] space-y-1.5 overflow-y-auto pr-0.5">
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`rounded-[10px] border p-2.5 transition ${
                          n.read
                            ? "border-[#0F1713]/[0.06] bg-[#0F1713]/[0.02]"
                            : "border-[#0F1713]/[0.11] bg-[#0F1713]/[0.035]"
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="mt-0.5 shrink-0">
                            {n.type === "error" ? (
                              <KlTriangleAlertFill size={14} className="text-red-600" />
                            ) : n.type === "warning" ? (
                              <KlTriangleAlertFill size={14} className="text-amber-700" />
                            ) : n.type === "success" ? (
                              <KlCircleCheck size={14} className="text-[#16A23A]" />
                            ) : (
                              <KlActivity size={14} className="text-sky-700" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[12px] font-medium leading-snug text-[#0F1713]">
                                {n.title}
                              </p>
                              <span className="shrink-0 text-[10px] text-[#7A8A82]">
                                {n.timestamp}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] leading-relaxed text-[#5B6B63]">
                              {n.description}
                            </p>
                            {n.action && (
                              <button
                                type="button"
                                onClick={() => {
                                  triggerNotificationAction(n);
                                  setBellOpen(false);
                                }}
                                className="mt-2 inline-flex items-center gap-1 rounded-[7px] border border-[#0F1713]/[0.09] bg-[#0F1713]/[0.045] px-2 py-1 text-[11px] font-medium text-[#0F1713] transition hover:border-[#16A23A]/35 hover:text-[#015421]"
                              >
                                {n.action.label}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </header>
  );
}
