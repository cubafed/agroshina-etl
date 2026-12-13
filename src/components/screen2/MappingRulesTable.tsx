import { motion } from "framer-motion";
import { KlArrowRight, KlGitBranch } from "@/components/icons";
import { GisAssetIcon } from "@/components/ui/GisAssetIcon";
import { SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { GisId } from "@/types/etl";

const GIS_SHORT: Record<GisId, string> = {
  zerno: "Зерно",
  semena: "Семена",
  zemlya: "ЕФИС",
  vetis: "ВетИС",
};

export function MappingRulesTable() {
  const { templateId, mappingRules, toggleMappingRule } = useAgro();
  const activeRules = mappingRules.filter((r) => r.templateId === templateId);
  const enabledCount = activeRules.filter((r) => r.enabled).length;

  return (
    <section className="dark-surface rounded-[14px] p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-[9px] border border-[#0F1713]/[0.10] bg-[#0F1713]/[0.035] text-[#4A5A52]">
            <KlGitBranch size={15} />
          </span>
          <div>
            <h3 className="font-display text-[14.5px] font-semibold text-[#0F1713]">
              Правила трансформации и Pre-Flight ФЛК
            </h3>
            <p className="text-[11.5px] text-[#5B6B63]">
              Отключение правила сразу блокирует пакет в предпросмотре и при импорте CSV
            </p>
          </div>
        </div>
        <span className="rounded-[6px] bg-[#0F1713]/[0.055] px-2 py-0.5 font-mono-num text-[11px] font-medium text-[#0F7A32]">
          {enabledCount}/{activeRules.length} вкл
        </span>
      </div>

      <div className="divide-y divide-[#0F1713]/[0.07] overflow-hidden rounded-[10px] border border-[#0F1713]/[0.08] bg-white/70">
        {activeRules.map((rule) => (
          <div
            key={rule.id}
            className={`flex flex-col justify-between gap-2.5 px-3.5 py-3 transition-colors sm:flex-row sm:items-center ${
              !rule.enabled ? "bg-red-500/[0.06]" : "hover:bg-[#16A23A]/[0.03]"
            }`}
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-medium text-[#0F1713]">{rule.title}</span>
                <span
                  className={`rounded-[5px] border px-1.5 py-0.5 font-mono-num text-[10px] font-medium ${
                    rule.enabled
                      ? "border-[#0F1713]/[0.10] bg-[#0F1713]/[0.035] text-[#5B6B63]"
                      : "border-red-400/25 bg-red-500/14 text-red-600"
                  }`}
                >
                  {rule.flkCode}
                </span>
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                <code className="rounded bg-[#0F1713]/[0.05] px-1.5 py-0.5 font-mono-num text-[#28362F]">
                  {rule.sourceField}
                </code>
                <KlArrowRight size={11} className="text-[#7A8A82]" />
                <code className="rounded border border-[#0F1713]/[0.08] bg-[#F1F5F3] px-1.5 py-0.5 font-mono-num text-[#3B4942]">
                  {rule.formula}
                </code>
                <KlArrowRight size={11} className="text-[#7A8A82]" />
                <div className="flex items-center gap-1">
                  {rule.targetGis.map((gid) => (
                    <span
                      key={gid}
                      className="inline-flex items-center gap-1 rounded-[5px] border border-[#0F1713]/[0.09] bg-white/70 px-1.5 py-0.5 text-[10.5px] text-[#28362F]"
                    >
                      <GisAssetIcon id={gid} size={14} className="rounded-[3px]" />
                      {GIS_SHORT[gid]}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 self-end sm:self-center">
              <span
                className={`font-mono-num text-[11px] ${
                  rule.enabled ? "text-[#0F7A32]" : "text-red-600"
                }`}
              >
                {rule.enabled ? "ON" : "OFF"}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={rule.enabled}
                aria-label={`Переключить правило ${rule.title}`}
                onClick={() => toggleMappingRule(rule.id)}
                className={`relative inline-flex h-[20px] w-[36px] shrink-0 items-center rounded-full transition-colors ${
                  rule.enabled ? "bg-[#16A23A]" : "bg-red-500/50"
                }`}
              >
                <motion.span
                  layout
                  transition={SPRINGS.snappy}
                  className={`inline-block h-[16px] w-[16px] rounded-full bg-white shadow-xs ${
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
