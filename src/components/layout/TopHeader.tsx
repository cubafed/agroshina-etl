import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Moon, Pause, Play, Plus, RotateCcw, Sun, Upload } from "lucide-react";
import { KlBell, KlBellFill } from "@/components/icons";
import { SPRINGS, TAP_SCALE, TRANSITIONS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { FarmProfile, ScreenId } from "@/types/etl";

const SCREEN_TITLES: Record<ScreenId, string> = {
  transfers: "Трансферы",
  endpoints: "Подключения",
  schemas: "Схемы и НСИ",
  registry: "Реестр и карантин",
};

const PROFILE_SHORT: Record<FarmProfile, string> = {
  all: "",
  crop: "Растениеводство",
  livestock: "Животноводство",
};

export function TopHeader() {
  const {
    dataMode,
    setDataMode,
    resetLiveWorkspace,
    importRealFile,
    docs,
    theme,
    toggleTheme,
    screen,
    profile,
    engineLive,
    toggleEngineLive,
    setCreateTransferOpen,
    loadDemoCsv500,
    topProgressBusy,
    notifications,
    unreadCount,
    bellShakeKey,
    markAllNotificationsRead,
    triggerNotificationAction,
  } = useAgro();

  const [bellOpen, setBellOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);
  const realFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const profileTag = PROFILE_SHORT[profile];
  const isLive = dataMode === "live";

  return (
    <header className="relative z-20 flex h-[56px] items-center justify-between gap-4">
      <input
        ref={realFileInputRef}
        type="file"
        accept=".csv,.tsv,.txt,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void importRealFile(f);
          e.target.value = "";
        }}
      />

      {/* Тонкая полоса фоновой активности по верхнему краю */}
      <AnimatePresence>
        {topProgressBusy && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px] overflow-hidden bg-transparent"
          >
            <motion.div
              initial={{ x: "-45%" }}
              animate={{ x: "110%" }}
              transition={{ duration: 1.05, repeat: Infinity, ease: "easeInOut" }}
              className="h-full w-[42%] rounded-full bg-gradient-to-r from-transparent via-[#16A23A] to-transparent"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Левая часть: заголовок + тумблер «Демо / Реальные данные» */}
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex min-w-0 items-baseline gap-2.5">
          <h1 className="font-display text-[23px] leading-[28px] font-medium tracking-[-0.025em] text-[#141A17]">
            {SCREEN_TITLES[screen]}
          </h1>
          {profileTag && (
            <span className="hidden text-[13px] text-[#848F88] xl:inline">· {profileTag}</span>
          )}
        </div>

        {/* Глобальный тумблер переключения Демо ↔ Реальные данные */}
        <div
          role="group"
          aria-label="Режим работы с данными"
          className="inline-flex items-center rounded-[10px] border border-[#141A17]/[0.1] bg-[#141A17]/[0.04] p-[3px]"
        >
          <button
            type="button"
            data-testid="mode-demo-btn"
            aria-pressed={!isLive}
            onClick={() => setDataMode("demo")}
            className={`h-[26px] rounded-[7px] px-2.5 text-[12px] font-medium transition-all ${
              !isLive
                ? "bg-white text-[#141A17] shadow-xs"
                : "text-[#6B7670] hover:text-[#141A17]"
            }`}
          >
            Демо
          </button>
          <button
            type="button"
            data-testid="mode-live-btn"
            aria-pressed={isLive}
            onClick={() => setDataMode("live")}
            className={`inline-flex h-[26px] items-center gap-1.5 rounded-[7px] px-2.5 text-[12px] font-medium transition-all ${
              isLive
                ? "bg-[#0B6B2B] text-white shadow-xs"
                : "text-[#6B7670] hover:text-[#141A17]"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isLive ? "bg-[#86EFAC]" : "bg-[#16A23A]"
              }`}
            />
            <span>Реальные данные</span>
          </button>
        </div>
      </div>

      {/* Правая часть: тихие ссылки + режимные действия + тема + колокольчик */}
      <div className="flex items-center gap-2">
        <nav aria-label="Связанные материалы" className="hidden items-center gap-0.5 xl:flex">
          <a
            href="https://cubafed.github.io/agroshina-etl/deck/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center rounded-[9px] px-2.5 text-[12.5px] text-[#4F5B54] transition-colors hover:bg-[#141A17]/[0.045] hover:text-[#141A17]"
          >
            Презентация
          </a>
          <a
            href="https://cubafed.github.io/agroshina-etl/deck/pm-plan.html"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center rounded-[9px] px-2.5 text-[12.5px] text-[#4F5B54] transition-colors hover:bg-[#141A17]/[0.045] hover:text-[#141A17]"
          >
            PM-план
          </a>
          <span className="mx-1 h-3.5 w-[1px] bg-[#141A17]/[0.09]" />
        </nav>

        {!isLive && screen === "transfers" && (
          <motion.button
            type="button"
            whileTap={TAP_SCALE.compact}
            transition={SPRINGS.tactile}
            onClick={toggleEngineLive}
            title={engineLive ? "Приостановить живой обмен" : "Возобновить живой обмен"}
            className="inline-flex h-8 items-center gap-1.5 rounded-[9px] px-2.5 text-[12.5px] text-[#4F5B54] transition-colors hover:bg-[#141A17]/[0.045] hover:text-[#141A17]"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                engineLive ? "bg-[#16A23A]" : "border border-[#848F88] bg-transparent"
              }`}
            />
            <span className="hidden sm:inline">{engineLive ? "Поток активен" : "Поток на паузе"}</span>
            {engineLive ? (
              <Pause className="h-3 w-3 text-[#848F88]" />
            ) : (
              <Play className="h-3 w-3 text-[#0D7A32]" />
            )}
          </motion.button>
        )}

        {isLive && docs.length > 0 && (
          <motion.button
            type="button"
            whileTap={TAP_SCALE.compact}
            transition={SPRINGS.tactile}
            onClick={resetLiveWorkspace}
            title="Очистить загруженные данные рабочей базы"
            className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-[#141A17]/[0.1] px-2.5 text-[12px] text-[#4F5B54] transition-colors hover:bg-[#141A17]/[0.045] hover:text-[#141A17]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Сброс базы</span>
          </motion.button>
        )}

        {screen === "transfers" && (
          <motion.button
            type="button"
            whileTap={TAP_SCALE.button}
            transition={SPRINGS.tactile}
            onClick={() => (isLive ? realFileInputRef.current?.click() : setCreateTransferOpen(true))}
            className="btn-agro-primary inline-flex h-8 items-center gap-1.5 rounded-[9px] px-3.5 text-[13px] font-medium text-white"
          >
            {isLive ? <Upload className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            <span>{isLive ? "Загрузить файл 1С" : "Новый трансфер"}</span>
          </motion.button>
        )}

        {screen === "registry" && (
          <motion.button
            type="button"
            whileTap={TAP_SCALE.button}
            transition={SPRINGS.tactile}
            onClick={() => (isLive ? realFileInputRef.current?.click() : loadDemoCsv500())}
            className="btn-agro-primary inline-flex h-8 items-center gap-1.5 rounded-[9px] px-3.5 text-[13px] font-medium text-white"
          >
            {isLive ? <Upload className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            <span>{isLive ? "Загрузить файл 1С" : "Загрузить из 1С"}</span>
          </motion.button>
        )}

        {/* Переключатель темы (Светлая / Тёмная) */}
        <motion.button
          type="button"
          whileTap={TAP_SCALE.compact}
          transition={SPRINGS.tactile}
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Включить светлую тему" : "Включить тёмную тему"}
          title={theme === "dark" ? "Светлая тема" : "Тёмная тема"}
          className="flex h-8 w-8 items-center justify-center rounded-[9px] text-[#4F5B54] transition-colors hover:bg-[#141A17]/[0.05] hover:text-[#141A17]"
        >
          <AnimatePresence mode="wait" initial={false}>
            {theme === "dark" ? (
              <motion.span
                key="sun"
                initial={{ opacity: 0, rotate: -35, scale: 0.8 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: 35, scale: 0.8 }}
                transition={{ duration: 0.16 }}
              >
                <Sun className="h-4 w-4 text-[#E5B85C]" />
              </motion.span>
            ) : (
              <motion.span
                key="moon"
                initial={{ opacity: 0, rotate: 35, scale: 0.8 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: -35, scale: 0.8 }}
                transition={{ duration: 0.16 }}
              >
                <Moon className="h-4 w-4" />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>

        {/* Уведомления (@keyline/bell) */}
        <div className="relative" ref={bellRef}>
          <motion.button
            key={bellShakeKey}
            type="button"
            whileTap={TAP_SCALE.compact}
            transition={SPRINGS.tactile}
            animate={bellShakeKey > 0 ? { rotate: [0, -10, 10, -5, 0] } : {}}
            onClick={() => setBellOpen((v) => !v)}
            aria-label="Уведомления"
            className="relative flex h-8 w-8 items-center justify-center rounded-[9px] text-[#4F5B54] transition-colors hover:bg-[#141A17]/[0.05] hover:text-[#141A17]"
          >
            {unreadCount > 0 ? (
              <KlBellFill size={16} className="text-[#141A17]" />
            ) : (
              <KlBell size={16} strokeWidth={1.75} />
            )}
            {unreadCount > 0 && (
              <span className="absolute right-1 top-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[#DC2626] px-1 font-mono-num text-[9.5px] font-semibold text-white">
                {unreadCount}
              </span>
            )}
          </motion.button>

          <AnimatePresence>
            {bellOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.98 }}
                transition={TRANSITIONS.dialogEnter}
                className="porcelain-elevated absolute right-0 top-[42px] z-50 w-[352px] overflow-hidden rounded-[16px]"
              >
                <div className="flex items-center justify-between border-b border-[#141A17]/[0.075] px-4 py-3">
                  <span className="text-[13px] font-medium text-[#141A17]">Уведомления</span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-[#0D7A32] hover:underline"
                    >
                      <Check className="h-3 w-3" />
                      Прочитать все
                    </button>
                  )}
                </div>

                <div className="max-h-[340px] divide-y divide-[#141A17]/[0.065] overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="px-4 py-8 text-center text-[12.5px] text-[#848F88]">
                      Уведомлений пока нет
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`px-4 py-3 transition-colors hover:bg-[#141A17]/[0.025] ${
                          n.read ? "opacity-65" : ""
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                n.type === "error"
                                  ? "bg-[#DC2626]"
                                  : n.type === "warning"
                                  ? "bg-[#D97706]"
                                  : "bg-[#16A23A]"
                              }`}
                            />
                            <p className="text-[12.5px] font-medium text-[#141A17]">{n.title}</p>
                          </div>
                          <span className="shrink-0 text-[11px] text-[#848F88]">{n.timestamp}</span>
                        </div>
                        <p className="mt-1 pl-3.5 text-[12px] leading-relaxed text-[#4F5B54]">
                          {n.description}
                        </p>
                        {n.action && (
                          <button
                            type="button"
                            onClick={() => {
                              triggerNotificationAction(n);
                              setBellOpen(false);
                            }}
                            className="mt-1.5 pl-3.5 text-[12px] font-medium text-[#0D7A32] hover:underline"
                          >
                            {n.action.label}
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
