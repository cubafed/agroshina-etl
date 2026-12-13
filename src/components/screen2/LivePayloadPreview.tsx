import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { KlArrowRight, KlCircleCheck, KlShieldCheck, KlTriangleAlertFill } from "@/components/icons";
import { CopyBadge } from "@/components/ui/CopyBadge";
import { GisAssetIcon } from "@/components/ui/GisAssetIcon";
import { SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";

export function LivePayloadPreview() {
  const { sandboxInput, livePayloads, enableMappingRule } = useAgro();
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [format, setFormat] = useState<"diff" | "json" | "xml">("json");

  useEffect(() => {
    if (selectedIdx >= livePayloads.length) setSelectedIdx(0);
  }, [livePayloads.length, selectedIdx]);

  const active = livePayloads[selectedIdx] ?? livePayloads[0];
  if (!active) return null;

  const totalViolations = livePayloads.reduce((acc, p) => acc + p.violations.length, 0);
  const formattedCode =
    format === "json" ? JSON.stringify(active.jsonObj, null, 2) : active.xmlString;

  // Compact Diff rows comparing raw 1C input vs normalized target JSON fields
  const diffRows = [
    {
      field: "Номенклатура / Код",
      before: sandboxInput.cultureOrProduct,
      after: String(
        active.jsonObj.okpd2_code ??
          active.jsonObj.seed_lot_uin ??
          active.jsonObj.product_guid ??
          active.jsonObj.crop_okpd2 ??
          "—"
      ),
    },
    {
      field: "Масса (кг → т)",
      before: `${sandboxInput.weightKg} кг`,
      after: `${active.jsonObj.weight_tons ?? active.jsonObj.harvest_mass_t ?? active.jsonObj.seed_mass_t ?? sandboxInput.weightKg} т`,
    },
    {
      field: "ТС / Контур",
      before: sandboxInput.vehiclePlate,
      after: String(
        active.jsonObj.vehicle_plate ??
          active.jsonObj.cadastral_num ??
          active.jsonObj.efis_contour_id ??
          active.jsonObj.enterprise_guid ??
          "—"
      ),
    },
  ];

  return (
    <section className="dark-surface sticky top-[76px] rounded-[14px] p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-[9px] border border-white/[0.09] bg-white/[0.04] text-[#10D683]">
            <KlShieldCheck size={15} />
          </span>
          <div>
            <h3 className="font-display text-[14.5px] font-semibold text-[#ECEEF2]">
              Выходные пакеты в ФГИС
            </h3>
            <p className="text-[11px] text-[#8A8F98]">
              {totalViolations === 0
                ? "Pre-Flight ФЛК пройден чисто"
                : `Обнаружено нарушений ФЛК: ${totalViolations}`}
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-[8px] border border-white/[0.08] bg-[#0B0D10] p-0.5">
          {(
            [
              { id: "json", label: "JSON" },
              { id: "xml", label: "XML" },
              { id: "diff", label: "Diff" },
            ] as const
          ).map((fmt) => (
            <button
              key={fmt.id}
              type="button"
              onClick={() => setFormat(fmt.id)}
              className={`relative rounded-[6px] px-2.5 py-1 font-mono-num text-[10.5px] font-medium transition ${
                format === fmt.id ? "text-[#ECEEF2]" : "text-[#8A8F98]"
              }`}
            >
              {format === fmt.id && (
                <motion.span
                  layoutId="payload-dark-fmt"
                  transition={SPRINGS.snappy}
                  className="dark-pill-active absolute inset-0 -z-10 rounded-[6px]"
                />
              )}
              {fmt.label}
            </button>
          ))}
        </div>
      </div>

      {/* GIS Target Tabs with Nano Banana icons */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {livePayloads.map((p, idx) => {
          const isSel = idx === selectedIdx;
          const hasErr = p.violations.length > 0;
          return (
            <button
              key={p.gisId}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1.5 text-[11.5px] font-medium transition ${
                isSel
                  ? hasErr
                    ? "border-red-400/35 bg-red-500/14 text-red-300"
                    : "border-white/20 bg-white/[0.09] text-[#ECEEF2]"
                  : "border-white/[0.07] bg-white/[0.02] text-[#8A8F98] hover:text-[#ECEEF2]"
              }`}
            >
              <GisAssetIcon id={p.gisId} size={16} className="rounded-[4px]" />
              <span>{p.gisLabel}</span>
              {hasErr ? (
                <span className="rounded bg-red-500 px-1.5 py-[1px] font-mono-num text-[10px] font-bold text-white">
                  {p.violations.length}
                </span>
              ) : (
                <KlCircleCheck size={12} className="text-[#10D683]" />
              )}
            </button>
          );
        })}
      </div>

      {/* Payload Viewer or Side-by-Side Diff */}
      {format === "diff" ? (
        <div className="mt-3 divide-y divide-white/[0.06] rounded-[11px] border border-white/[0.08] bg-[#090B0E] p-3 text-[11.5px]">
          {diffRows.map((row) => (
            <div key={row.field} className="py-2 first:pt-0 last:pb-0">
              <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#565860]">
                {row.field}
              </div>
              <div className="flex items-center gap-2 font-mono-num">
                <span className="truncate rounded bg-red-500/10 px-2 py-0.5 text-red-300/90 line-through">
                  {row.before}
                </span>
                <KlArrowRight size={12} className="shrink-0 text-[#565860]" />
                <span className="truncate rounded bg-[#16A23A]/15 px-2 py-0.5 text-[#34D399]">
                  {row.after}
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <motion.div
          key={`${active.gisId}-${format}-${formattedCode}`}
          initial={{ opacity: 0.72 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.18 }}
          className="mt-3 overflow-x-auto rounded-[11px] border border-white/[0.08] bg-[#090B0E] p-3.5 text-[11.5px] leading-relaxed text-[#CBD5E1]"
        >
          <div className="mb-2 flex items-center justify-between border-b border-white/[0.06] pb-2">
            <span className="font-mono-num text-[10.5px] uppercase text-[#565860]">
              {active.gisLabel} · {format}
            </span>
            <CopyBadge value={formattedCode} label="Копировать" className="text-[11px]" />
          </div>
          <pre className="font-mono-num whitespace-pre-wrap break-all">{formattedCode}</pre>
        </motion.div>
      )}

      {/* FLK Validation Status */}
      <div className="mt-3">
        <AnimatePresence mode="popLayout">
          {active.violations.length === 0 ? (
            <motion.div
              key="ok-banner"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-2 rounded-[10px] border border-[#10D683]/22 bg-[#16A23A]/10 px-3 py-2 text-[12px] font-medium text-[#34D399]"
            >
              <KlCircleCheck size={14} className="shrink-0 text-[#10D683]" />
              <span>Пакет валиден и готов к подписанию УКЭП / МЧД 003</span>
            </motion.div>
          ) : (
            <div className="space-y-2">
              {active.violations.map((v) => (
                <motion.div
                  key={`${v.code}-${v.field}`}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="rounded-[10px] border border-red-400/25 bg-red-500/10 p-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <KlTriangleAlertFill size={14} className="mt-0.5 shrink-0 text-red-400" />
                      <div>
                        <div className="flex items-center gap-1.5 font-mono-num text-[11px]">
                          <span className="font-semibold text-red-400">{v.code}</span>
                          <span className="text-[#8A8F98]">· {v.field}</span>
                        </div>
                        <p className="mt-0.5 text-[11.5px] leading-snug text-red-200/90">
                          {v.message}
                        </p>
                      </div>
                    </div>
                    {v.canEnableRule && (
                      <button
                        type="button"
                        onClick={() => enableMappingRule(v.ruleId)}
                        className="btn-agro-primary shrink-0 rounded-[7px] px-2.5 py-1 text-[11px] font-medium text-white"
                      >
                        Включить
                      </button>
                    )}
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
