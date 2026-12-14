import { useState } from "react";
import { LayoutGroup, motion } from "framer-motion";
import { PAGE_VARIANTS, SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import { InputSandbox1C } from "./InputSandbox1C";
import { FlkThresholdsPanel } from "./FlkThresholdsPanel";
import { LivePayloadPreview } from "./LivePayloadPreview";
import { MappingRulesTable } from "./MappingRulesTable";
import { NsiWorkbench } from "./NsiWorkbench";

export function MappingScreen() {
  const { nsiConflicts, goldenDict } = useAgro();
  const [activeTab, setActiveTab] = useState<"rules" | "nsi">("rules");

  return (
    <motion.div
      variants={PAGE_VARIANTS}
      initial="initial"
      animate="animate"
      exit="exit"
      className="space-y-4"
    >
      {/* Верхние чистые вкладки без дублирующего H1 */}
      <div className="flex items-center justify-between border-b border-[#141A17]/[0.075] pb-3">
        <LayoutGroup id="schemas-top-tabs">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveTab("rules")}
              className={`relative rounded-[8px] px-3 py-1.5 text-[13px] transition-colors ${
                activeTab === "rules"
                  ? "font-medium text-[#141A17]"
                  : "text-[#4F5B54] hover:text-[#141A17]"
              }`}
            >
              {activeTab === "rules" && (
                <motion.span
                  layoutId="schemas-tab-pill"
                  transition={SPRINGS.snappy}
                  className="porcelain-nav-active absolute inset-0 rounded-[8px]"
                />
              )}
              <span className="relative z-10">Проверка правил и ФЛК</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("nsi")}
              className={`relative inline-flex items-center gap-2 rounded-[8px] px-3 py-1.5 text-[13px] transition-colors ${
                activeTab === "nsi"
                  ? "font-medium text-[#141A17]"
                  : "text-[#4F5B54] hover:text-[#141A17]"
              }`}
            >
              {activeTab === "nsi" && (
                <motion.span
                  layoutId="schemas-tab-pill"
                  transition={SPRINGS.snappy}
                  className="porcelain-nav-active absolute inset-0 rounded-[8px]"
                />
              )}
              <span className="relative z-10">Справочники НСИ</span>
              {nsiConflicts.length > 0 && (
                <span className="relative z-10 rounded-[5px] bg-[#D97706]/[0.11] px-1.5 py-0.5 font-mono-num text-[11px] font-medium text-[#9A5B06]">
                  {nsiConflicts.length}
                </span>
              )}
            </button>
          </div>
        </LayoutGroup>

        <span className="text-[12px] text-[#848F88]">
          Единый словарь: <span className="font-mono-num text-[#141A17]">{goldenDict.length}</span> правил
        </span>
      </div>

      {activeTab === "rules" ? (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <InputSandbox1C />
            <MappingRulesTable />
          </div>
          <div className="space-y-4 lg:col-span-5">
            <FlkThresholdsPanel />
            <LivePayloadPreview />
          </div>
        </div>
      ) : (
        <NsiWorkbench />
      )}
    </motion.div>
  );
}
