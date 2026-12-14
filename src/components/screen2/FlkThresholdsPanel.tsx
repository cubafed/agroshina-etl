import { FileText, RotateCcw, SlidersHorizontal } from "lucide-react";
import { useAgro } from "@/store/AgroContext";

export function FlkThresholdsPanel() {
  const {
    dataMode,
    docs,
    flkThresholds,
    updateFlkThresholds,
    resetFlkThresholds,
    downloadAgroRentgenReport,
  } = useAgro();

  const validCount = docs.filter((d) => d.status !== "error").length;
  const errCount = docs.length - validCount;

  return (
    <section
      data-testid="flk-thresholds-panel"
      className="porcelain-canvas rounded-[16px] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#141A17]/[0.075] pb-3">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#16A23A]/[0.1] text-[#0D7A32]">
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </span>
          <div>
            <h3 className="font-display text-[14px] font-medium text-[#141A17]">
              Пороги проверки ФЛК (реактивный пересчёт)
            </h3>
            <p className="text-[11.5px] text-[#4F5B54]">
              Изменение порогов мгновенно перепроверяет все загруженные документы
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="flk-reset-thresholds-btn"
            onClick={resetFlkThresholds}
            title="Сбросить пороги ФЛК к стандарту ГОСТ"
            className="btn-agro-secondary inline-flex h-7 items-center gap-1 rounded-[7px] px-2 text-[11.5px] font-medium"
          >
            <RotateCcw className="h-3 w-3" />
            <span>ГОСТ</span>
          </button>
          <button
            type="button"
            data-testid="flk-agrorentgen-btn"
            onClick={() => downloadAgroRentgenReport()}
            className="btn-agro-secondary inline-flex h-7 items-center gap-1 rounded-[7px] px-2.5 text-[11.5px] font-medium"
          >
            <FileText className="h-3 w-3 text-[#0D7A32]" />
            <span>АгроРентген</span>
          </button>
        </div>
      </div>

      <div className="mt-3.5 space-y-3 text-[12px]">
        {/* Влажность зерна макс (ГОСТ базис) */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label htmlFor="flk-max-moisture" className="text-[#4F5B54]">
              Макс. влажность зерна (ФЛК-309)
            </label>
            <span className="font-mono-num font-semibold text-[#141A17]">
              {flkThresholds.maxGrainMoisturePct.toFixed(1)}%
            </span>
          </div>
          <input
            id="flk-max-moisture"
            data-testid="flk-max-moisture-range"
            type="range"
            min={10}
            max={22}
            step={0.5}
            value={flkThresholds.maxGrainMoisturePct}
            onChange={(e) =>
              updateFlkThresholds({ maxGrainMoisturePct: Number(e.target.value) })
            }
            className="w-full accent-[#16A23A]"
          />
        </div>

        {/* Температура сырого молока */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label htmlFor="flk-max-milk" className="text-[#4F5B54]">
              Макс. температура молока ВетИС (ФЛК-614)
            </label>
            <span className="font-mono-num font-semibold text-[#141A17]">
              {flkThresholds.maxMilkTempC.toFixed(1)} °C
            </span>
          </div>
          <input
            id="flk-max-milk"
            data-testid="flk-max-milk-range"
            type="range"
            min={2}
            max={12}
            step={0.5}
            value={flkThresholds.maxMilkTempC}
            onChange={(e) =>
              updateFlkThresholds({ maxMilkTempC: Number(e.target.value) })
            }
            className="w-full accent-[#16A23A]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-0.5">
          <label className="block">
            <span className="mb-1 block text-[11px] text-[#4F5B54]">
              Лимит СДИЗ за рейс (т)
            </span>
            <input
              type="number"
              data-testid="flk-max-sdiz-input"
              min={10}
              max={1000}
              step={10}
              value={flkThresholds.maxSdizWeightTons}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v >= 10 && v <= 1000) {
                  updateFlkThresholds({ maxSdizWeightTons: v });
                }
              }}
              className="font-mono-num w-full rounded-[8px] border border-[#141A17]/[0.1] bg-white/80 px-2.5 py-1.5 text-[12px] text-[#141A17] outline-none focus:border-[#16A23A]"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] text-[#4F5B54]">
              Окно ретро-даты (дней)
            </span>
            <input
              type="number"
              data-testid="flk-max-retro-input"
              min={7}
              max={365}
              step={1}
              value={flkThresholds.maxRetroDays}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v >= 7 && v <= 365) {
                  updateFlkThresholds({ maxRetroDays: v });
                }
              }}
              className="font-mono-num w-full rounded-[8px] border border-[#141A17]/[0.1] bg-white/80 px-2.5 py-1.5 text-[12px] text-[#141A17] outline-none focus:border-[#16A23A]"
            />
          </label>
        </div>

        {/* Тумблер строгой проверки контрольной суммы ИНН */}
        <div className="flex items-center justify-between rounded-[10px] border border-[#141A17]/[0.08] bg-[#141A17]/[0.02] px-3 py-2">
          <div>
            <div className="text-[12px] font-medium text-[#141A17]">
              Строгая контрольная сумма ИНН (ФЛК-104)
            </div>
            <div className="text-[11px] text-[#848F88]">
              Блокировать контрагентов с некорректным ИНН ФНС
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={flkThresholds.strictInnCheck}
            data-testid="flk-strict-inn-toggle"
            onClick={() =>
              updateFlkThresholds({ strictInnCheck: !flkThresholds.strictInnCheck })
            }
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
              flkThresholds.strictInnCheck ? "bg-[#16A23A]" : "bg-[#141A17]/[0.16]"
            }`}
          >
            <span
              className={`toggle-thumb inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
                flkThresholds.strictInnCheck ? "translate-x-[18px]" : "translate-x-[3px]"
              }`}
            />
          </button>
        </div>

        {dataMode === "live" && docs.length > 0 && (
          <div className="flex items-center justify-between rounded-[9px] bg-[#16A23A]/[0.07] px-3 py-2 text-[11.5px]">
            <span className="text-[#4F5B54]">Текущий пересчёт базы ({docs.length} док.):</span>
            <span className="font-mono-num">
              <strong className="text-[#0D7A32]">{validCount} валид.</strong>
              <span className="mx-1.5 text-[#848F88]">·</span>
              <strong className={errCount > 0 ? "text-[#B42318]" : "text-[#0D7A32]"}>
                {errCount} карантин
              </strong>
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
