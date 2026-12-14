import { useEffect, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import {
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import {
  KlDatabase,
  KlGitBranch,
  KlSearch,
  KlTable,
  KlWorkflow,
} from "@/components/icons";
import { GisAssetIcon } from "@/components/ui/GisAssetIcon";
import { EASE, SPRINGS, TAP_SCALE, TRANSITIONS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { FarmProfile, ScreenId } from "@/types/etl";

interface SideNavProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
}

const PROFILE_META: Record<FarmProfile, { label: string; scope: string }> = {
  all: { label: "Все направления", scope: "Смешанное · 4 ФГИС" },
  crop: { label: "Растениеводство", scope: "Зерно · Семена · Земля" },
  livestock: { label: "Животноводство", scope: "ВетИС · Меркурий" },
};

export function SideNav({ collapsed, onToggleCollapse }: SideNavProps) {
  const {
    dataMode,
    liveOrgProfile,
    screen,
    setScreen,
    profile,
    setProfile,
    setCommandOpen,
    setDiagnosticsOpen,
    setMchdModalOpen,
    liveTailOpen,
    setLiveTailOpen,
    nsiConflicts,
    docs,
    healthyGisCount,
    activeGisCount,
  } = useAgro();

  const [orgOpen, setOrgOpen] = useState(false);
  const orgRef = useRef<HTMLDivElement>(null);
  const orgDisplayName = dataMode === "live" ? (liveOrgProfile.orgName || "Организация не задана") : "Кубань-Агро";
  const mchdConfigured = dataMode === "demo" || Boolean(liveOrgProfile.mchdNumber?.trim());

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (orgRef.current && !orgRef.current.contains(e.target as Node)) setOrgOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        onToggleCollapse();
      } else if (e.key === "[") {
        onToggleCollapse();
      }
    };
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [onToggleCollapse]);

  const profileDocs = docs.filter((d) => profile === "all" || d.profile === profile);
  const flkErrors = profileDocs.filter((d) => d.status === "error").length;
  const hasDegraded = dataMode === "demo" && healthyGisCount < activeGisCount;
  const expanded = !collapsed;

  const labelTransition = expanded
    ? { duration: 0.18, delay: 0.045, ease: EASE.out }
    : { duration: 0.09, delay: 0, ease: EASE.exit };

  const navItems: {
    id: ScreenId;
    label: string;
    icon: React.ReactNode;
    alertCount?: number;
    alertTone?: "warn" | "error";
    alertDot?: boolean;
  }[] = [
    {
      id: "transfers",
      label: "Трансферы",
      icon: <KlWorkflow size={17} strokeWidth={1.75} />,
    },
    {
      id: "endpoints",
      label: "Подключения",
      icon: <KlDatabase size={17} strokeWidth={1.75} />,
      alertDot: hasDegraded,
    },
    {
      id: "schemas",
      label: "Схемы и НСИ",
      icon: <KlGitBranch size={17} strokeWidth={1.75} />,
      alertCount: nsiConflicts.length > 0 ? nsiConflicts.length : undefined,
      alertTone: "warn",
    },
    {
      id: "registry",
      label: "Реестр и карантин",
      icon: <KlTable size={17} strokeWidth={1.75} />,
      alertCount: flkErrors > 0 ? flkErrors : undefined,
      alertTone: "error",
    },
  ];

  return (
    <motion.aside
      aria-label="Навигация АгроШина"
      initial={false}
      animate={{ width: expanded ? 224 : 64 }}
      transition={TRANSITIONS.railWidth}
      className="porcelain-rail fixed inset-y-0 left-0 z-30 flex flex-col justify-between overflow-hidden"
    >
      {/* Верхняя и основная навигация */}
      <div className="flex min-h-0 flex-1 flex-col gap-2 px-3 pt-3.5">
        {/* Бренд и выбор контура хозяйства */}
        <div className="relative" ref={orgRef}>
          <div className="flex items-center justify-between gap-1">
            <motion.button
              type="button"
              whileTap={TAP_SCALE.button}
              transition={SPRINGS.tactile}
              onClick={() => (collapsed ? onToggleCollapse() : setOrgOpen((v) => !v))}
              title={`${orgDisplayName} — выбор контура`}
              className="group flex h-10 min-w-0 flex-1 items-center overflow-hidden rounded-[10px] text-left transition-colors hover:bg-[#141A17]/[0.04]"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center">
                <GisAssetIcon id="agroshina" size={28} />
              </span>
              <motion.div
                initial={false}
                animate={{ opacity: expanded ? 1 : 0, x: expanded ? 0 : -4 }}
                transition={labelTransition}
                className="min-w-0 flex-1 pr-1 leading-tight whitespace-nowrap"
              >
                <div className="flex items-center gap-1">
                  <span className="truncate font-display text-[14px] font-medium text-[#141A17]">
                    АгроШина
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#848F88] transition-colors group-hover:text-[#141A17]" />
                </div>
                <p className="truncate text-[11px] text-[#848F88]">
                  {orgDisplayName}
                </p>
              </motion.div>
            </motion.button>

            {expanded && (
              <motion.button
                type="button"
                whileTap={TAP_SCALE.compact}
                transition={SPRINGS.tactile}
                onClick={onToggleCollapse}
                aria-label="Свернуть боковую панель"
                title="Свернуть панель (⌘B)"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[#848F88] transition-colors hover:bg-[#141A17]/[0.05] hover:text-[#141A17]"
              >
                <PanelLeftClose className="h-3.5 w-3.5" />
              </motion.button>
            )}
          </div>

          {/* Выпадающее меню выбора направления хозяйства */}
          <AnimatePresence>
            {orgOpen && expanded && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.98 }}
                transition={TRANSITIONS.dialogEnter}
                className="porcelain-elevated absolute left-0 right-0 top-[46px] z-50 rounded-[14px] p-1.5"
              >
                <div className="px-2.5 py-1 text-[11px] font-medium text-[#848F88]">
                  Контур хозяйства
                </div>
                {(["all", "crop", "livestock"] as FarmProfile[]).map((p) => {
                  const active = profile === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        setProfile(p);
                        setOrgOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-[9px] px-2.5 py-2 text-left transition-colors ${
                        active
                          ? "bg-[#16A23A]/[0.08] text-[#141A17]"
                          : "text-[#4F5B54] hover:bg-[#141A17]/[0.04] hover:text-[#141A17]"
                      }`}
                    >
                      <div>
                        <div className="text-[12.5px] font-medium">{PROFILE_META[p].label}</div>
                        <div className="text-[11px] text-[#848F88]">{PROFILE_META[p].scope}</div>
                      </div>
                      {active && <span className="h-1.5 w-1.5 rounded-full bg-[#16A23A]" />}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Кнопка раскрытия в свёрнутом состоянии */}
        {collapsed && (
          <motion.button
            type="button"
            whileTap={TAP_SCALE.compact}
            transition={SPRINGS.tactile}
            onClick={onToggleCollapse}
            aria-label="Развернуть боковую панель"
            title="Развернуть панель (⌘B)"
            className="flex h-9 w-10 items-center justify-center rounded-[9px] text-[#848F88] transition-colors hover:bg-[#141A17]/[0.05] hover:text-[#141A17]"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </motion.button>
        )}

        {/* Тихий триггер быстрого поиска ⌘K */}
        <motion.button
          type="button"
          whileTap={TAP_SCALE.button}
          transition={SPRINGS.tactile}
          onClick={() => setCommandOpen(true)}
          title="Поиск и быстрые команды (⌘K)"
          className="flex h-9 items-center overflow-hidden rounded-[9px] bg-[#141A17]/[0.038] text-[#4F5B54] transition-colors hover:bg-[#141A17]/[0.065] hover:text-[#141A17]"
        >
          <span className="flex h-9 w-10 shrink-0 items-center justify-center">
            <KlSearch size={15} strokeWidth={1.8} />
          </span>
          <motion.div
            initial={false}
            animate={{ opacity: expanded ? 1 : 0, x: expanded ? 0 : -4 }}
            transition={labelTransition}
            className="flex flex-1 items-center justify-between pr-2.5 whitespace-nowrap"
          >
            <span className="text-[12.5px]">Поиск</span>
            <kbd className="font-mono-num text-[11px] text-[#848F88]">⌘K</kbd>
          </motion.div>
        </motion.button>

        {/* Ровно 4 основных раздела */}
        <LayoutGroup id="quiet-rail-nav">
          <nav className="mt-2 space-y-1">
            {navItems.map((item) => {
              const active = screen === item.id;
              return (
                <motion.button
                  key={item.id}
                  type="button"
                  whileTap={TAP_SCALE.button}
                  transition={SPRINGS.tactile}
                  onClick={() => setScreen(item.id)}
                  title={collapsed ? item.label : undefined}
                  className={`relative flex h-10 w-full items-center overflow-hidden rounded-[10px] text-left transition-colors ${
                    active ? "text-[#141A17]" : "text-[#4F5B54] hover:bg-[#141A17]/[0.04] hover:text-[#141A17]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="rail-active-surface"
                      transition={SPRINGS.snappy}
                      className="porcelain-nav-active absolute inset-0 rounded-[10px]"
                    />
                  )}
                  {active && (
                    <motion.span
                      layoutId="rail-active-bar"
                      transition={SPRINGS.snappy}
                      className="absolute left-0 top-2.5 bottom-2.5 z-10 w-[2.5px] rounded-r-full bg-[#16A23A]"
                    />
                  )}

                  <span
                    className={`relative z-10 flex h-10 w-10 shrink-0 items-center justify-center ${
                      active ? "text-[#0D7A32]" : "text-[#4F5B54]"
                    }`}
                  >
                    {item.icon}
                    {collapsed && (item.alertCount || item.alertDot) && (
                      <span
                        className={`absolute right-2 top-2 h-1.5 w-1.5 rounded-full ${
                          item.alertTone === "error" ? "bg-[#DC2626]" : "bg-[#D97706]"
                        }`}
                      />
                    )}
                  </span>

                  <motion.div
                    initial={false}
                    animate={{ opacity: expanded ? 1 : 0, x: expanded ? 0 : -4 }}
                    transition={labelTransition}
                    className="relative z-10 flex flex-1 items-center justify-between pr-2.5 whitespace-nowrap"
                  >
                    <span className={`text-[13px] ${active ? "font-medium" : "font-normal"}`}>
                      {item.label}
                    </span>

                    {item.alertDot && (
                      <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
                    )}

                    {item.alertCount !== undefined && (
                      <span
                        className={`rounded-[6px] px-1.5 py-0.5 font-mono-num text-[11px] font-medium ${
                          item.alertTone === "error"
                            ? "bg-[#DC2626]/[0.09] text-[#B42318]"
                            : "bg-[#D97706]/[0.09] text-[#9A5B06]"
                        }`}
                      >
                        {item.alertCount}
                      </span>
                    )}
                  </motion.div>
                </motion.button>
              );
            })}
          </nav>
        </LayoutGroup>
      </div>

      {/* Нижняя служебная зона — 3 тихих плоских строки без коробок */}
      <div className="border-t border-[#141A17]/[0.075] px-3 py-3 space-y-0.5">
        <motion.button
          type="button"
          whileTap={TAP_SCALE.button}
          transition={SPRINGS.tactile}
          onClick={() => setLiveTailOpen(!liveTailOpen)}
          title="Журнал событий (L)"
          className={`flex h-9 w-full items-center overflow-hidden rounded-[9px] text-left transition-colors ${
            liveTailOpen
              ? "bg-[#141A17]/[0.06] text-[#141A17]"
              : "text-[#4F5B54] hover:bg-[#141A17]/[0.04] hover:text-[#141A17]"
          }`}
        >
          <span className="flex h-9 w-10 shrink-0 items-center justify-center">
            <ScrollText className="h-4 w-4" />
          </span>
          <motion.div
            initial={false}
            animate={{ opacity: expanded ? 1 : 0, x: expanded ? 0 : -4 }}
            transition={labelTransition}
            className="flex flex-1 items-center justify-between pr-2.5 whitespace-nowrap"
          >
            <span className="text-[12.5px]">Журнал событий</span>
            <kbd className="font-mono-num text-[10.5px] text-[#848F88]">L</kbd>
          </motion.div>
        </motion.button>

        {dataMode === "demo" && (
          <motion.button
            type="button"
            whileTap={TAP_SCALE.button}
            transition={SPRINGS.tactile}
            onClick={() => setDiagnosticsOpen(true)}
            title="Проверка отказов и нагрузка (D)"
            className="flex h-9 w-full items-center overflow-hidden rounded-[9px] text-left text-[#4F5B54] transition-colors hover:bg-[#141A17]/[0.04] hover:text-[#141A17]"
          >
            <span className="relative flex h-9 w-10 shrink-0 items-center justify-center">
              <SlidersHorizontal className="h-4 w-4" />
              {collapsed && hasDegraded && (
                <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#D97706]" />
              )}
            </span>
            <motion.div
              initial={false}
              animate={{ opacity: expanded ? 1 : 0, x: expanded ? 0 : -4 }}
              transition={labelTransition}
              className="flex flex-1 items-center justify-between pr-2.5 whitespace-nowrap"
            >
              <span className="text-[12.5px]">Проверка отказов</span>
              {hasDegraded && <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />}
            </motion.div>
          </motion.button>
        )}

        <motion.button
          type="button"
          whileTap={TAP_SCALE.button}
          transition={SPRINGS.tactile}
          onClick={() => setMchdModalOpen(true)}
          title="Подпись УКЭП и доверенность МЧД 003"
          className="flex h-9 w-full items-center overflow-hidden rounded-[9px] text-left text-[#4F5B54] transition-colors hover:bg-[#141A17]/[0.04] hover:text-[#141A17]"
        >
          <span
            className={`relative flex h-9 w-10 shrink-0 items-center justify-center ${
              mchdConfigured ? "text-[#0D7A32]" : "text-[#848F88]"
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            {collapsed && mchdConfigured && (
              <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#16A23A]" />
            )}
          </span>
          <motion.div
            initial={false}
            animate={{ opacity: expanded ? 1 : 0, x: expanded ? 0 : -4 }}
            transition={labelTransition}
            className="flex flex-1 items-center justify-between pr-2.5 whitespace-nowrap"
          >
            <span className="text-[12.5px]">Подпись УКЭП</span>
            <span className="font-mono-num text-[11px] text-[#848F88]">
              {mchdConfigured ? "МЧД 003" : "Настроить"}
            </span>
          </motion.div>
        </motion.button>
      </div>
    </motion.aside>
  );
}
