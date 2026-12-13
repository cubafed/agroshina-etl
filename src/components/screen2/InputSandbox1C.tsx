import { LayoutGroup, motion } from "framer-motion";
import { SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { TemplateId } from "@/types/etl";

const TEMPLATES: { id: TemplateId; label: string }[] = [
  { id: "grain_shipment", label: "Отгрузка зерна (СДИЗ)" },
  { id: "field_sowing", label: "Сев и уборка поля" },
  { id: "livestock_vsd", label: "Отгрузка молока (ВСД)" },
];

export function InputSandbox1C() {
  const { templateId, setTemplateId, sandboxInput, setSandboxField, applySandboxPreset } = useAgro();
  const isLivestock = templateId === "livestock_vsd";

  return (
    <section className="porcelain-canvas rounded-[16px] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-[15px] font-medium text-[#141A17]">
          Тестовая запись из 1С
        </h2>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => applySandboxPreset("clean")}
            className="btn-agro-secondary h-7 rounded-[7px] px-2.5 text-[12px] font-medium text-[#0D7A32]"
          >
            Эталон
          </button>
          <button
            type="button"
            onClick={() => applySandboxPreset("dirty")}
            className="btn-agro-secondary h-7 rounded-[7px] px-2.5 text-[12px] font-medium text-[#B42318]"
          >
            С ошибками
          </button>
        </div>
      </div>

      <LayoutGroup id="sandbox-templates">
        <div className="mt-3.5 inline-flex flex-wrap items-center gap-1 rounded-[9px] bg-[#141A17]/[0.038] p-0.5">
          {TEMPLATES.map((t) => {
            const active = templateId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTemplateId(t.id)}
                className={`relative rounded-[7px] px-3 py-1 text-[12px] transition-colors ${
                  active ? "font-medium text-[#141A17]" : "text-[#4F5B54] hover:text-[#141A17]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="sandbox-tpl-pill"
                    transition={SPRINGS.snappy}
                    className="porcelain-nav-active absolute inset-0 rounded-[7px]"
                  />
                )}
                <span className="relative z-10">{t.label}</span>
              </button>
            );
          })}
        </div>
      </LayoutGroup>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block">
          <span className="mb-1 block text-[12px] text-[#4F5B54]">
            {isLivestock ? "Номенклатура 1С" : "Культура или сорт"}
          </span>
          <input
            type="text"
            value={sandboxInput.cultureOrProduct}
            onChange={(e) => setSandboxField("cultureOrProduct", e.target.value)}
            className="w-full rounded-[8px] border border-[#141A17]/[0.11] bg-white/85 px-2.5 py-1.5 text-[13px] text-[#141A17] outline-none transition-colors focus:border-[#16A23A]"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[12px] text-[#4F5B54]">Масса нетто, кг</span>
          <input
            type="number"
            value={sandboxInput.weightKg}
            onChange={(e) => setSandboxField("weightKg", Number(e.target.value) || 0)}
            className="font-mono-num w-full rounded-[8px] border border-[#141A17]/[0.11] bg-white/85 px-2.5 py-1.5 text-[13px] text-[#141A17] outline-none transition-colors focus:border-[#16A23A]"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[12px] text-[#4F5B54]">
            {isLivestock ? "Температура, °C" : "Влажность, %"}
          </span>
          <input
            type="number"
            step="0.1"
            value={sandboxInput.moistureOrTemp}
            onChange={(e) => setSandboxField("moistureOrTemp", Number(e.target.value) || 0)}
            className="font-mono-num w-full rounded-[8px] border border-[#141A17]/[0.11] bg-white/85 px-2.5 py-1.5 text-[13px] text-[#141A17] outline-none transition-colors focus:border-[#16A23A]"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[12px] text-[#4F5B54]">Госномер машины</span>
          <input
            type="text"
            value={sandboxInput.vehiclePlate}
            onChange={(e) => setSandboxField("vehiclePlate", e.target.value)}
            className="font-mono-num w-full rounded-[8px] border border-[#141A17]/[0.11] bg-white/85 px-2.5 py-1.5 text-[13px] text-[#141A17] outline-none transition-colors focus:border-[#16A23A]"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[12px] text-[#4F5B54]">
            {isLivestock ? "Площадка Цербер" : "Поле и кадастровый номер"}
          </span>
          <input
            type="text"
            value={sandboxInput.fieldOrSite}
            onChange={(e) => setSandboxField("fieldOrSite", e.target.value)}
            className="w-full rounded-[8px] border border-[#141A17]/[0.11] bg-white/85 px-2.5 py-1.5 text-[13px] text-[#141A17] outline-none transition-colors focus:border-[#16A23A]"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[12px] text-[#4F5B54]">ИНН получателя</span>
          <input
            type="text"
            value={sandboxInput.receiverInn}
            onChange={(e) => setSandboxField("receiverInn", e.target.value)}
            className="font-mono-num w-full rounded-[8px] border border-[#141A17]/[0.11] bg-white/85 px-2.5 py-1.5 text-[13px] text-[#141A17] outline-none transition-colors focus:border-[#16A23A]"
          />
        </label>
      </div>
    </section>
  );
}
