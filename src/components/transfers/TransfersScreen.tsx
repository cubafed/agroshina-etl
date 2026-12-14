import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { AlertTriangle, ArrowUpRight, CloudDownload, FileText, Pause, Play, Radio, RefreshCw, Trash2 } from "lucide-react";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { CopyBadge } from "@/components/ui/CopyBadge";
import { GisAssetIcon } from "@/components/ui/GisAssetIcon";
import { LiveEmptyWorkspaceCard } from "@/components/ui/LiveEmptyWorkspaceCard";
import { DETAIL_CROSS_SLIDE, PAGE_VARIANTS, SPRINGS, TAP_SCALE, TRANSITIONS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { GisHealth, GisId, ODataPollIntervalSec, TransferStatus } from "@/types/etl";
import { DarkThroughputChart } from "./DarkThroughputChart";
import { TransferRouteSvg } from "./TransferRouteSvg";

const GIS_FILTERS: { id: GisId | "all"; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "zerno", label: "Зерно" },
  { id: "semena", label: "Семена" },
  { id: "zemlya", label: "Земля" },
  { id: "vetis", label: "ВетИС" },
];

const GIS_SHORT: Record<GisId, string> = {
  zerno: "Зерно",
  semena: "Семена",
  zemlya: "Земля",
  vetis: "ВетИС",
};

const STATUS_META: Record<
  TransferStatus,
  { label: string; dot: string; isProblem: boolean; toneClass: string }
> = {
  active: {
    label: "Работает",
    dot: "bg-[#16A23A]",
    isProblem: false,
    toneClass: "text-[#141A17]",
  },
  syncing: {
    label: "Доотправка",
    dot: "bg-[#2563EB] animate-pulse",
    isProblem: false,
    toneClass: "text-[#4F5B54]",
  },
  paused: {
    label: "На паузе",
    dot: "border border-[#848F88] bg-transparent",
    isProblem: false,
    toneClass: "text-[#848F88]",
  },
  buffering: {
    label: "Буфер ожидания",
    dot: "bg-[#D97706]",
    isProblem: true,
    toneClass: "rounded-[6px] bg-[#D97706]/[0.09] px-2 py-0.5 font-medium text-[#9A5B06]",
  },
  error: {
    label: "Остановлен",
    dot: "bg-[#DC2626]",
    isProblem: true,
    toneClass: "rounded-[6px] bg-[#DC2626]/[0.085] px-2 py-0.5 font-medium text-[#B42318]",
  },
};

function formatDelay(ms: number): string {
  if (ms <= 0) return "—";
  if (ms >= 1000) return `${(ms / 1000).toFixed(2).replace(".", ",")} с`;
  return `${ms} мс`;
}

