import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, PanelLeftClose, PanelLeftOpen, ShieldCheck, Wrench } from "lucide-react";
import {
  KlDatabase,
  KlGitBranch,
  KlSearch,
  KlTable,
  KlWorkflow,
} from "@/components/icons";
import { GisAssetIcon } from "@/components/ui/GisAssetIcon";
import { SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { FarmProfile, ScreenId } from "@/types/etl";

interface SideNavProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
}

const PROFILE_META: Record<FarmProfile, { label: string; scope: string }> = {
  all: { label: "Все направления", scope: "Смешанное · 4 ГИС" },
  crop: { label: "Растениеводство", scope: "Зерно · Семена · ЕФИС" },
  livestock: { label: "Животноводство", scope: "ВетИС · Меркурий" },
};

export function SideNav({ collapsed, onToggleCollapse }: SideNavProps) {
  const {
    screen,
    setScreen,
    profile,
    setProfile,
    setCommandOpen,
    setDiagnosticsOpen,
    setMchdModalOpen,
    nsiConflicts,
    docs,
    transfers,
    endpoints,
    healthyGisCount,
    activeGisCount,
  } = useAgro();

  const [orgOpen, setOrgOpen] = useState(false);
  const orgRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (orgRef.current && !orgRef.current.contains(e.target as Node)) setOrgOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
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
  const activeTransfers = transfers.filter(
    (t) => (profile === "all" || t.profile === "all" || t.profile === profile) && t.status !== "paused"
  ).length;
  const hasDegraded = healthyGisCount < activeGisCount;

  const navItems: {
    id: ScreenId;
    label: string;
    icon: React.ReactNode;
    badge?: number | string;
    badgeTone?: "neutral" | "warn" | "error";
  }[] = [
    {
      id: "transfers",
      label: "Трансферы",
      icon: <KlWorkflow size={16} strokeWidth={1.8} />,
      badge: activeTransfers,
      badgeTone: "neutral",
    },
    {
      id: "endpoints",
      label: "Эндпоинты",
      icon: <KlDatabase size={16} strokeWidth={1.8} />,
      badge: endpoints.length,
      badgeTone: "neutral",
    },
    {
      id: "schemas",
      label: "Схемы и НСИ",
      icon: <KlGitBranch size={16} strokeWidth={1.8} />,
      badge: nsiConflicts.length > 0 ? nsiConflicts.length : undefined,
      badgeTone: "warn",
    },
    {
      id: "registry",
      label: "Реестр и Карантин",
      icon: <KlTable size={16} strokeWidth={1.8} />,
      badge: flkErrors > 0 ? flkErrors : undefined,
      badgeTone: "error",
    },
  ];

  return (
    <motion.aside
      aria-label="Навигация АгроШина Data Transfer"
      initial={false}
      animate={{ width: collapsed ? 68 : 244 }}
      transition={SPRINGS.liquid}
      className="liquid-glass-dark fixed bottom-3 left-3 top-3 z-30 flex flex-col justify-between rounded-[18px] p-2.5"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        {/* Top: Brand + Org / Profile Dropdown Selector */}
        <div className="relative" ref={orgRef}>
          <div className={`flex items-center ${collapsed ? "flex-col gap-2" : "justify-between gap-1.5"}`}>
            <button
              type="button"
              onClick={() => (collapsed ? onToggleCollapse() : setOrgOpen((v) => !v))}
              className={`group flex min-w-0 flex-1 items-center gap-2.5 rounded-[11px] p-1 text-left transition hover:bg-white/85 ${
                collapsed ? "justify-center" : ""
              }`}
              title="Агрохолдинг «Кубань-Агро» — выбор профиля"
            >
              <GisAssetIcon id="agroshina" size={30} />
              {!collapsed && (
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="flex items-center gap-1">
                    <span className="truncate font-display text-[13.5px] font-semibold text-[#0F1713]">
                      АгроШина
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#5B6B63] transition group-hover:text-[#0F1713]" />
                  </div>
                  <p className="truncate text-[10.5px] text-[#5B6B63]">
                    Кубань-Агро · {PROFILE_META[profile].label}
                  </p>
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? "Развернуть боковое меню" : "Свернуть боковое меню"}
              title={collapsed ? "Развернуть меню (⌘B)" : "Свернуть меню (⌘B)"}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#0F1713]/[0.09] bg-white/70 text-[#5B6B63] transition hover:bg-[#0F1713]/[0.06] hover:text-[#0F1713]"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-3.5 w-3.5" />
              ) : (
                <PanelLeftClose className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          {/* Dark Liquid Glass Profile Selector Dropdown */}
          <AnimatePresence>
            {orgOpen && !collapsed && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.97 }}
                transition={SPRINGS.snappy}
                className="liquid-glass-drawer absolute left-0 right-0 top-[46px] z-50 rounded-[14px] p-1.5"
              >
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#7A8A82]">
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
                      className={`flex w-full items-center justify-between rounded-[9px] px-2.5 py-2 text-left transition ${
                        active
                          ? "bg-[#0F1713]/[0.07] text-[#0F1713]"
                          : "text-[#5B6B63] hover:bg-[#0F1713]/[0.04] hover:text-[#0F1713]"
                      }`}
                    >
                      <div>
                        <div className="text-[12px] font-medium">{PROFILE_META[p].label}</div>
                        <div className="text-[10.5px] text-[#7A8A82]">{PROFILE_META[p].scope}</div>
                      </div>
                      {active && <span className="h-1.5 w-1.5 rounded-full bg-[#16A23A]" />}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Command Palette Trigger (⌘K) */}
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          title="Быстрый поиск и команды (⌘K)"
          className={`flex items-center rounded-[10px] border border-[#0F1713]/[0.09] bg-white/70 text-[#5B6B63] transition hover:border-[#0F1713]/[0.18] hover:bg-white/90 hover:text-[#0F1713] ${
            collapsed ? "h-9 justify-center px-0" : "h-9 justify-between px-2.5"
          }`}
        >
          <span className="inline-flex items-center gap-2 text-[12px]">
            <KlSearch size={14} />
            {!collapsed && <span>Поиск и команды...</span>}
          </span>
          {!collapsed && (
            <kbd className="rounded bg-[#0F1713]/[0.055] px-1.5 py-0.5 font-mono-num text-[10px] text-[#5B6B63]">
              ⌘K
            </kbd>
          )}
        </button>

        {/* Primary 4-Section Yandex Data Transfer Navigation */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden">
          {!collapsed && (
            <div className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-[#7A8A82]">
              Data Transfer АПК
            </div>
          )}
          <nav className="space-y-0.5">
            {navItems.map((item) => {
              const active = screen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setScreen(item.id)}
                  title={collapsed ? item.label : undefined}
                  className={`relative flex w-full items-center rounded-[10px] transition-colors ${
                    collapsed ? "h-10 justify-center px-0" : "h-9 justify-between px-2.5"
                  } ${
                    active
                      ? "text-[#0F1713]"
                      : "text-[#5B6B63] hover:bg-[#0F1713]/[0.04] hover:text-[#0F1713]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="side-nav-dark-pill"
                      transition={SPRINGS.snappy}
                      className="dark-pill-active absolute inset-0 -z-10 rounded-[10px]"
                    />
                  )}
                  {active && !collapsed && (
                    <motion.span
                      layoutId="side-nav-dark-bar"
                      transition={SPRINGS.snappy}
                      className="absolute bottom-2 left-0 top-2 w-[2px] rounded-full bg-[#16A23A]"
                    />
                  )}

                  <span className="inline-flex items-center gap-2.5">
                    <span className={active ? "text-[#16A23A]" : "text-[#5B6B63]"}>{item.icon}</span>
                    {!collapsed && <span className="text-[13px] font-medium">{item.label}</span>}
                  </span>

                  {!collapsed && item.badge !== undefined && (
                    <span
                      className={`rounded-[6px] px-1.5 py-[1px] font-mono-num text-[10.5px] font-medium ${
                        item.badgeTone === "error"
                          ? "bg-red-500/14 text-red-600"
                          : item.badgeTone === "warn"
                          ? "bg-amber-500/14 text-amber-700"
                          : "bg-[#0F1713]/[0.055] text-[#5B6B63]"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Compact GIS Health Indicator List (Expanded only) */}
          {!collapsed && (
            <div className="mt-5 border-t border-[#0F1713]/[0.07] pt-3.5">
              <div className="mb-2 flex items-center justify-between px-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7A8A82]">
                  Шлюзы ФГИС
                </span>
                <span
                  className={`font-mono-num text-[10.5px] font-medium ${
                    hasDegraded ? "text-red-600" : "text-[#0F7A32]"
                  }`}
                >
                  {healthyGisCount}/{activeGisCount}
                </span>
              </div>
              <div className="space-y-1 px-1">
                {(
                  [
                    { id: "zerno", name: "ФГИС «Зерно»" },
                    { id: "semena", name: "ФГИС «Семена»" },
                    { id: "zemlya", name: "ЕФИС ЗСН" },
                    { id: "vetis", name: "ФГИС «ВетИС»" },
                  ] as const
                ).map((g) => {
                  const ep = endpoints.find((e) => e.gisId === g.id);
                  const isDown = ep?.status === "offline";
                  const isWarn = ep?.status === "throttled";
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setScreen("endpoints")}
                      className="flex w-full items-center justify-between rounded-[8px] px-1.5 py-1 text-left transition hover:bg-[#0F1713]/[0.04]"
                    >
                      <span className="inline-flex min-w-0 items-center gap-2">
                        <GisAssetIcon id={g.id} size={18} className="rounded-[5px]" />
                        <span className="truncate text-[11.5px] text-[#4A5A52]">{g.name}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-mono-num text-[10px] text-[#7A8A82]">
                        {isDown ? (
                          <span className="text-red-600">503</span>
                        ) : isWarn ? (
                          <span className="text-amber-700">30%</span>
                        ) : (
                          <span>{ep?.latencyMs ?? 96}ms</span>
                        )}
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isDown
                              ? "bg-red-500"
                              : isWarn
                              ? "bg-amber-400"
                              : "bg-[#16A23A]"
                          }`}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom: CryptoPro DSS / MChD 003 Status + Engineering Diagnostics */}
      <div className="mt-2 space-y-1.5 border-t border-[#0F1713]/[0.08] pt-2.5">
        {!collapsed ? (
          <button
            type="button"
            onClick={() => setMchdModalOpen(true)}
            title="Открыть сертификат УКЭП и МЧД формат 003"
            className="flex w-full items-center justify-between rounded-[10px] border border-[#0F1713]/[0.07] bg-white/65 px-2.5 py-2 text-left transition hover:border-[#16A23A]/30 hover:bg-white/85"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 text-[#16A23A]" />
              <div className="leading-tight">
                <div className="text-[11px] font-medium text-[#0F1713]">УКЭП · МЧД 003</div>
                <div className="font-mono-num text-[9.5px] text-[#7A8A82]">КриптоПро DSS · OK</div>
              </div>
            </div>
            <span className="h-1.5 w-1.5 rounded-full bg-[#16A23A] shadow-[0_0_6px_rgba(16,214,131,0.5)]" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setMchdModalOpen(true)}
            title="УКЭП · МЧД 003 (КриптоПро DSS · OK)"
            className="flex h-9 w-full items-center justify-center rounded-[10px] border border-[#0F1713]/[0.08] bg-white/65 text-[#16A23A] transition hover:border-[#16A23A]/35 hover:bg-white/90"
          >
            <ShieldCheck className="h-4 w-4" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setDiagnosticsOpen(true)}
          title="Диагностика отказоустойчивости и нагрузки"
          className={`flex w-full items-center rounded-[10px] border border-[#0F1713]/[0.08] bg-[#0F1713]/[0.025] text-[#5B6B63] transition hover:border-[#0F1713]/[0.18] hover:bg-white/90 hover:text-[#0F1713] ${
            collapsed ? "h-9 justify-center px-0" : "h-8 justify-between px-2.5"
          }`}
        >
          <span className="inline-flex items-center gap-2 text-[11.5px] font-medium">
            <Wrench className="h-3.5 w-3.5" />
            {!collapsed && <span>Диагностика / Тест</span>}
          </span>
          {!collapsed && hasDegraded && (
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" />
          )}
        </button>
      </div>
    </motion.aside>
  );
}
