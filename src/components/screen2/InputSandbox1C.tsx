import { motion } from "framer-motion";
import { KlCircleCheck, KlSlidersHorizontal, KlTriangleAlert } from "@/components/icons";
import { SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { TemplateId } from "@/types/etl";

const TEMPLATES: { id: TemplateId; label: string }[] = [
  { id: "grain_shipment", label: "Отгрузка зерна (СДИЗ)" },
  { id: "field_sowing", label: "Сев / Уборка поля" },
  { id: "livestock_vsd", label: "Отгрузка молока (ВСД)" },
];

export function InputSandbox1C() {
  const { templateId, setTemplateId, sandboxInput, setSandboxField, applySandboxPreset } = useAgro();
  const isLivestock = templateId === "livestock_vsd";

  return (
    <section className="dark-surface rounded-[14px] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-[9px] border border-[#0F1713]/[0.10] bg-[#0F1713]/[0.035] text-[#4A5A52]">
            <KlSlidersHorizontal size={15} />
          </span>
          <div>
            <h2 className="font-display text-[14.5px] font-semibold text-[#0F1713]">
              Входная запись из 1С (Live Sandbox)
            </h2>
            <p className="text-[11.5px] text-[#5B6B63]">
              Изменяйте любые поля — справа пересчитывается Diff, JSON/XML и проверки ФЛК
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => applySandboxPreset("clean")}
            className="inline-flex h-7 items-center gap-1.5 rounded-[7px] border border-[#16A23A]/25 bg-[#16A23A]/12 px-2.5 text-[11.5px] font-medium text-[#0F7A32] transition hover:bg-[#16A23A]/20"
          >
            <KlCircleCheck size={12} />
            Эталон
          </button>
          <button
            type="button"
            onClick={() => applySandboxPreset("dirty")}
            className="inline-flex h-7 items-center gap-1.5 rounded-[7px] border border-red-400/25 bg-red-500/12 px-2.5 text-[11.5px] font-medium text-red-600 transition hover:bg-red-500/20"
          >
            <KlTriangleAlert size={12} />
            Проблемная строка
          </button>
        </div>
      </div>

      <div className="mt-3.5 inline-flex flex-wrap items-center gap-0.5 rounded-[9px] border border-[#0F1713]/[0.09] bg-[#F0F5F2]/90 p-0.5">
        {TEMPLATES.map((t) => {
          const active = templateId === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTemplateId(t.id)}
              className={`relative rounded-[7px] px-3 py-1 text-[12px] font-medium transition ${
                active ? "text-[#0F1713]" : "text-[#5B6B63] hover:text-[#0F1713]"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="sandbox-dark-tpl"
                  transition={SPRINGS.snappy}
                  className="dark-pill-active absolute inset-0 -z-10 rounded-[7px]"
                />
              )}
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-[#5B6B63]">
            {isLivestock ? "Номенклатура (product_1c)" : "Культура / Сорт (culture_1c)"}
          </span>
          <input
            type="text"
            value={sandboxInput.cultureOrProduct}
            onChange={(e) => setSandboxField("cultureOrProduct", e.target.value)}
            className="w-full rounded-[8px] border border-[#0F1713]/[0.10] bg-[#F0F5F2]/90 px-2.5 py-1.5 text-[12.5px] text-[#0F1713] outline-none transition focus:border-[#16A23A]/50"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-[#5B6B63]">
            Вес нетто (weight_kg)
          </span>
          <input
            type="number"
            value={sandboxInput.weightKg}
            onChange={(e) => setSandboxField("weightKg", Number(e.target.value) || 0)}
            className="font-mono-num w-full rounded-[8px] border border-[#0F1713]/[0.10] bg-[#F0F5F2]/90 px-2.5 py-1.5 text-[12.5px] text-[#0F1713] outline-none transition focus:border-[#16A23A]/50"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-[#5B6B63]">
            {isLivestock ? "Температура °C (temp_c)" : "Влажность % (moisture_pct)"}
          </span>
          <input
            type="number"
            step="0.1"
            value={sandboxInput.moistureOrTemp}
            onChange={(e) => setSandboxField("moistureOrTemp", Number(e.target.value) || 0)}
            className="font-mono-num w-full rounded-[8px] border border-[#0F1713]/[0.10] bg-[#F0F5F2]/90 px-2.5 py-1.5 text-[12.5px] text-[#0F1713] outline-none transition focus:border-[#16A23A]/50"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-[#5B6B63]">
            Госномер ТС (vehicle_plate)
          </span>
          <input
            type="text"
            value={sandboxInput.vehiclePlate}
            onChange={(e) => setSandboxField("vehiclePlate", e.target.value)}
            className="font-mono-num w-full rounded-[8px] border border-[#0F1713]/[0.10] bg-[#F0F5F2]/90 px-2.5 py-1.5 text-[12.5px] text-[#0F1713] outline-none transition focus:border-[#16A23A]/50"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-[#5B6B63]">
            {isLivestock ? "Площадка Цербер (site_raw)" : "Поле / КН (field_raw)"}
          </span>
          <input
            type="text"
            value={sandboxInput.fieldOrSite}
            onChange={(e) => setSandboxField("fieldOrSite", e.target.value)}
            className="w-full rounded-[8px] border border-[#0F1713]/[0.10] bg-[#F0F5F2]/90 px-2.5 py-1.5 text-[12.5px] text-[#0F1713] outline-none transition focus:border-[#16A23A]/50"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-[#5B6B63]">
            ИНН получателя (receiver_inn)
          </span>
          <input
            type="text"
            value={sandboxInput.receiverInn}
            onChange={(e) => setSandboxField("receiverInn", e.target.value)}
            className="font-mono-num w-full rounded-[8px] border border-[#0F1713]/[0.10] bg-[#F0F5F2]/90 px-2.5 py-1.5 text-[12.5px] text-[#0F1713] outline-none transition focus:border-[#16A23A]/50"
          />
        </label>
      </div>
    </section>
  );
}
