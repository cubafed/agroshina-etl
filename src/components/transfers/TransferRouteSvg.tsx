import { GisAssetIcon } from "@/components/ui/GisAssetIcon";
import { useAgro } from "@/store/AgroContext";
import type { GisId, SourceId, TransferPipeline } from "@/types/etl";

const SOURCE_NAMES: Record<SourceId, string> = {
  "1c_erp": "1С:Агрокомплекс",
  scales: "Весовая КПП-1",
  scouting: "Агроскаутинг",
  rfid_farm: "СЕЛЭКС / RFID",
};

interface TransferRouteSvgProps {
  transfer: TransferPipeline;
}

function computeNodeYs(count: number): number[] {
  if (count <= 1) return [60];
  const pad = count === 2 ? 32 : count === 3 ? 20 : 14;
  const step = (120 - pad * 2) / (count - 1);
  return Array.from({ length: count }, (_, i) => Math.round(pad + i * step));
}

export function TransferRouteSvg({ transfer }: TransferRouteSvgProps) {
  const { dataMode, gisNodes, replayOutboxForGis, setGisHealth } = useAgro();

  const sources = transfer.sourceIds.slice(0, 4);
  const targets = transfer.targetGis
    .map((gid) => gisNodes.find((g) => g.id === gid))
    .filter((g): g is NonNullable<typeof g> => Boolean(g));

  const isPaused = transfer.status === "paused";
  const isSyncing = transfer.status === "syncing";
  const isBuffering = transfer.status === "buffering";
  const isError = transfer.status === "error";

  const srcY = computeNodeYs(sources.length);
  const tgtY = computeNodeYs(targets.length);

  const hasAnyDown = dataMode === "demo" && targets.some((g) => g.health === "down");

  return (
    <div className="relative rounded-[14px] bg-[#141A17]/[0.022] px-4 py-4">
      <div className="grid grid-cols-[minmax(0,1fr)_56px_minmax(0,0.92fr)_56px_minmax(0,1.08fr)] items-center gap-0">
        {/* Левая колонка: Источники */}
        <div className="flex flex-col justify-center gap-2.5">
          {sources.map((sid) => (
            <div
              key={sid}
              className="flex items-center gap-2.5 rounded-[10px] bg-white/85 px-2.5 py-2 ring-1 ring-[#141A17]/[0.06]"
            >
              <GisAssetIcon id={sid} size={24} />
              <div className="min-w-0">
                <div className="truncate text-[12.5px] font-medium text-[#141A17]">
                  {SOURCE_NAMES[sid]}
                </div>
                <div className="text-[11px] text-[#848F88]">Источник</div>
              </div>
            </div>
          ))}
        </div>

        {/* SVG рёбра: Источники → АгроШина */}
        <svg viewBox="0 0 80 120" className="h-[120px] w-full overflow-visible" aria-hidden="true">
          <defs>
            <linearGradient id={`in-beam-${transfer.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#16A23A" stopOpacity="0" />
              <stop offset="55%" stopColor="#16A23A" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
            </linearGradient>
          </defs>
          {sources.map((sid, idx) => {
            const y1 = srcY[idx] ?? 60;
            const d = `M 2 ${y1} C 36 ${y1}, 44 60, 78 60`;
            const stopped = isPaused || isError;
            return (
              <g key={sid}>
                <path
                  d={d}
                  fill="none"
                  stroke="var(--border-control)"
                  strokeWidth={1.5}
                  strokeDasharray={stopped ? "3 4" : undefined}
                />
                <path
                  d={d}
                  fill="none"
                  pathLength={1}
                  stroke={`url(#in-beam-${transfer.id})`}
                  strokeWidth={isSyncing ? 2.4 : 2}
                  strokeDasharray={isSyncing ? "0.26 0.74" : "0.18 0.82"}
                  className="svg-flow-beam"
                  style={{
                    ["--flow-duration" as string]: isSyncing ? "1.05s" : "2.4s",
                    ["--flow-state" as string]: stopped ? "paused" : "running",
                    opacity: stopped ? 0 : isSyncing ? 1 : 0.85,
                  }}
                />
                <path
                  d={d}
                  fill="none"
                  pathLength={1}
                  stroke={`url(#in-beam-${transfer.id})`}
                  strokeWidth={1.6}
                  strokeDasharray={isSyncing ? "0.26 0.74" : "0.18 0.82"}
                  className="svg-flow-beam"
                  style={{
                    ["--flow-duration" as string]: isSyncing ? "1.05s" : "2.4s",
                    ["--flow-state" as string]: stopped ? "paused" : "running",
                    animationDelay: isSyncing ? "-0.52s" : "-1.2s",
                    opacity: stopped ? 0 : 0.5,
                  }}
                />
              </g>
            );
          })}
        </svg>

        {/* Центр: Ядро АгроШина */}
        <div className="relative flex flex-col items-center justify-center">
          <div className="relative flex items-center gap-2 rounded-[12px] bg-white/95 px-2.5 py-2.5 ring-1 ring-[#141A17]/[0.08] shadow-[0_2px_10px_-4px_rgba(20,26,23,0.08)]">
            {isBuffering && (
              <span
                aria-hidden="true"
                className="svg-outbox-ring pointer-events-none absolute -inset-1.5 rounded-[15px] border border-[#D97706]/55"
              />
            )}
            <GisAssetIcon id="agroshina" size={26} />
            <div className="min-w-0">
              <div className="truncate text-[12.5px] font-medium text-[#141A17]">АгроШина</div>
              <div className="truncate text-[10.5px] text-[#848F88]">
                {dataMode === "live"
                  ? "НСИ · ФЛК · Экспорт"
                  : isBuffering
                  ? "Буфер активен"
                  : "НСИ · ФЛК · УКЭП"}
              </div>
            </div>
          </div>
          {dataMode === "demo" && transfer.queuedInOutbox > 0 && (
            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[#9A5B06]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
              <span className="font-mono-num">В буфере: {transfer.queuedInOutbox}</span>
            </div>
          )}
        </div>

        {/* SVG рёбра: АгроШина → Целевые ФГИС */}
        <svg viewBox="0 0 80 120" className="h-[120px] w-full overflow-visible" aria-hidden="true">
          <defs>
            <linearGradient id={`out-beam-${transfer.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#16A23A" stopOpacity="0" />
              <stop offset="55%" stopColor="#16A23A" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#059669" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`out-amber-${transfer.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#D97706" stopOpacity="0" />
              <stop offset="55%" stopColor="#D97706" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
            </linearGradient>
          </defs>
          {targets.map((g, idx) => {
            const y2 = tgtY[idx] ?? 60;
            const d = `M 2 60 C 36 60, 44 ${y2}, 78 ${y2}`;
            const edgeDown = dataMode === "demo" && g.health === "down";
            const edgeThrottled = dataMode === "demo" && g.health === "throttled";
            const stopped = isPaused || isError || edgeDown;
            const fast = isSyncing || g.draining;
            return (
              <g key={g.id}>
                <path
                  d={d}
                  fill="none"
                  stroke={edgeDown ? "rgba(217, 119, 6, 0.42)" : "var(--border-control)"}
                  strokeWidth={1.5}
                  strokeDasharray={stopped ? "3 4" : undefined}
                />
                <path
                  d={d}
                  fill="none"
                  pathLength={1}
                  stroke={edgeThrottled ? `url(#out-amber-${transfer.id})` : `url(#out-beam-${transfer.id})`}
                  strokeWidth={fast ? 2.4 : 2}
                  strokeDasharray={fast ? "0.26 0.74" : "0.18 0.82"}
                  className="svg-flow-beam"
                  style={{
                    ["--flow-duration" as string]: fast ? "1.05s" : edgeThrottled ? "3.8s" : "2.4s",
                    ["--flow-state" as string]: stopped ? "paused" : "running",
                    opacity: stopped ? 0 : fast ? 1 : 0.85,
                  }}
                />
                <path
                  d={d}
                  fill="none"
                  pathLength={1}
                  stroke={edgeThrottled ? `url(#out-amber-${transfer.id})` : `url(#out-beam-${transfer.id})`}
                  strokeWidth={1.6}
                  strokeDasharray={fast ? "0.26 0.74" : "0.18 0.82"}
                  className="svg-flow-beam"
                  style={{
                    ["--flow-duration" as string]: fast ? "1.05s" : edgeThrottled ? "3.8s" : "2.4s",
                    ["--flow-state" as string]: stopped ? "paused" : "running",
                    animationDelay: fast ? "-0.52s" : "-1.2s",
                    opacity: stopped ? 0 : 0.5,
                  }}
                />
              </g>
            );
          })}
        </svg>

        {/* Правая колонка: Целевые ФГИС */}
        <div className="flex flex-col justify-center gap-2.5">
          {targets.map((g) => {
            const down = dataMode === "demo" && g.health === "down";
            const throttled = dataMode === "demo" && g.health === "throttled";
            return (
              <div
                key={g.id}
                className={`rounded-[10px] px-2.5 py-2 ring-1 ${
                  down
                    ? "bg-[#D97706]/[0.07] ring-[#D97706]/25"
                    : "bg-white/85 ring-[#141A17]/[0.06]"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <GisAssetIcon id={g.id as GisId} size={24} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[12.5px] font-medium text-[#141A17]">
                        {g.shortName}
                      </span>
                      {dataMode === "demo" && down ? (
                        <button
                          type="button"
                          onClick={() => setGisHealth(g.id, "healthy")}
                          className="shrink-0 text-[11px] font-medium text-[#0D7A32] hover:underline"
                        >
                          Восстановить
                        </button>
                      ) : dataMode === "demo" && g.queuedCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => replayOutboxForGis(g.id)}
                          className="shrink-0 text-[11px] font-medium text-[#0D7A32] hover:underline"
                        >
                          Выгрузить
                        </button>
                      ) : null}
                    </div>
                    <div
                      className={`truncate font-mono-num text-[11px] ${
                        down
                          ? "font-medium text-[#9A5B06]"
                          : throttled
                          ? "text-[#9A5B06]"
                          : "text-[#848F88]"
                      }`}
                    >
                      {dataMode === "live"
                        ? g.latencyMs > 0
                          ? `HTTP · ${g.latencyMs} мс`
                          : "Экспорт XML/JSON"
                        : down
                        ? `Сбой 503 · ${g.queuedCount} в буфере`
                        : g.queuedCount > 0
                        ? `Доотправка · ${g.queuedCount}`
                        : throttled
                        ? `Лимит · ${g.latencyMs} мс`
                        : `${g.latencyMs} мс`}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Спокойная контекстная полоса причины (появляется ТОЛЬКО при паузе, сбое или доотправке) */}
      {(transfer.statusReason || hasAnyDown) && (
        <div
          className={`mt-3 flex items-center justify-between gap-2 border-t pt-2.5 text-[12px] ${
            isBuffering
              ? "border-[#D97706]/20 text-[#9A5B06]"
              : isSyncing
              ? "border-[#16A23A]/20 text-[#0D7A32]"
              : "border-[#141A17]/[0.07] text-[#4F5B54]"
          }`}
        >
          <span>{transfer.statusReason}</span>
        </div>
      )}
    </div>
  );
}
