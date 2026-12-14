import { KlArrowRight, KlLayers } from "@/components/icons";
import { useAgro } from "@/store/AgroContext";

export function RunsHistoryView() {
  const { dataMode, profile, runsHistory, navigateToRegistryFiltered } = useAgro();

  const visibleRuns = runsHistory.filter((run) => {
    if (profile === "all") return true;
    if (profile === "crop") return run.byGis.zerno + run.byGis.semena + run.byGis.zemlya > 0;
    return run.byGis.vetis > 0;
  });

  if (visibleRuns.length === 0) {
    return (
      <div className="py-10 text-center text-[13px] text-[#848F88]">
        Нет загрузок по выбранному контуру хозяйства
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {visibleRuns.map((run) => {
        const delivPct = Math.round((run.delivered / Math.max(1, run.totalRows)) * 100);
        const queuedPct = Math.round((run.queued / Math.max(1, run.totalRows)) * 100);
        const errPct = Math.max(0, 100 - delivPct - queuedPct);

        return (
          <div key={run.id} className="dark-surface rounded-[14px] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-[#0F1713]/[0.10] bg-[#0F1713]/[0.035] text-[#4A5A52]">
                  <KlLayers size={16} />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num text-[11.5px] font-semibold text-[#0F7A32]">
                      {run.id}
                    </span>
                    <h4 className="text-[13.5px] font-medium text-[#0F1713]">{run.label}</h4>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 font-mono-num text-[11px] text-[#5B6B63]">
                    <span>{run.startedAt}</span>
                    <span>·</span>
                    <span className="text-[#0F1713]">{run.totalRows.toLocaleString("ru-RU")} строк</span>
                    <span>·</span>
                    <span>{run.speedPerSec} док/с</span>
                    <span>·</span>
                    <span>{run.durationSec} с</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {run.errors > 0 && (
                  <button
                    type="button"
                    onClick={() => navigateToRegistryFiltered({ runId: run.id, status: "error" })}
                    className="inline-flex h-7 items-center gap-1 rounded-[7px] border border-red-400/25 bg-red-500/12 px-2.5 text-[11.5px] font-medium text-red-600 transition hover:bg-red-500/20"
                  >
                    <span>Карантин ({run.errors})</span>
                    <KlArrowRight size={11} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigateToRegistryFiltered({ runId: run.id, status: "all" })}
                  className="inline-flex h-7 items-center gap-1 rounded-[7px] border border-[#0F1713]/[0.10] bg-white/70 px-2.5 text-[11.5px] font-medium text-[#0F1713] transition hover:bg-white/90"
                >
                  <span>Документы</span>
                  <KlArrowRight size={11} />
                </button>
              </div>
            </div>

            <div className="mt-3">
              <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[#0F1713]/[0.06]">
                <div style={{ width: `${delivPct}%` }} className="bg-[#16A23A]" />
                {queuedPct > 0 && <div style={{ width: `${queuedPct}%` }} className="bg-amber-400" />}
                {errPct > 0 && <div style={{ width: `${errPct}%` }} className="bg-red-500" />}
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono-num text-[11px]">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-[#0F7A32]">
                    {dataMode === "live" ? "Валидны:" : "Доставлено:"} {run.delivered.toLocaleString("ru-RU")}
                  </span>
                  {run.queued > 0 && (
                    <span className="text-amber-700">В очереди: {run.queued.toLocaleString("ru-RU")}</span>
                  )}
                  <span className={run.errors > 0 ? "text-red-600" : "text-[#7A8A82]"}>
                    ФЛК: {run.errors.toLocaleString("ru-RU")}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-[#7A8A82]">
                  {run.byGis.zerno > 0 && <span>Зерно {run.byGis.zerno.toLocaleString("ru-RU")}</span>}
                  {run.byGis.semena > 0 && <span>· Семена {run.byGis.semena.toLocaleString("ru-RU")}</span>}
                  {run.byGis.zemlya > 0 && <span>· ЕФИС {run.byGis.zemlya.toLocaleString("ru-RU")}</span>}
                  {run.byGis.vetis > 0 && <span>· ВетИС {run.byGis.vetis.toLocaleString("ru-RU")}</span>}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