export function TransfersScreen() {
  const {
    dataMode,
    profile,
    transfers,
    selectedTransferId,
    setSelectedTransferId,
    syncTransferNow,
    toggleTransferPause,
    deleteTransfer,
    gisNodes,
    setGisHealth,
    replayOutboxForGis,
    docs,
    setLiveTailOpen,
    navigateToRegistryFiltered,
    odataPollIntervalSec,
    setOdataPollIntervalSec,
    odataAutoWriteBack,
    setOdataAutoWriteBack,
    odataLastPollAt,
    pullFromODataEndpoint,
    syncingODataEndpointId,
    downloadAgroRentgenReport,
  } = useAgro();

  const [gisFilter, setGisFilter] = useState<GisId | "all">("all");
  const [sortBy, setSortBy] = useState<"volume" | "delay">("volume");
  const [faultMenuOpen, setFaultMenuOpen] = useState(false);
  const faultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (faultRef.current && !faultRef.current.contains(e.target as Node)) {
        setFaultMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const availableGisFilters = useMemo(() => {
    if (profile === "crop") return GIS_FILTERS.filter((f) => f.id !== "vetis");
    if (profile === "livestock") return GIS_FILTERS.filter((f) => f.id === "all" || f.id === "vetis");
    return GIS_FILTERS;
  }, [profile]);

  // Сброс несовместимого фильтра ГИС при переключении профиля хозяйства
  useEffect(() => {
    if (!availableGisFilters.some((f) => f.id === gisFilter)) {
      setGisFilter("all");
    }
  }, [availableGisFilters, gisFilter]);

  const visibleTransfers = useMemo(() => {
    const list = transfers.filter((t) => {
      if (profile !== "all" && t.profile !== "all" && t.profile !== profile) return false;
      if (gisFilter !== "all" && !t.targetGis.includes(gisFilter)) return false;
      return true;
    });
    return [...list].sort((a, b) =>
      sortBy === "volume" ? b.totalTransferred - a.totalTransferred : b.lagMs - a.lagMs
    );
  }, [transfers, profile, gisFilter, sortBy]);

  const selected = useMemo(
    () =>
      visibleTransfers.find((t) => t.id === selectedTransferId) ??
      visibleTransfers[0] ??
      null,
    [visibleTransfers, selectedTransferId]
  );

  // Навигация стрелками ↑ / ↓ и J / K мгновенно переключает правую Detail-панель
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.metaKey || e.ctrlKey || e.altKey || visibleTransfers.length === 0) return;

      const curIdx = visibleTransfers.findIndex((t) => t.id === selected?.id);
      if (e.key === "ArrowDown" || e.key.toLowerCase() === "j") {
        e.preventDefault();
        const next = visibleTransfers[Math.min(visibleTransfers.length - 1, curIdx + 1)];
        if (next) setSelectedTransferId(next.id);
      } else if (e.key === "ArrowUp" || e.key.toLowerCase() === "k") {
        e.preventDefault();
        const prev = visibleTransfers[Math.max(0, curIdx - 1)];
        if (prev) setSelectedTransferId(prev.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visibleTransfers, selected?.id, setSelectedTransferId]);

  const visibleGis = useMemo(
    () => gisNodes.filter((g) => g.profiles.includes(profile)),
    [gisNodes, profile]
  );

  const profileDocs = useMemo(
    () => docs.filter((d) => profile === "all" || d.profile === profile),
    [docs, profile]
  );

  const total24h = visibleTransfers.reduce((a, t) => a + t.totalTransferred, 0);
  const runningTransfers = visibleTransfers.filter((t) => t.lagMs > 0);
  const avgLag = runningTransfers.length
    ? Math.round(runningTransfers.reduce((a, t) => a + t.lagMs, 0) / runningTransfers.length)
    : 0;
  const totalQueued = visibleGis.reduce((a, g) => a + g.queuedCount, 0);
  const quarantineCount = useMemo(
    () => profileDocs.filter((d) => d.status === "error").length,
    [profileDocs]
  );
  const validDocsCount = useMemo(
    () => profileDocs.filter((d) => d.status === "delivered").length,
    [profileDocs]
  );
  const livePassPct =
    profileDocs.length > 0 ? Number(((validDocsCount / profileDocs.length) * 100).toFixed(1)) : 0;

  const selectedGisNodes = useMemo(
    () =>
      selected
        ? selected.targetGis
            .map((gid) => gisNodes.find((g) => g.id === gid))
            .filter((g): g is NonNullable<typeof g> => Boolean(g))
        : [],
    [selected, gisNodes]
  );

  if (dataMode === "live" && docs.length === 0 && transfers.length === 0) {
    return (
      <motion.div
        variants={PAGE_VARIANTS}
        initial="initial"
        animate="animate"
        exit="exit"
        className="space-y-4"
      >
        <LiveEmptyWorkspaceCard />
      </motion.div>
    );
  }

  return (
    <motion.div
      variants={PAGE_VARIANTS}
      initial="initial"
      animate="animate"
      exit="exit"
      className="space-y-4"
    >
      {/* Верхняя чистая строка показателей на полотне — без 4 рамочных коробок */}
      <section className="flex flex-wrap items-end justify-between gap-6 border-b border-[#141A17]/[0.075] pb-4 pt-1">
        <div className="flex flex-wrap items-baseline gap-x-9 gap-y-4">
          <div>
            <div className="text-[12px] font-medium text-[#4F5B54]">
              {dataMode === "live" ? "Обработано строк" : "Передано за сутки"}
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-[29px] leading-[32px] font-medium tracking-[-0.03em] text-[#141A17]">
                <AnimatedNumber value={dataMode === "live" ? profileDocs.length : total24h} />
              </span>
              <span className="text-[12px] text-[#848F88]">документов</span>
            </div>
          </div>

          <div className="hidden h-9 w-[1px] bg-[#141A17]/[0.075] sm:block" />

          {dataMode === "live" ? (
            <div>
              <div className="text-[12px] font-medium text-[#4F5B54]">Прошли ФЛК</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-display text-[29px] leading-[32px] font-medium tracking-[-0.03em] text-[#0D7A32]">
                  <AnimatedNumber
                    value={livePassPct}
                    decimals={1}
                    suffix="%"
                    format={(n) => n.toFixed(1).replace(".", ",")}
                  />
                </span>
                <span className="text-[12px] text-[#848F88]">
                  {validDocsCount} из {profileDocs.length} готовы к выгрузке
                </span>
              </div>
            </div>
          ) : (
            <div>
              <div className="text-[12px] font-medium text-[#4F5B54]">Средняя задержка</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-display text-[29px] leading-[32px] font-medium tracking-[-0.03em] text-[#141A17]">
                  {avgLag > 0 ? (
                    <AnimatedNumber
                      value={avgLag / 1000}
                      decimals={2}
                      suffix=" с"
                      format={(n) => n.toFixed(2).replace(".", ",")}
                    />
                  ) : (
                    "—"
                  )}
                </span>
                <span className="text-[12px] text-[#848F88]">норма до 2 с</span>
              </div>
            </div>
          )}

          <div className="hidden h-9 w-[1px] bg-[#141A17]/[0.075] sm:block" />

          <div>
            <div className="text-[12px] font-medium text-[#4F5B54]">
              {dataMode === "live" ? "Карантин ФЛК" : "Очередь и карантин"}
            </div>
            <div className="mt-1 flex items-baseline gap-3">
              {dataMode === "demo" && (
                <>
                  <span
                    className={`font-display text-[29px] leading-[32px] font-medium tracking-[-0.03em] ${
                      totalQueued > 0 ? "text-[#9A5B06]" : "text-[#141A17]"
                    }`}
                  >
                    <AnimatedNumber value={totalQueued} />
                  </span>
                  <span className="text-[12px] text-[#848F88]">в буфере</span>
                </>
              )}
              {dataMode === "live" && (
                <span
                  className={`font-display text-[29px] leading-[32px] font-medium tracking-[-0.03em] ${
                    quarantineCount > 0 ? "text-[#B42318]" : "text-[#0D7A32]"
                  }`}
                >
                  <AnimatedNumber value={quarantineCount} />
                </span>
              )}
              {quarantineCount > 0 ? (
                <button
                  type="button"
                  onClick={() => navigateToRegistryFiltered({ status: "error" })}
                  className="inline-flex items-center gap-1 rounded-[6px] bg-[#DC2626]/[0.08] px-2 py-0.5 text-[12px] font-medium text-[#B42318] transition-colors hover:bg-[#DC2626]/[0.14]"
                >
                  <span>{quarantineCount} на проверке ФЛК</span>
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              ) : (
                dataMode === "live" && (
                  <span className="text-[12px] text-[#0D7A32]">Ошибок нет</span>
                )
              )}
            </div>
          </div>
        </div>

        {/* Тихий фильтр по целевым ФГИС */}
        <LayoutGroup id="transfers-gis-filter">
          <div className="flex items-center gap-1">
            {availableGisFilters.map((f) => {
              const active = gisFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setGisFilter(f.id)}
                  className={`relative rounded-[8px] px-2.5 py-1.5 text-[12.5px] transition-colors ${
                    active ? "font-medium text-[#141A17]" : "text-[#4F5B54] hover:text-[#141A17]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="transfers-gis-pill"
                      transition={SPRINGS.snappy}
                      className="porcelain-nav-active absolute inset-0 rounded-[8px]"
                    />
                  )}
                  <span className="relative z-10">{f.label}</span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>
      </section>

      {/* Живой контур авто-опроса 1С OData (CDC Watch Mode) + Авто Write-Back + АгроРентген (только в Реальных данных) */}
      {dataMode === "live" && (
        <section
          data-testid="odata-watch-bar"
          className="porcelain-canvas flex flex-wrap items-center justify-between gap-3 rounded-[14px] px-4 py-2.5 text-[12px]"
        >
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Radio
                className={`h-3.5 w-3.5 ${
                  odataPollIntervalSec > 0
                    ? "animate-pulse text-[#16A23A]"
                    : "text-[#848F88]"
                }`}
              />
              <span className="font-medium text-[#141A17]">Авто-опрос 1С OData:</span>
            </div>

            <div className="inline-flex rounded-[8px] bg-[#141A17]/[0.04] p-0.5">
              {([0, 5, 15, 30] as ODataPollIntervalSec[]).map((sec) => {
                const active = odataPollIntervalSec === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    data-testid={`odata-poll-${sec}`}
                    onClick={() => setOdataPollIntervalSec(sec)}
                    className={`rounded-[6px] px-2.5 py-1 font-mono-num text-[11.5px] font-medium transition-colors ${
                      active
                        ? "bg-white text-[#141A17] shadow-xs"
                        : "text-[#4F5B54] hover:text-[#141A17]"
                    }`}
                  >
                    {sec === 0 ? "Выкл" : `${sec}с`}
                  </button>
                );
              })}
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-[#4F5B54]">
              <button
                type="button"
                role="switch"
                aria-checked={odataAutoWriteBack}
                data-testid="odata-autowb-toggle"
                onClick={() => setOdataAutoWriteBack(!odataAutoWriteBack)}
                className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                  odataAutoWriteBack ? "bg-[#16A23A]" : "bg-[#141A17]/[0.16]"
                }`}
              >
                <span
                  className={`toggle-thumb inline-block h-3 w-3 rounded-full bg-white shadow-xs transition-transform ${
                    odataAutoWriteBack ? "translate-x-[14px]" : "translate-x-[2px]"
                  }`}
                />
              </button>
              <span className="text-[12px] text-[#141A17]">Авто Write-Back</span>
            </label>

            {odataLastPollAt && (
              <span className="font-mono-num text-[11px] text-[#848F88]">
                Опрос: {odataLastPollAt}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={syncingODataEndpointId !== null}
              onClick={() => void pullFromODataEndpoint()}
              data-testid="transfers-odata-pull-btn"
              className="btn-agro-secondary inline-flex h-7 items-center gap-1.5 rounded-[7px] px-2.5 text-[11.5px] font-medium disabled:opacity-50"
            >
              <CloudDownload className="h-3.5 w-3.5 text-[#0D7A32]" />
              <span>{syncingODataEndpointId ? "Обмен…" : "Забрать сейчас"}</span>
            </button>
            <button
              type="button"
              onClick={() => downloadAgroRentgenReport()}
              data-testid="transfers-agrorentgen-btn"
              className="btn-agro-secondary inline-flex h-7 items-center gap-1.5 rounded-[7px] px-2.5 text-[11.5px] font-medium"
            >
              <FileText className="h-3.5 w-3.5 text-[#0D7A32]" />
              <span>Отчёт «АгроРентген»</span>
            </button>
          </div>
        </section>
      )}

      {/* Единое светлое полотно: Split Master–Detail (36% / 64%) */}
      <section className="porcelain-canvas grid min-h-[calc(100vh-192px)] grid-cols-1 overflow-hidden rounded-[18px] lg:grid-cols-[360px_minmax(0,1fr)] xl:grid-cols-[410px_minmax(0,1fr)] lg:divide-x lg:divide-[#141A17]/[0.075]">
        {/* ЛЕВАЯ КОЛОНКА MASTER: чистый список потоков */}
        <div className="flex flex-col">
          <div className="flex h-11 items-center justify-between border-b border-[#141A17]/[0.075] px-4">
            <span className="text-[12.5px] font-medium text-[#4F5B54]">
              Потоки · <span className="font-mono-num text-[#141A17]">{visibleTransfers.length}</span>
            </span>

            <button
              type="button"
              onClick={() => setSortBy((s) => (s === "volume" ? "delay" : "volume"))}
              className="text-[12px] text-[#848F88] transition-colors hover:text-[#141A17]"
            >
              {sortBy === "volume" ? "По объёму" : "По задержке"}
            </button>
          </div>

          <LayoutGroup id="master-transfers-list">
            <div className="flex-1 divide-y divide-[#141A17]/[0.065] overflow-y-auto">
              {visibleTransfers.length === 0 ? (
                <div className="px-4 py-12 text-center text-[13px] text-[#848F88]">
                  Нет потоков по выбранному фильтру
                </div>
              ) : (
                visibleTransfers.map((tr) => {
                  const isSelected = selected?.id === tr.id;
                  const meta = STATUS_META[tr.status];

                  return (
                    <motion.button
                      key={tr.id}
                      type="button"
                      whileTap={TAP_SCALE.row}
                      transition={SPRINGS.tactile}
                      onClick={() => setSelectedTransferId(tr.id)}
                      className={`relative block w-full px-4 py-3.5 text-left transition-colors ${
                        isSelected ? "" : "hover:bg-[#141A17]/[0.028]"
                      }`}
                    >
                      {isSelected && (
                        <>
                          <motion.span
                            layoutId="transfer-active-surface"
                            transition={SPRINGS.snappy}
                            className="pointer-events-none absolute inset-0 bg-[#16A23A]/[0.055]"
                          />
                          <motion.span
                            layoutId="transfer-active-bar"
                            transition={SPRINGS.snappy}
                            className="pointer-events-none absolute bottom-2 left-0 top-2 w-[2.5px] rounded-r-full bg-[#16A23A]"
                          />
                        </>
                      )}

                      <div className="relative z-10">
                        {/* Верхняя строка: статус-точка + название + объём */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${meta.dot}`} />
                            <span className="truncate text-[13.5px] font-medium text-[#141A17]">
                              {tr.name}
                            </span>
                          </div>
                          <span className="shrink-0 font-mono-num text-[13px] font-medium text-[#141A17]">
                            {tr.totalTransferred.toLocaleString("ru-RU")}
                          </span>
                        </div>

                        {/* Нижняя строка: маршрут с иконками + задержка / отклонение */}
                        <div className="mt-2 flex items-center justify-between gap-2 pl-3.5">
                          <div className="flex min-w-0 items-center gap-1.5 text-[12px] text-[#4F5B54]">
                            <span className="truncate max-w-[125px]">{tr.sourceLabels[0]}</span>
                            <span className="text-[#848F88]">→</span>
                            <div className="flex items-center gap-1.5">
                              {tr.targetGis.map((gid) => (
                                <span key={gid} className="inline-flex items-center gap-1">
                                  <GisAssetIcon id={gid} size={20} />
                                  <span className="text-[12px] text-[#4F5B54]">{GIS_SHORT[gid]}</span>
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="shrink-0 text-right">
                            {meta.isProblem ? (
                              <span className={`inline-flex items-center text-[11.5px] ${meta.toneClass}`}>
                                {tr.status === "buffering" && tr.queuedInOutbox > 0
                                  ? `Буфер · ${tr.queuedInOutbox}`
                                  : meta.label}
                              </span>
                            ) : tr.status === "paused" ? (
                              <span className="text-[11.5px] text-[#848F88]">На паузе</span>
                            ) : dataMode === "live" ? (
                              <span className="font-mono-num text-[11.5px] text-[#0D7A32]">
                                {tr.flkPassPct.toFixed(0)}% ФЛК
                              </span>
                            ) : (
                              <span className="font-mono-num text-[11.5px] text-[#848F88]">
                                {formatDelay(tr.lagMs)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </motion.button>
                  );
                })
              )}
            </div>
          </LayoutGroup>
        </div>

        {/* ПРАВАЯ КОЛОНКА DETAIL: живой разбор выбранного потока */}
        <div className="min-w-0">
          {selected ? (
            <motion.div
              key={selected.id}
              variants={DETAIL_CROSS_SLIDE}
              initial="initial"
              animate="animate"
              className="divide-y divide-[#141A17]/[0.075]"
            >
              {/* Секция 1: Заголовок потока и прямое управление */}
              <div className="px-6 py-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[12px]">
                      <span
                        className={`inline-flex items-center gap-1.5 ${STATUS_META[selected.status].toneClass}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${STATUS_META[selected.status].dot}`}
                        />
                        <span>{STATUS_META[selected.status].label}</span>
                      </span>
                      <span className="text-[#848F88]">·</span>
                      <CopyBadge value={selected.code} className="font-mono-num text-[12px] text-[#4F5B54]" />
                      <span className="text-[#848F88]">·</span>
                      <span className="text-[#4F5B54]">{selected.modeLabel}</span>
                      <span className="text-[#848F88]">·</span>
                      <span className="text-[#848F88]">{selected.schedule}</span>
                    </div>

                    <h2 className="mt-2 font-display text-[18px] leading-[24px] font-medium text-[#141A17]">
                      {selected.name}
                    </h2>
                    <p className="mt-1 text-[13px] leading-[1.48] text-[#4F5B54]">
                      {selected.description}
                    </p>
                  </div>

                  {/* Прямые действия без прыжков по модалкам */}
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <motion.button
                      type="button"
                      whileTap={TAP_SCALE.button}
                      transition={SPRINGS.tactile}
                      onClick={() => syncTransferNow(selected.id)}
                      disabled={selected.status === "syncing"}
                      className="btn-agro-secondary inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3 text-[12.5px] font-medium disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 text-[#4F5B54] ${
                          selected.status === "syncing" ? "animate-spin text-[#0D7A32]" : ""
                        }`}
                      />
                      <span>
                        {selected.status === "syncing"
                          ? "Обновляется…"
                          : dataMode === "live"
                          ? "Перепроверить ФЛК"
                          : "Обновить"}
                      </span>
                    </motion.button>

                    {(dataMode === "demo" || selected.isCustom) && (
                      <motion.button
                        type="button"
                        whileTap={TAP_SCALE.button}
                        transition={SPRINGS.tactile}
                        onClick={() => toggleTransferPause(selected.id)}
                        className="btn-agro-secondary inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3 text-[12.5px] font-medium"
                      >
                        {selected.userPaused ? (
                          <>
                            <Play className="h-3.5 w-3.5 text-[#0D7A32]" />
                            <span>Возобновить</span>
                          </>
                        ) : (
                          <>
                            <Pause className="h-3.5 w-3.5 text-[#4F5B54]" />
                            <span>Пауза</span>
                          </>
                        )}
                      </motion.button>
                    )}

                    {/* Локальный поповер «Тест сбоя» (только в демо-режиме) */}
                    {dataMode === "demo" && (
                      <div className="relative" ref={faultRef}>
                        <motion.button
                          type="button"
                          whileTap={TAP_SCALE.button}
                          transition={SPRINGS.tactile}
                          onClick={() => setFaultMenuOpen((v) => !v)}
                          className={`inline-flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 text-[12.5px] font-medium transition-colors ${
                            selected.status === "buffering"
                              ? "bg-[#D97706]/[0.1] text-[#9A5B06] hover:bg-[#D97706]/[0.16]"
                              : "btn-agro-secondary"
                          }`}
                        >
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>Тест сбоя</span>
                        </motion.button>

                        <AnimatePresence>
                          {faultMenuOpen && (
                            <motion.div
                              initial={{ opacity: 0, y: 6, scale: 0.97 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: 4, scale: 0.98 }}
                              transition={TRANSITIONS.dialogEnter}
                              className="porcelain-elevated absolute right-0 top-[38px] z-30 w-[300px] rounded-[14px] p-3"
                            >
                              <div className="mb-2 text-[12px] font-medium text-[#141A17]">
                                Имитация состояния шлюзов потока
                              </div>
                              <div className="space-y-2.5">
                                {selectedGisNodes.map((g) => (
                                  <div key={g.id} className="space-y-1.5">
                                    <div className="flex items-center justify-between text-[12px]">
                                      <span className="inline-flex items-center gap-1.5 font-medium text-[#141A17]">
                                        <GisAssetIcon id={g.id} size={20} />
                                        {g.fullName}
                                      </span>
                                      {g.queuedCount > 0 && g.health !== "down" && (
                                        <button
                                          type="button"
                                          onClick={() => replayOutboxForGis(g.id)}
                                          className="text-[11px] font-medium text-[#0D7A32] hover:underline"
                                        >
                                          Выгрузить ({g.queuedCount})
                                        </button>
                                      )}
                                    </div>
                                    <div className="grid grid-cols-3 gap-1 rounded-[8px] bg-[#141A17]/[0.04] p-0.5">
                                      {(
                                        [
                                          { h: "healthy", label: "Штатно" },
                                          { h: "throttled", label: "Лимит 35%" },
                                          { h: "down", label: "Сбой 503" },
                                        ] as { h: GisHealth; label: string }[]
                                      ).map((opt) => {
                                        const active = g.health === opt.h;
                                        return (
                                          <button
                                            key={opt.h}
                                            type="button"
                                            onClick={() => setGisHealth(g.id, opt.h)}
                                            className={`rounded-[6px] py-1 text-[11px] font-medium transition-colors ${
                                              active
                                                ? opt.h === "down"
                                                  ? "bg-[#DC2626] text-white"
                                                  : opt.h === "throttled"
                                                  ? "bg-[#D97706] text-white"
                                                  : "bg-white text-[#141A17] shadow-xs"
                                                : "text-[#4F5B54] hover:text-[#141A17]"
                                            }`}
                                          >
                                            {opt.label}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    )}

                    {selected.isCustom && (
                      <motion.button
                        type="button"
                        whileTap={TAP_SCALE.compact}
                        transition={SPRINGS.tactile}
                        onClick={() => deleteTransfer(selected.id)}
                        title="Удалить пользовательский поток"
                        className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#848F88] transition-colors hover:bg-[#DC2626]/[0.08] hover:text-[#B42318]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </motion.button>
                    )}
                  </div>
                </div>
              </div>

              {/* Секция 2: Живой 60fps маршрут выбранного потока */}
              <div className="px-6 py-4">
                <TransferRouteSvg transfer={selected} />
              </div>

              {/* Секция 3: Показатели потока без рамок + график (Демо) или честная сводка ФЛК (Реальные данные) */}
              <div className="px-6 py-4">
                {dataMode === "live" ? (
                  (() => {
                    const trDocs = docs.filter((d) => selected.targetGis.includes(d.gisId));
                    const okCount = trDocs.filter((d) => d.status === "delivered").length;
                    const errCount = trDocs.filter((d) => d.status === "error").length;
                    const okPct = trDocs.length > 0 ? Math.round((okCount / trDocs.length) * 100) : 0;
                    return (
                      <div className="space-y-3.5">
                        <div className="flex flex-wrap items-baseline gap-x-8 gap-y-2">
                          <div>
                            <div className="text-[11.5px] text-[#848F88]">Строк в контуре</div>
                            <div className="mt-0.5 flex items-baseline gap-1">
                              <span className="font-display text-[20px] font-medium text-[#141A17]">
                                <AnimatedNumber value={trDocs.length} contextKey={selected.id} />
                              </span>
                              <span className="text-[12px] text-[#848F88]">док.</span>
                            </div>
                          </div>

                          <div>
                            <div className="text-[11.5px] text-[#848F88]">Готовы к экспорту</div>
                            <div className="mt-0.5 font-display text-[20px] font-medium text-[#0D7A32]">
                              <AnimatedNumber
                                value={selected.flkPassPct}
                                contextKey={selected.id}
                                decimals={1}
                                suffix="%"
                                format={(n) => n.toFixed(1).replace(".", ",")}
                              />
                            </div>
                          </div>

                          <div>
                            <div className="text-[11.5px] text-[#848F88]">В карантине ФЛК</div>
                            <div className="mt-0.5 font-display text-[20px] font-medium text-[#B42318]">
                              <AnimatedNumber value={errCount} contextKey={selected.id} />
                            </div>
                          </div>

                          <div>
                            <div className="text-[11.5px] text-[#848F88]">Последний разбор</div>
                            <div className="mt-0.5 text-[14px] font-medium text-[#141A17]">
                              {selected.lastSyncAt}
                            </div>
                          </div>
                        </div>

                        <div className="rounded-[12px] bg-[#141A17]/[0.024] p-3">
                          <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
                            <span className="text-[#4F5B54]">
                              Валидация реального файла: <strong className="text-[#0D7A32]">{okCount} валидных</strong> ·{" "}
                              <strong className={errCount > 0 ? "text-[#B42318]" : "text-[#4F5B54]"}>
                                {errCount} в карантине
                              </strong>
                            </span>
                            {errCount > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  navigateToRegistryFiltered({
                                    status: "error",
                                    gis:
                                      selected.targetGis.length === 1
                                        ? selected.targetGis[0]
                                        : "all",
                                  })
                                }
                                className="font-medium text-[#0D7A32] hover:underline"
                              >
                                Разобрать в реестре →
                              </button>
                            )}
                          </div>
                          <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#141A17]/[0.08]">
                            <div
                              className="h-full bg-[#16A23A] transition-all duration-300"
                              style={{ width: `${okPct}%` }}
                            />
                            {errCount > 0 && (
                              <div
                                className="h-full bg-[#DC2626]/80 transition-all duration-300"
                                style={{ width: `${100 - okPct}%` }}
                              />
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <>
                    <div className="mb-4 flex flex-wrap items-baseline gap-x-8 gap-y-2">
                      <div>
                        <div className="text-[11.5px] text-[#848F88]">Скорость потока</div>
                        <div className="mt-0.5 flex items-baseline gap-1">
                          <span className="font-display text-[20px] font-medium text-[#141A17]">
                            <AnimatedNumber
                              value={selected.effectiveRowsPerHour}
                              contextKey={selected.id}
                            />
                          </span>
                          <span className="text-[12px] text-[#848F88]">док/ч</span>
                        </div>
                      </div>

                      <div>
                        <div className="text-[11.5px] text-[#848F88]">Задержка</div>
                        <div className="mt-0.5 font-display text-[20px] font-medium text-[#141A17]">
                          {selected.lagMs > 0 ? (
                            <AnimatedNumber
                              value={selected.lagMs}
                              contextKey={selected.id}
                              suffix=" мс"
                            />
                          ) : (
                            "—"
                          )}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11.5px] text-[#848F88]">Прошли ФЛК с 1-го раза</div>
                        <div className="mt-0.5 font-display text-[20px] font-medium text-[#0D7A32]">
                          <AnimatedNumber
                            value={selected.flkPassPct}
                            contextKey={selected.id}
                            decimals={1}
                            suffix="%"
                            format={(n) => n.toFixed(1).replace(".", ",")}
                          />
                        </div>
                      </div>

                      <div>
                        <div className="text-[11.5px] text-[#848F88]">Последний обмен</div>
                        <div className="mt-0.5 text-[14px] font-medium text-[#141A17]">
                          {selected.lastSyncAt}
                        </div>
                      </div>
                    </div>

                    <DarkThroughputChart compact filterGisIds={selected.targetGis} />
                  </>
                )}
              </div>

              {/* Секция 4: Последние 4 события этого потока */}
              <div className="px-6 py-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-[13px] font-medium text-[#141A17]">Последние события</span>
                  <button
                    type="button"
                    onClick={() => setLiveTailOpen(true)}
                    className="text-[12px] font-medium text-[#0D7A32] hover:underline"
                  >
                    Весь журнал →
                  </button>
                </div>

                <div className="divide-y divide-[#141A17]/[0.055]">
                  {selected.logs.slice(0, 4).map((log, idx) => (
                    <div key={`${log.time}-${idx}`} className="flex items-start gap-3 py-2.5">
                      <span className="mt-0.5 shrink-0 font-mono-num text-[11.5px] text-[#848F88]">
                        {log.time}
                      </span>
                      <span
                        className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                          log.level === "ОШИБКА"
                            ? "bg-[#DC2626]"
                            : log.level === "ВНИМАНИЕ"
                            ? "bg-[#D97706]"
                            : "bg-[#16A23A]"
                        }`}
                      />
                      <span className="text-[12.5px] leading-[1.45] text-[#141A17]">
                        {log.message}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          ) : (
            <div className="flex h-full min-h-[320px] items-center justify-center text-[13px] text-[#848F88]">
              Выберите поток слева для просмотра маршрута и событий
            </div>
          )}
        </div>
      </section>
    </motion.div>
  );
}
