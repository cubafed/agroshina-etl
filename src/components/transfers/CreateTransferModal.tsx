import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ShieldCheck } from "lucide-react";
import { KlArrowRight, KlDatabaseDuotone, KlX } from "@/components/icons";
import { GisAssetIcon } from "@/components/ui/GisAssetIcon";
import { SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { FarmProfile, GisId, SourceId, TransferPipeline } from "@/types/etl";

const SOURCES_LIST: { id: SourceId; label: string; protocol: string; profile: FarmProfile }[] = [
  { id: "1c_erp", label: "1С:Агрокомплекс 3.0", protocol: "OData v3 / CDC .cfe", profile: "all" },
  { id: "scales", label: "Весовая КПП-1", protocol: "Edge SQLite → gRPC", profile: "crop" },
  { id: "scouting", label: "Агроскаутинг", protocol: "REST GeoJSON", profile: "crop" },
  { id: "rfid_farm", label: "МТФ-2 СЕЛЭКС / RFID", protocol: "CDC Sidecar", profile: "livestock" },
];

const GIS_OPTIONS: { id: GisId; name: string; desc: string }[] = [
  { id: "zerno", name: "ФГИС «Зерно»", desc: "Партии зерна и СДИЗ" },
  { id: "semena", name: "ФГИС «Семеноводство»", desc: "Партии семян и акты высева" },
  { id: "zemlya", name: "ЕФИС ЗСН (Земля)", desc: "Контуры полей и кадастр" },
  { id: "vetis", name: "ФГИС «ВетИС»", desc: "Меркурий эВСД и Хорриот" },
];

const MODE_OPTIONS: {
  mode: TransferPipeline["mode"];
  label: string;
  schedule: string;
  desc: string;
}[] = [
  {
    mode: "snapshot_cdc",
    label: "Снимок + CDC",
    schedule: "CDC · непрерывный",
    desc: "Первичный перенос + мгновенный захват проводок 1С",
  },
  {
    mode: "cdc",
    label: "Saga CDC",
    schedule: "Событийный · Outbox",
    desc: "Кросс-ГИС транзакция с откатом и гарантией доставки",
  },
  {
    mode: "batch",
    label: "Регламентный батч",
    schedule: "Каждые 15 мин",
    desc: "Пакетная выгрузка больших массивов (10k–100k строк)",
  },
];

export function CreateTransferModal() {
  const { createTransferOpen, setCreateTransferOpen, addTransfer } = useAgro();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [sourceId, setSourceId] = useState<SourceId>("1c_erp");
  const [targetGis, setTargetGis] = useState<GisId[]>(["zerno", "zemlya"]);
  const [modeIdx, setModeIdx] = useState(0);
  const [customName, setCustomName] = useState("");
  const [strictFlk, setStrictFlk] = useState(true);

  const selectedSource = SOURCES_LIST.find((s) => s.id === sourceId) ?? SOURCES_LIST[0];
  const selectedMode = MODE_OPTIONS[modeIdx] ?? MODE_OPTIONS[0];

  const autoName = useMemo(() => {
    const gisLabels = targetGis
      .map((id) => GIS_OPTIONS.find((g) => g.id === id)?.name.replace("ФГИС ", "").replace(" (Земля)", "") ?? id)
      .join(" + ");
    return `${selectedSource.label} → ${gisLabels || "ФГИС"}`;
  }, [selectedSource.label, targetGis]);

  const toggleGis = (id: GisId) => {
    setTargetGis((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((g) => g !== id) : prev) : [...prev, id]
    );
  };

  const resetAndClose = () => {
    setCreateTransferOpen(false);
    window.setTimeout(() => {
      setStep(1);
      setCustomName("");
    }, 200);
  };

  const handleSubmit = () => {
    const derivedProfile: FarmProfile =
      targetGis.includes("vetis") && targetGis.length === 1
        ? "livestock"
        : !targetGis.includes("vetis")
        ? "crop"
        : "all";

    addTransfer({
      name: customName.trim() || autoName,
      sourceId,
      sourceLabel: selectedSource.label,
      targetGis,
      mode: selectedMode.mode,
      modeLabel: selectedMode.label,
      schedule: selectedMode.schedule,
      profile: derivedProfile,
      strictFlk,
    });
    resetAndClose();
  };

  return createPortal(
    <AnimatePresence>
      {createTransferOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={resetAndClose}
            className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-[4px]"
          />

          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={SPRINGS.snappy}
            role="dialog"
            aria-label="Создать трансфер репликации"
            className="liquid-glass-drawer fixed left-1/2 top-1/2 z-[85] w-[540px] max-w-[calc(100vw-24px)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[16px]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
              <div>
                <h2 className="font-display text-[15.5px] font-semibold text-[#ECEEF2]">
                  Создать трансфер репликации
                </h2>
                <p className="text-[11.5px] text-[#8A8F98]">
                  Настройка маршрута N + M без двойного ввода данных
                </p>
              </div>
              <button
                type="button"
                onClick={resetAndClose}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.08] text-[#8A8F98] hover:text-[#ECEEF2]"
              >
                <KlX size={14} />
              </button>
            </div>

            {/* 3-Step Indicator */}
            <div className="grid grid-cols-3 border-b border-white/[0.06] bg-white/[0.015] px-5 py-2.5 text-[11.5px]">
              {(
                [
                  { s: 1, label: "1. Источник" },
                  { s: 2, label: "2. Шлюзы ФГИС" },
                  { s: 3, label: "3. Режим и ФЛК" },
                ] as const
              ).map((item) => {
                const active = step === item.s;
                const done = step > item.s;
                return (
                  <button
                    key={item.s}
                    type="button"
                    onClick={() => setStep(item.s)}
                    className={`flex items-center gap-1.5 font-medium transition ${
                      active ? "text-[#ECEEF2]" : done ? "text-[#34D399]" : "text-[#565860]"
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded-full font-mono-num text-[10px] ${
                        done
                          ? "bg-[#16A23A] text-white"
                          : active
                          ? "border border-[#10D683] text-[#10D683]"
                          : "border border-white/15 text-[#565860]"
                      }`}
                    >
                      {done ? <Check className="h-2.5 w-2.5" /> : item.s}
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Body */}
            <div className="p-5">
              {step === 1 && (
                <div className="space-y-2.5">
                  <div className="text-[11.5px] font-medium text-[#8A8F98]">
                    Выберите систему-источник первичного учёта:
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {SOURCES_LIST.map((src) => {
                      const sel = src.id === sourceId;
                      return (
                        <button
                          key={src.id}
                          type="button"
                          onClick={() => setSourceId(src.id)}
                          className={`flex items-start gap-2.5 rounded-[11px] border p-3 text-left transition ${
                            sel
                              ? "border-[#10D683]/45 bg-[#16A23A]/12 text-[#ECEEF2]"
                              : "border-white/[0.08] bg-white/[0.02] text-[#94A3B8] hover:border-white/[0.15]"
                          }`}
                        >
                          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] border border-white/[0.1] bg-[#0B0D10]">
                            <KlDatabaseDuotone size={14} className={sel ? "text-[#10D683]" : ""} />
                          </span>
                          <div className="min-w-0">
                            <div className="text-[12.5px] font-medium text-[#ECEEF2]">{src.label}</div>
                            <div className="mt-0.5 font-mono-num text-[10.5px] text-[#8A8F98]">
                              {src.protocol}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="font-medium text-[#8A8F98]">
                      Выберите 1–4 целевых ФГИС для веерной доставки:
                    </span>
                    <span className="font-mono-num text-[#34D399]">Выбрано: {targetGis.length}</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {GIS_OPTIONS.map((g) => {
                      const sel = targetGis.includes(g.id);
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => toggleGis(g.id)}
                          className={`flex items-center justify-between rounded-[11px] border p-3 text-left transition ${
                            sel
                              ? "border-[#10D683]/45 bg-[#16A23A]/12"
                              : "border-white/[0.08] bg-white/[0.02] hover:border-white/[0.15]"
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <GisAssetIcon id={g.id} size={28} />
                            <div>
                              <div className="text-[12.5px] font-medium text-[#ECEEF2]">{g.name}</div>
                              <div className="text-[10.5px] text-[#8A8F98]">{g.desc}</div>
                            </div>
                          </div>
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              sel
                                ? "border-[#10D683] bg-[#16A23A] text-white"
                                : "border-white/20"
                            }`}
                          >
                            {sel && <Check className="h-2.5 w-2.5" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-3.5">
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-medium text-[#8A8F98]">
                      Название трансфера
                    </span>
                    <input
                      type="text"
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder={autoName}
                      className="w-full rounded-[9px] border border-white/[0.1] bg-[#0B0D10] px-3 py-2 text-[12.5px] text-[#ECEEF2] placeholder-[#565860] outline-none focus:border-[#10D683]/50"
                    />
                  </label>

                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-medium text-[#8A8F98]">
                      Режим репликации
                    </span>
                    {MODE_OPTIONS.map((m, idx) => {
                      const sel = idx === modeIdx;
                      return (
                        <button
                          key={m.label}
                          type="button"
                          onClick={() => setModeIdx(idx)}
                          className={`flex w-full items-center justify-between rounded-[9px] border px-3 py-2 text-left transition ${
                            sel
                              ? "border-[#10D683]/40 bg-[#16A23A]/12"
                              : "border-white/[0.08] bg-white/[0.02] hover:border-white/[0.14]"
                          }`}
                        >
                          <div>
                            <div className="text-[12.5px] font-medium text-[#ECEEF2]">{m.label}</div>
                            <div className="text-[11px] text-[#8A8F98]">{m.desc}</div>
                          </div>
                          <span className="shrink-0 font-mono-num text-[10.5px] text-[#8A8F98]">
                            {m.schedule}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <label className="flex cursor-pointer items-center justify-between rounded-[9px] border border-white/[0.08] bg-white/[0.02] px-3 py-2.5">
                    <span className="flex items-center gap-2 text-[12px] text-[#ECEEF2]">
                      <ShieldCheck className="h-4 w-4 text-[#10D683]" />
                      <span>Pre-Flight ФЛК + Outbox буфер при 503 + УКЭП DSS</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={strictFlk}
                      onChange={(e) => setStrictFlk(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#16A23A]"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-white/[0.08] bg-white/[0.015] px-5 py-3.5">
              <div className="flex items-center gap-1.5 text-[11px] text-[#8A8F98]">
                <span className="truncate max-w-[160px]">{selectedSource.label}</span>
                <KlArrowRight size={11} className="text-[#565860]" />
                <span className="font-mono-num text-[#34D399]">{targetGis.length} ФГИС</span>
              </div>

              <div className="flex items-center gap-2">
                {step > 1 ? (
                  <button
                    type="button"
                    onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                    className="h-8 rounded-[8px] border border-white/[0.1] px-3 text-[12px] font-medium text-[#94A3B8] hover:text-[#ECEEF2]"
                  >
                    Назад
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={resetAndClose}
                    className="h-8 rounded-[8px] border border-white/[0.1] px-3 text-[12px] font-medium text-[#94A3B8] hover:text-[#ECEEF2]"
                  >
                    Отмена
                  </button>
                )}

                {step < 3 ? (
                  <button
                    type="button"
                    onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
                    className="btn-agro-primary h-8 rounded-[8px] px-4 text-[12px] font-medium text-white"
                  >
                    Далее
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSubmit}
                    className="btn-agro-primary h-8 rounded-[8px] px-4 text-[12px] font-medium text-white"
                  >
                    Активировать трансфер
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}
