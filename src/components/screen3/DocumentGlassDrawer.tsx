import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft } from "lucide-react";
import {
  KlChevronRight,
  KlCircleCheck,
  KlQrCode,
  KlRefreshCw,
  KlShieldCheckTwoTone,
  KlTriangleAlertFill,
  KlX,
  KlZap,
} from "@/components/icons";
import { GisAssetIcon } from "@/components/ui/GisAssetIcon";
import { CopyBadge } from "@/components/ui/CopyBadge";
import { QrCodeSvg } from "./QrCodeSvg";
import { SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { DocRecord } from "@/types/etl";

interface DocumentGlassDrawerProps {
  doc: DocRecord | null;
  filteredDocs: DocRecord[];
  onClose: () => void;
  onSelectDoc: (id: string) => void;
}

const GIS_NAMES: Record<DocRecord["gisId"], string> = {
  zerno: "ФГИС «Зерно»",
  semena: "ФГИС «Семеноводство»",
  zemlya: "ЕФИС ЗСН (Земля)",
  vetis: "ФГИС «ВетИС» (Меркурий / Хорриот)",
};

export function DocumentGlassDrawer({
  doc,
  filteredDocs,
  onClose,
  onSelectDoc,
}: DocumentGlassDrawerProps) {
  const { updateDocFieldAndSend } = useAgro();
  const [viewMode, setViewMode] = useState<"visual" | "raw">("visual");
  const [editVal, setEditVal] = useState<string>("");
  const [dispatchStep, setDispatchStep] = useState<0 | 1 | 2 | 3>(0);
  const [selectedStageIdx, setSelectedStageIdx] = useState<number>(2);

  const currentIdx = doc ? filteredDocs.findIndex((d) => d.id === doc.id) : -1;
  const prevDoc = currentIdx > 0 ? filteredDocs[currentIdx - 1] : null;
  const nextDoc = currentIdx >= 0 && currentIdx < filteredDocs.length - 1 ? filteredDocs[currentIdx + 1] : null;

  useEffect(() => {
    if (!doc) return;
    setDispatchStep(0);
    setSelectedStageIdx(doc.status === "error" ? 2 : doc.status === "queued" ? 4 : 5);
    if (doc.flkError) {
      setEditVal(String(doc[doc.flkError.field] ?? ""));
    } else {
      setEditVal("");
    }
  }, [doc]);

  useEffect(() => {
    if (!doc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowLeft" && prevDoc) onSelectDoc(prevDoc.id);
      if (e.key === "ArrowRight" && nextDoc) onSelectDoc(nextDoc.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doc, prevDoc, nextDoc, onClose, onSelectDoc]);

  const handleDispatch = () => {
    if (!doc || dispatchStep > 0) return;
    setDispatchStep(1);
    window.setTimeout(() => setDispatchStep(2), 320);
    window.setTimeout(() => {
      setDispatchStep(3);
      const patch: Partial<Pick<DocRecord, "vehiclePlate" | "moistureOrTemp" | "cultureOrProduct" | "fieldOrSite" | "weightKg">> = {};
      if (doc.flkError) {
        const f = doc.flkError.field;
        if (f === "moistureOrTemp" || f === "weightKg") {
          patch[f] = Number(editVal) || Number(doc.flkError.suggestedFixValue);
        } else {
          patch[f] = editVal || String(doc.flkError.suggestedFixValue);
        }
      }
      updateDocFieldAndSend(doc.id, patch);
    }, 720);
  };

  const lineageStages = doc
    ? [
        {
          short: "1С",
          title: "Захват проводки (CDC / OData)",
          ms: "12 ms",
          state: "ok" as const,
          detail: `Получена запись ${doc.docNumber} из учётного контура (${doc.weightDisplay}, ТС ${doc.vehiclePlate}).`,
        },
        {
          short: "MDM",
          title: "Нормализация Smart MDM",
          ms: "18 ms",
          state: "ok" as const,
          detail: `Номенклатура «${doc.cultureOrProduct}» сверена с Золотым словарём ОКПД2/ГОСТ.`,
        },
        {
          short: "ФЛК",
          title: "Pre-Flight проверка ФЛК",
          ms: "24 ms",
          state: doc.status === "error" ? ("error" as const) : ("ok" as const),
          detail:
            doc.status === "error" && doc.flkError
              ? `${doc.flkError.code}: ${doc.flkError.message}`
              : "Все инварианты массы, влажности/температуры и формата ТС пройдены чисто.",
        },
        {
          short: "УКЭП",
          title: "КриптоПро DSS + МЧД 003",
          ms: doc.status === "error" ? "—" : "68 ms",
          state: doc.status === "error" ? ("pending" as const) : ("ok" as const),
          detail:
            doc.status === "error"
              ? "Ожидает исправления ФЛК перед передачей в Signing-Gate."
              : "Пакетная подпись УКЭП подтверждена по МЧД 003 (реестр ФНС OK).",
        },
        {
          short: "ФГИС",
          title: `Шлюз ${GIS_NAMES[doc.gisId]}`,
          ms: doc.status === "delivered" ? "114 ms" : "—",
          state:
            doc.status === "delivered"
              ? ("ok" as const)
              : doc.status === "queued"
              ? ("warn" as const)
              : ("pending" as const),
          detail:
            doc.status === "delivered"
              ? `HTTP 200 OK · Документ зарегистрирован в ${GIS_NAMES[doc.gisId]}.`
              : doc.status === "queued"
              ? "Шлюз временно недоступен — пакет сохранён в Outbox с гарантией автодосылки."
              : "Отправка заблокирована до прохождения ФЛК.",
        },
        {
          short: "1С QR",
          title: "Write-Back UUID + QR",
          ms: doc.status === "delivered" ? "9 ms" : "—",
          state: doc.status === "delivered" ? ("ok" as const) : ("pending" as const),
          detail: doc.receiptUuid
            ? `Квитанция ${doc.receiptUuid} записана в регистр сведений 1С (.cfe).`
            : "Квитанция будет возвращена в 1С сразу после ответа ФГИС.",
        },
      ]
    : [];

  const activeStage = lineageStages[selectedStageIdx] ?? lineageStages[0];

  const rawJson = doc
    ? JSON.stringify(
        {
          doc_number: doc.docNumber,
          run_id: doc.runId,
          target_gis: GIS_NAMES[doc.gisId],
          entity_type: doc.entityType,
          product: doc.cultureOrProduct,
          weight_kg: doc.weightKg,
          weight_tons: Number((doc.weightKg / 1000).toFixed(3)),
          quality_metric: doc.moistureOrTemp,
          vehicle_plate: doc.vehiclePlate,
          location_ref: doc.fieldOrSite,
          status: doc.status.toUpperCase(),
          receipt_uuid: doc.receiptUuid ?? null,
          signed_at: doc.signedAt ?? null,
        },
        null,
        2
      )
    : "";

  return createPortal(
    <AnimatePresence>
      {doc && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[4px]"
          />

          <motion.aside
            initial={{ x: "105%", opacity: 0.65 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "105%", opacity: 0.65 }}
            transition={SPRINGS.liquid}
            className="liquid-glass-drawer fixed bottom-3 right-3 top-3 z-50 flex w-[480px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-[18px]"
            aria-label={`Инспектор документа ${doc.docNumber}`}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] px-5 py-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <GisAssetIcon id={doc.gisId} size={32} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-[5px] bg-white/[0.07] px-1.5 py-0.5 font-mono-num text-[10.5px] font-medium text-[#CBD5E1]">
                      {doc.entityType}
                    </span>
                    <h3 className="truncate font-display text-[15px] font-semibold text-[#ECEEF2]">
                      {doc.docNumber}
                    </h3>
                    <CopyBadge value={doc.docNumber} iconOnly title="Скопировать номер документа" />
                  </div>
                  <p className="mt-0.5 truncate text-[11.5px] text-[#8A8F98]">
                    {GIS_NAMES[doc.gisId]} · {doc.runId}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={!prevDoc}
                  onClick={() => prevDoc && onSelectDoc(prevDoc.id)}
                  title="Предыдущий (←)"
                  className="flex h-7 w-7 items-center justify-center rounded-[7px] border border-white/[0.08] text-[#8A8F98] transition hover:bg-white/[0.08] hover:text-[#ECEEF2] disabled:opacity-30"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!nextDoc}
                  onClick={() => nextDoc && onSelectDoc(nextDoc.id)}
                  title="Следующий (→)"
                  className="flex h-7 w-7 items-center justify-center rounded-[7px] border border-white/[0.08] text-[#8A8F98] transition hover:bg-white/[0.08] hover:text-[#ECEEF2] disabled:opacity-30"
                >
                  <KlChevronRight size={14} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  title="Закрыть (Esc)"
                  className="ml-1 flex h-7 w-7 items-center justify-center rounded-[7px] border border-white/[0.08] text-[#8A8F98] transition hover:bg-white/[0.08] hover:text-[#ECEEF2]"
                >
                  <KlX size={14} />
                </button>
              </div>
            </div>

            {/* Subheader */}
            <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-2.5">
              <div className="inline-flex rounded-[8px] border border-white/[0.08] bg-[#0B0D10] p-0.5">
                {(
                  [
                    { id: "visual", label: "Карточка и Lineage" },
                    { id: "raw", label: "Raw JSON" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setViewMode(t.id)}
                    className={`relative rounded-[6px] px-2.5 py-1 text-[11.5px] font-medium transition ${
                      viewMode === t.id ? "text-[#ECEEF2]" : "text-[#8A8F98]"
                    }`}
                  >
                    {viewMode === t.id && (
                      <motion.span
                        layoutId="drawer-dark-view"
                        transition={SPRINGS.snappy}
                        className="dark-pill-active absolute inset-0 -z-10 rounded-[6px]"
                      />
                    )}
                    {t.label}
                  </button>
                ))}
              </div>

              <span
                className={`inline-flex h-[22px] items-center gap-1.5 rounded-[6px] border px-2 text-[11px] font-medium ${
                  doc.status === "delivered"
                    ? "border-[#10D683]/25 bg-[#16A23A]/14 text-[#34D399]"
                    : doc.status === "queued"
                    ? "border-amber-400/25 bg-amber-500/14 text-amber-400"
                    : "border-red-400/25 bg-red-500/14 text-red-400"
                }`}
              >
                {doc.status === "delivered"
                  ? "Доставлено"
                  : doc.status === "queued"
                  ? "В очереди Outbox"
                  : "Карантин ФЛК"}
              </span>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {viewMode === "raw" ? (
                <div className="rounded-[12px] border border-white/[0.08] bg-[#090B0E] p-3.5 text-[11.5px] leading-relaxed text-[#CBD5E1]">
                  <div className="mb-2 flex items-center justify-between border-b border-white/[0.06] pb-2">
                    <span className="font-mono-num text-[10.5px] text-[#565860]">Canonical Payload JSON</span>
                    <CopyBadge value={rawJson} label="Копировать JSON" className="text-[11px]" />
                  </div>
                  <pre className="font-mono-num whitespace-pre-wrap break-all">{rawJson}</pre>
                </div>
              ) : (
                <>
                  {/* Interactive Visual ETL Data Lineage Trace */}
                  <div className="rounded-[12px] border border-white/[0.07] bg-white/[0.025] p-3.5">
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#565860]">
                        ETL Data Lineage (клик по этапу)
                      </span>
                      <span className="font-mono-num text-[10.5px] text-[#8A8F98]">
                        {doc.status === "delivered" ? "Итого: 245 ms" : "Остановлен"}
                      </span>
                    </div>

                    <div className="grid grid-cols-6 gap-1">
                      {lineageStages.map((st, idx) => {
                        const sel = idx === selectedStageIdx;
                        const tone =
                          st.state === "ok"
                            ? sel
                              ? "border-[#10D683]/60 bg-[#16A23A]/20 text-[#34D399]"
                              : "border-[#10D683]/22 bg-[#16A23A]/10 text-[#34D399]"
                            : st.state === "error"
                            ? sel
                              ? "border-red-400/70 bg-red-500/22 text-red-300"
                              : "border-red-400/30 bg-red-500/12 text-red-400"
                            : st.state === "warn"
                            ? sel
                              ? "border-amber-400/70 bg-amber-500/22 text-amber-300"
                              : "border-amber-400/30 bg-amber-500/12 text-amber-400"
                            : sel
                            ? "border-white/25 bg-white/[0.08] text-[#CBD5E1]"
                            : "border-white/[0.07] bg-white/[0.02] text-[#565860]";

                        return (
                          <button
                            key={st.short}
                            type="button"
                            onClick={() => setSelectedStageIdx(idx)}
                            className={`flex flex-col items-center rounded-[8px] border px-1 py-1.5 text-center transition ${tone}`}
                          >
                            <span className="font-mono-num text-[10px] font-semibold">{st.short}</span>
                            <span className="mt-0.5 font-mono-num text-[9px] opacity-75">{st.ms}</span>
                          </button>
                        );
                      })}
                    </div>

                    {activeStage && (
                      <div className="mt-2.5 rounded-[8px] border border-white/[0.06] bg-[#0B0D10] px-3 py-2 text-[11.5px]">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-[#ECEEF2]">{activeStage.title}</span>
                          <span className="font-mono-num text-[10.5px] text-[#8A8F98]">{activeStage.ms}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-[#94A3B8]">
                          {activeStage.detail}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="rounded-[12px] border border-white/[0.07] bg-white/[0.025] p-3.5">
                    <div className="mb-2.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#565860]">
                      Атрибуты репликации (1С → ФГИС)
                    </div>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-[12px]">
                      <div>
                        <dt className="text-[11px] text-[#8A8F98]">Культура / Продукция</dt>
                        <dd className="mt-0.5 font-medium text-[#ECEEF2]">{doc.cultureOrProduct}</dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[#8A8F98]">Масса / Объём</dt>
                        <dd className="mt-0.5 font-mono-num font-semibold text-[#34D399]">
                          {doc.weightDisplay}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[#8A8F98]">Госномер ТС</dt>
                        <dd className="mt-0.5 font-mono-num text-[#ECEEF2]">{doc.vehiclePlate}</dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[#8A8F98]">
                          {doc.gisId === "vetis" ? "Температура" : "Влажность"}
                        </dt>
                        <dd className="mt-0.5 font-mono-num text-[#ECEEF2]">
                          {doc.moistureOrTemp} {doc.gisId === "vetis" ? "°C" : "%"}
                        </dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="text-[11px] text-[#8A8F98]">Поле / Площадка</dt>
                        <dd className="mt-0.5 text-[#CBD5E1]">{doc.fieldOrSite}</dd>
                      </div>
                    </dl>
                  </div>

                  {doc.status === "error" && doc.flkError && (
                    <div className="rounded-[12px] border border-red-400/25 bg-red-500/[0.08] p-3.5">
                      <div className="flex items-start gap-2.5">
                        <KlTriangleAlertFill size={15} className="mt-0.5 shrink-0 text-red-400" />
                        <div>
                          <div className="font-mono-num text-[11.5px] font-semibold text-red-400">
                            {doc.flkError.code} — остановлено в Карантине до отправки
                          </div>
                          <p className="mt-1 text-[12px] leading-relaxed text-red-200/90">
                            {doc.flkError.message}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 space-y-2">
                        <label className="block text-[11px] text-[#8A8F98]">
                          Корректировка поля ({doc.flkError.field}):
                        </label>
                        <input
                          type="text"
                          value={editVal}
                          onChange={(e) => setEditVal(e.target.value)}
                          className="font-mono-num w-full rounded-[8px] border border-white/[0.12] bg-[#0B0D10] px-3 py-2 text-[12.5px] text-[#ECEEF2] outline-none focus:border-[#10D683]/50"
                        />
                        <button
                          type="button"
                          onClick={() => setEditVal(String(doc.flkError!.suggestedFixValue))}
                          className="inline-flex items-center gap-1.5 rounded-[7px] border border-[#10D683]/25 bg-[#16A23A]/14 px-2.5 py-1 text-[11.5px] font-medium text-[#34D399] transition hover:bg-[#16A23A]/22"
                        >
                          <KlZap size={12} />
                          <span>Автофикс: {doc.flkError.suggestedFixLabel}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {dispatchStep > 0 && doc.status !== "delivered" && (
                    <div className="rounded-[12px] border border-white/[0.08] bg-white/[0.025] p-3.5">
                      <div className="space-y-2">
                        {[
                          { s: 1, text: "Проверка ФЛК и подписание КриптоПро DSS (МЧД 003)" },
                          { s: 2, text: `Передача пакета в ${GIS_NAMES[doc.gisId]}` },
                          { s: 3, text: "Запись Write-Back UUID в регистр 1С" },
                        ].map((item) => {
                          const done = dispatchStep > item.s;
                          const curr = dispatchStep === item.s;
                          return (
                            <div key={item.s} className="flex items-center gap-2.5 text-[12px]">
                              {done ? (
                                <KlCircleCheck size={14} className="text-[#10D683]" />
                              ) : curr ? (
                                <KlRefreshCw size={14} className="animate-spin text-[#34D399]" />
                              ) : (
                                <span className="h-3 w-3 rounded-full border border-white/20" />
                              )}
                              <span className={done || curr ? "text-[#ECEEF2]" : "text-[#565860]"}>
                                {item.text}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {doc.status === "delivered" && doc.receiptUuid && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={SPRINGS.snappy}
                      className="rounded-[14px] border border-[#10D683]/25 bg-[#16A23A]/[0.07] p-3.5"
                    >
                      <div className="flex items-center gap-3.5">
                        <QrCodeSvg seed={doc.receiptUuid} size={96} />
                        <div className="min-w-0 flex-1">
                          <div className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#34D399]">
                            <KlShieldCheckTwoTone size={15} className="text-[#10D683]" />
                            <span>Квитанция Write-Back в 1С</span>
                          </div>
                          <div className="mt-1.5 flex items-center justify-between gap-2 rounded-[7px] border border-white/[0.1] bg-[#0B0D10] px-2.5 py-1.5 font-mono-num text-[11.5px] font-semibold text-[#ECEEF2]">
                            <span className="truncate">{doc.receiptUuid}</span>
                            <CopyBadge value={doc.receiptUuid} iconOnly title="Скопировать UUID квитанции" />
                          </div>
                          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[#8A8F98]">
                            <KlQrCode size={12} className="text-[#10D683]" />
                            <span>Подписано УКЭП в {doc.signedAt} · QR готов</span>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </>
              )}
            </div>

            {doc.status !== "delivered" && (
              <div className="border-t border-white/[0.08] bg-white/[0.02] px-5 py-3.5">
                <button
                  type="button"
                  disabled={dispatchStep > 0}
                  onClick={handleDispatch}
                  className="btn-agro-primary flex h-9 w-full items-center justify-center gap-2 rounded-[9px] text-[12.5px] font-medium text-white disabled:opacity-60"
                >
                  <KlShieldCheckTwoTone size={15} />
                  <span>
                    {dispatchStep > 0
                      ? "Подписание УКЭП и отправка..."
                      : doc.status === "error"
                      ? "Исправить, подписать УКЭП и отправить"
                      : "Доотправить из Outbox сейчас"}
                  </span>
                </button>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}
