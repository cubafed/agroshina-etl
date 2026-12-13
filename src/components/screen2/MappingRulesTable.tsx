import { motion } from "framer-motion";
import { GisAssetIcon } from "@/components/ui/GisAssetIcon";
import { SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { GisId } from "@/types/etl";

const GIS_SHORT: Record<GisId, string> = {
  zerno: "Зерно",
  semena: "Семена",
  zemlya: "Земля",
  vetis: "ВетИС",
};

export function MappingRulesTable() {
  const { templateId, mappingRules, toggleMappingRule } = useAgro();
  const activeRules = mappingRules.filter((r) => r.templateId === templateId);
  const enabledCount = activeRules.filter((r) => r.enabled).length;

  return (
    <section className="porcelain-canvas overflow-hidden rounded-[16px]">
      <div className="flex items-center justify-between border-b border-[#141A17]/[0.075] px-5 py-3.5">
        <h3 className="font-display text-[15px] font-medium text-[#141A17]">
          Правила преобразования и ФЛК
        </h3>
        <span className="font-mono-num text-[12px] text-[#848F88]">
          Активно <strong className="text-[#141A17]">{enabledCount}</strong> из {activeRules.length}
        </span>
      </div>

      <div className="divide-y divide-[#141A17]/[0.065]">
        {activeRules.map((rule) => (
          <div
            key={rule.id}
            className={`flex flex-col justify-between gap-3 px-5 py-3.5 transition-colors sm:flex-row sm:items-center ${
              !rule.enabled ? "bg-[#DC2626]/[0.045]" : "hover:bg-[#141A17]/[0.025]"
            }`}
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13.5px] font-medium text-[#141A17]">{rule.title}</span>
                <span
                  className={`font-mono-num text-[11.5px] ${
                    rule.enabled
                      ? "text-[#848F88]"
                      : "rounded-[5px] bg-[#DC2626]/[0.09] px-1.5 py-0.5 font-medium text-[#B42318]"
                  }`}
                >
                  {rule.flkCode}
                </span>
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] text-[#4F5B54]">
                <code className="font-mono-num text-[11.5px] text-[#4F5B54]">{rule.formula}</code>
                <span className="text-[#848F88]">→</span>
                <div className="flex items-center gap-2">
                  {rule.targetGis.map((gid) => (
                    <span key={gid} className="inline-flex items-center gap-1.5 text-[12px] text-[#4F5B54]">
                      <GisAssetIcon id={gid} size={20} />
                      <span>{GIS_SHORT[gid]}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-center">
              <button
                type="button"
                role="switch"
                aria-checked={rule.enabled}
                aria-label={`Переключить правило ${rule.title}`}
                onClick={() => toggleMappingRule(rule.id)}
                className={`relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full transition-colors ${
                  rule.enabled ? "bg-[#16A23A]" : "bg-[#141A17]/[0.18]"
                }`}
              >
                <motion.span
                  layout
                  transition={SPRINGS.snappy}
                  className={`inline-block h-[18px] w-[18px] rounded-full bg-white shadow-xs ${
                    rule.enabled ? "translate-x-[18px]" : "translate-x-[2px]"
                  }`}
                />
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
