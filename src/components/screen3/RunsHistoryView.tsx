import { KlArrowRight, KlLayers } from "@/components/icons";
import { useAgro } from "@/store/AgroContext";

export function RunsHistoryView() {
  const { runsHistory, navigateToRegistryFiltered } = useAgro();

  return (
    <div className="space-y-2.5">
      {runsHistory.map((run) => {
        const delivPct = Math.round((run.delivered / Math.max(1, run.totalRows)) * 100);
        const queuedPct = Math.round((run.queued / Math.max(1, run.totalRows)) * 100);
        const errPct = Math.max(0, 100 - delivPct - queuedPct);

        return (
          <div key={run.id} className="dark-surface rounded-[14px] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-white/[0.09] bg-white/[0.04] text-[#94A3B8]">
                  <KlLayers size={16} />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num text-[11.5px] font-semibold text-[#34D399]">
                      {run.id}
                    </span>
                    <h4 className="text-[13.5px] font-medium text-[#ECEEF2]">{run.label}</h4>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 font-mono-num text-[11px] text-[#8A8F98]">
                    <span>{run.startedAt}</span>
                    <span>·</span>
                    <span className="text-[#ECEEF2]">{run.totalRows.toLocaleString("ru-RU")} строк</span>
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
                    className="inline-flex h-7 items-center gap-1 rounded-[7px] border border-red-400/25 bg-red-500/12 px-2.5 text-[11.5px] font-medium text-red-400 transition hover:bg-red-500/20"
                  >
                    <span>Карантин ({run.errors})</span>
                    <KlArrowRight size={11} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigateToRegistryFiltered({ runId: run.id, status: "all" })}
                  className="inline-flex h-7 items-center gap-1 rounded-[7px] border border-white/[0.09] bg-white/[0.03] px-2.5 text-[11.5px] font-medium text-[#ECEEF2] transition hover:bg-white/[0.07]"
                >
                  <span>Документы</span>
                  <KlArrowRight size={11} />
                </button>
              </div>
            </div>

            <div className="mt-3">
              <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                <div style={{ width: `${delivPct}%` }} className="bg-[#10D683]" />
                {queuedPct > 0 && <div style={{ width: `${queuedPct}%` }} className="bg-amber-400" />}
                {errPct > 0 && <div style={{ width: `${errPct}%` }} className="bg-red-500" />}
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono-num text-[11px]">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-[#34D399]">
                    Доставлено: {run.delivered.toLocaleString("ru-RU")}
                  </span>
                  {run.queued > 0 && (
                    <span className="text-amber-400">Outbox: {run.queued.toLocaleString("ru-RU")}</span>
                  )}
                  <span className={run.errors > 0 ? "text-red-400" : "text-[#565860]"}>
                    ФЛК: {run.errors.toLocaleString("ru-RU")}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-[#565860]">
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
