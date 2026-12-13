import { motion } from "framer-motion";
import { InputSandbox1C } from "./InputSandbox1C";
import { LivePayloadPreview } from "./LivePayloadPreview";
import { MappingRulesTable } from "./MappingRulesTable";
import { NsiWorkbench } from "./NsiWorkbench";
import { PAGE_VARIANTS } from "@/lib/motion";

export function MappingScreen() {
  return (
    <motion.div
      variants={PAGE_VARIANTS}
      initial="initial"
      animate="animate"
      exit="exit"
      className="space-y-4"
    >
      <div className="flex items-center justify-between">
        <h1 className="font-display text-[20px] font-semibold text-[#0F1713]">Схемы и НСИ</h1>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <InputSandbox1C />
          <MappingRulesTable />
        </div>
        <div className="lg:col-span-5">
          <LivePayloadPreview />
        </div>
      </div>

      <NsiWorkbench />
    </motion.div>
  );
}
