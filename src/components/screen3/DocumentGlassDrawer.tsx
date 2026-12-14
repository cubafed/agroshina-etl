import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, Download } from "lucide-react";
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
import { downloadTextFile, generateSingleDocPackage } from "@/lib/exportPackages";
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
  const { dataMode, liveOrgProfile, updateDocFieldAndSend } = useAgro();
  const [viewMode, setViewMode] = useState<"visual" | "raw">("visual");
  const [editVal, setEditVal] = useState<string>("");
  const [dispatchStep, setDispatchStep] = useState<0 | 1 | 2 | 3>(0);
  const [selectedStageIdx, setSelectedStageIdx] = useState<number>(2);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const currentIdx = doc ? filteredDocs.findIndex((d) => d.id === doc.id) : -1;
  const prevDoc = currentIdx > 0 ? filteredDocs[currentIdx - 1] : null;
  const nextDoc = currentIdx >= 0 && currentIdx < filteredDocs.length - 1 ? filteredDocs[currentIdx + 1] : null;

  useEffect(() => {
    clearTimers();
    if (!doc) return;
    setDispatchStep(0);
    setSelectedStageIdx(doc.status === "error" ? 2 : doc.status === "queued" ? 4 : 5);
    if (doc.flkError) {
      setEditVal(String(doc[doc.flkError.field] ?? ""));
    } else {
      setEditVal("");
    }
    return () => clearTimers();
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

  const buildPatch = (targetDoc: DocRecord) => {
    const patch: Partial<
      Pick<DocRecord, "vehiclePlate" | "moistureOrTemp" | "cultureOrProduct" | "fieldOrSite" | "weightKg">
    > = {};
    if (targetDoc.flkError) {
      const f = targetDoc.flkError.field;
      if (f === "moistureOrTemp" || f === "weightKg") {
        const parsedNum = Number(editVal.replace(",", ".").trim());
        patch[f] = Number.isFinite(parsedNum) ? parsedNum : Number(targetDoc.flkError.suggestedFixValue);
      } else {
        patch[f] = editVal.trim();
      }
    }
    return patch;
  };

  const handleDispatch = () => {
    if (!doc || dispatchStep > 0) return;
    const patch = buildPatch(doc);

    if (dataMode === "live") {
      // Честная мгновенная перепроверка ФЛК без фейковых таймеров
      updateDocFieldAndSend(doc.id, patch);
      return;
    }

    setDispatchStep(1);
    const t1 = window.setTimeout(() => setDispatchStep(2), 320);
    const t2 = window.setTimeout(() => {
      setDispatchStep(3);
      updateDocFieldAndSend(doc.id, patch);
    }, 720);
    timersRef.current.push(t1, t2);
  };

  const singlePackage = useMemo(() => {
    if (!doc) return null;
    const pkg = generateSingleDocPackage(doc);
    return {
      ...pkg,
      mime: pkg.format === "xml" ? "application/xml;charset=utf-8" : "application/json;charset=utf-8",
    };
  }, [doc]);

  const qrPayload = useMemo(() => {
    if (!doc) return "";
    if (dataMode === "demo" && doc.receiptUuid) return doc.receiptUuid;
    return [
      "AGROSHINA",
      doc.docNumber,
      doc.gisId.toUpperCase(),
      doc.canonicalCode ?? "NO_CODE",
      doc.weightDisplay,
      doc.vehiclePlate,
      doc.receiverInn ?? liveOrgProfile.mchdInn,
    ].join("|");
  }, [doc, dataMode, liveOrgProfile.mchdInn]);

  const lineageStages = doc
    ? [
        {
          short: "1С",
          title: "Захват проводки из учётной системы",
          ms: "12 мс",
          state: "ok" as const,
          detail: `Получена запись ${doc.docNumber} из учётного контура (${doc.weightDisplay}, ТС ${doc.vehiclePlate}).`,
        },
        {
          short: "НСИ",
          title: "Нормализация справочников НСИ",
          ms: "18 мс",
          state: "ok" as const,
          detail: `Номенклатура «${doc.cultureOrProduct}» сверена с Единым словарём ОКПД2/ГОСТ.`,
        },
        {
          short: "ФЛК",
          title: "Проверка правил ФЛК",
          ms: "24 мс",
          state: doc.status === "error" ? ("error" as const) : ("ok" as const),
          detail:
            doc.status === "error" && doc.flkError
              ? `${doc.flkError.code}: ${doc.flkError.message}`
              : "Все проверки массы, влажности/температуры и формата ТС пройдены.",
        },
        {
          short: "УКЭП",
          title: "КриптоПро DSS + МЧД 003",
          ms: doc.status === "error" ? "—" : "68 мс",
          state: doc.status === "error" ? ("pending" as const) : ("ok" as const),
          detail:
            doc.status === "error"
              ? "Ожидает исправления ошибки ФЛК перед подписанием."
              : "Пакетная подпись УКЭП подтверждена по МЧД 003 (реестр ФНС подтверждён).",
        },
        {
          short: "ФГИС",
          title: `Шлюз ${GIS_NAMES[doc.gisId]}`,
          ms: doc.status === "delivered" ? "114 мс" : "—",
          state:
            doc.status === "delivered"
              ? ("ok" as const)
              : doc.status === "queued"
              ? ("warn" as const)
              : ("pending" as const),
          detail:
            doc.status === "delivered"
              ? `Документ зарегистрирован в ${GIS_NAMES[doc.gisId]}.`
              : doc.status === "queued"
              ? "Шлюз временно недоступен — пакет сохранён в буфере ожидания с автодоотправкой."
              : "Отправка остановлена до исправления ошибки ФЛК.",
        },
        {
          short: "1С QR",
          title: "Возврат квитанции и QR в 1С",
          ms: doc.status === "delivered" ? "9 мс" : "—",
          state: doc.status === "delivered" ? ("ok" as const) : ("pending" as const),
          detail: doc.receiptUuid
            ? `Квитанция ${doc.receiptUuid} записана в регистр сведений 1С.`
            : "Квитанция вернётся в 1С сразу после ответа ФГИС.",
        },
      ]
    : [];

  const activeStage = lineageStages[selectedStageIdx] ?? lineageStages[0];

  const rawCode = singlePackage?.content ?? "";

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
            className="fixed inset-0 z-40 bg-[#0F1713]/20 backdrop-blur-[4px]"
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
            <div className="flex items-center justify-between gap-2 border-b border-[#0F1713]/[0.09] px-5 py-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <GisAssetIcon id={doc.gisId} size={32} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-[5px] bg-[#0F1713]/[0.06] px-1.5 py-0.5 font-mono-num text-[10.5px] font-medium text-[#28362F]">
                      {doc.entityType}
                    </span>
                    <h3 className="truncate font-display text-[15px] font-semibold text-[#0F1713]">
                      {doc.docNumber}
                    </h3>
                    <CopyBadge value={doc.docNumber} iconOnly title="Скопировать номер документа" />
                  </div>
                  <p className="mt-0.5 truncate text-[11.5px] text-[#5B6B63]">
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
                  className="flex h-7 w-7 items-center justify-center rounded-[7px] border border-[#0F1713]/[0.09] text-[#5B6B63] transition hover:bg-[#0F1713]/[0.06] hover:text-[#0F1713] disabled:opacity-30"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!nextDoc}
                  onClick={() => nextDoc && onSelectDoc(nextDoc.id)}
                  title="Следующий (→)"
                  className="flex h-7 w-7 items-center justify-center rounded-[7px] border border-[#0F1713]/[0.09] text-[#5B6B63] transition hover:bg-[#0F1713]/[0.06] hover:text-[#0F1713] disabled:opacity-30"
                >
                  <KlChevronRight size={14} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  title="Закрыть (Esc)"
                  className="ml-1 flex h-7 w-7 items-center justify-center rounded-[7px] border border-[#0F1713]/[0.09] text-[#5B6B63] transition hover:bg-[#0F1713]/[0.06] hover:text-[#0F1713]"
                >
                  <KlX size={14} />
                </button>
              </div>
            </div>

            {/* Subheader */}
            <div className="flex items-center justify-between border-b border-[#0F1713]/[0.07] px-5 py-2.5">
              <div className="inline-flex rounded-[8px] border border-[#0F1713]/[0.09] bg-[#F0F5F2]/90 p-0.5">
                {(
                  [
                    { id: "visual", label: dataMode === "live" ? "Проверка ФЛК" : "Карточка и этапы" },
                    { id: "raw", label: singlePackage?.format === "xml" ? "Пакет XML" : "Пакет JSON" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setViewMode(t.id)}
                    className={`relative rounded-[6px] px-2.5 py-1 text-[11.5px] font-medium transition ${
                      viewMode === t.id ? "text-[#0F1713]" : "text-[#5B6B63]"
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
                    ? "border-[#16A23A]/25 bg-[#16A23A]/14 text-[#0F7A32]"
                    : doc.status === "queued"
                    ? "border-amber-400/25 bg-amber-500/14 text-amber-700"
                    : "border-red-400/25 bg-red-500/14 text-red-600"
                }`}
              >
                {doc.status === "delivered"
                  ? dataMode === "live"
                    ? "Валиден (готов)"
                    : "Доставлено"
                  : doc.status === "queued"
                  ? "В очереди"
                  : "Карантин ФЛК"}
              </span>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {viewMode === "raw" ? (
                <div className="rounded-[12px] border border-[#0F1713]/[0.09] bg-[#F4F7F5] p-3.5 text-[11.5px] leading-relaxed text-[#28362F]">
                  <div className="mb-2 flex items-center justify-between gap-2 border-b border-[#0F1713]/[0.07] pb-2">
                    <span className="font-mono-num text-[10.5px] text-[#7A8A82]">
                      {singlePackage?.fileName ?? "package.json"}
                    </span>
                    <div className="flex items-center gap-2">
                      <CopyBadge value={rawCode} label="Копировать" className="text-[11px]" />
                      {singlePackage && (
                        <button
                          type="button"
                          onClick={() =>
                            downloadTextFile(singlePackage.fileName, singlePackage.content, singlePackage.mime)
                          }
                          className="inline-flex items-center gap-1 rounded-[6px] bg-[#16A23A]/14 px-2 py-0.5 text-[11px] font-medium text-[#0F7A32] hover:bg-[#16A23A]/22"
                        >
                          <Download className="h-3 w-3" />
                          <span>Скачать</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <pre className="font-mono-num whitespace-pre-wrap break-all">{rawCode}</pre>
                </div>
              ) : (
                <>
                  {/* В Live-режиме честный разбор ФЛК/НСИ без фейковых таймингов 245 мс */}
                  {dataMode === "live" ? (
                    <div className="rounded-[12px] border border-[#0F1713]/[0.08] bg-white/65 p-3.5">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#7A8A82]">
                          Детерминированная проверка ФЛК и НСИ
                        </span>
                        <span
                          className={`font-mono-num text-[10.5px] font-medium ${
                            doc.status === "delivered" ? "text-[#0F7A32]" : "text-red-600"
                          }`}
                        >
                          {doc.status === "delivered"
                            ? "0 нарушений"
                            : `${doc.flkViolations?.length ?? 1} наруш.`}
                        </span>
                      </div>

                      <div className="space-y-1.5 text-[11.5px]">
                        <div className="flex items-center justify-between rounded-[7px] bg-[#F0F5F2]/90 px-2.5 py-1.5">
                          <span className="text-[#5B6B63]">Сопоставление НСИ:</span>
                          <span className="font-mono-num font-medium text-[#0F1713]">
                            {doc.canonicalCode ? `${doc.canonicalCode}` : "Не найдено в словаре"}
                          </span>
                        </div>
                        {doc.receiverInn && (
                          <div className="flex items-center justify-between rounded-[7px] bg-[#F0F5F2]/90 px-2.5 py-1.5">
                            <span className="text-[#5B6B63]">ИНН получателя:</span>
                            <span className="font-mono-num font-medium text-[#0F1713]">{doc.receiverInn}</span>
                          </div>
                        )}
                        {doc.flkViolations && doc.flkViolations.length > 0 && (
                          <div className="mt-2 space-y-1">
                            {doc.flkViolations.map((v, idx) => (
                              <div
                                key={`${v.code}-${idx}`}
                                className="rounded-[7px] border border-red-400/25 bg-red-500/[0.06] px-2.5 py-1.5 text-[11px] text-red-800"
                              >
                                <strong className="font-mono-num text-red-700">{v.code}</strong>: {v.message}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    /* Interactive Visual ETL Data Lineage Trace (Demo mode) */
                    <div className="rounded-[12px] border border-[#0F1713]/[0.08] bg-white/65 p-3.5">
                      <div className="mb-2.5 flex items-center justify-between">
                        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#7A8A82]">
                          Этапы обработки (клик по этапу)
                        </span>
                        <span className="font-mono-num text-[10.5px] text-[#5B6B63]">
                          {doc.status === "delivered" ? "Итого: 245 мс" : "Остановлен"}
                        </span>
                      </div>

                      <div className="grid grid-cols-6 gap-1">
                        {lineageStages.map((st, idx) => {
                          const sel = idx === selectedStageIdx;
                          const tone =
                            st.state === "ok"
                              ? sel
                                ? "border-[#16A23A]/60 bg-[#16A23A]/20 text-[#0F7A32]"
                                : "border-[#16A23A]/22 bg-[#16A23A]/10 text-[#0F7A32]"
                              : st.state === "error"
                              ? sel
                                ? "border-red-400/70 bg-red-500/22 text-red-700"
                                : "border-red-400/30 bg-red-500/12 text-red-600"
                              : st.state === "warn"
                              ? sel
                                ? "border-amber-400/70 bg-amber-500/22 text-amber-700"
                                : "border-amber-400/30 bg-amber-500/12 text-amber-700"
                              : sel
                              ? "border-[#0F1713]/[0.20] bg-[#0F1713]/[0.07] text-[#28362F]"
                              : "border-[#0F1713]/[0.08] bg-[#0F1713]/[0.025] text-[#7A8A82]";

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
                        <div className="mt-2.5 rounded-[8px] border border-[#0F1713]/[0.07] bg-[#F0F5F2]/90 px-3 py-2 text-[11.5px]">
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-[#0F1713]">{activeStage.title}</span>
                            <span className="font-mono-num text-[10.5px] text-[#5B6B63]">{activeStage.ms}</span>
                          </div>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-[#4A5A52]">
                            {activeStage.detail}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="rounded-[12px] border border-[#0F1713]/[0.08] bg-white/65 p-3.5">
                    <div className="mb-2.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#7A8A82]">
                      Атрибуты документа (1С → ФГИС)
                    </div>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-[12px]">
                      <div>
                        <dt className="text-[11px] text-[#5B6B63]">Культура / Продукция</dt>
                        <dd className="mt-0.5 font-medium text-[#0F1713]">{doc.cultureOrProduct}</dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[#5B6B63]">Масса / Объём</dt>
                        <dd className="mt-0.5 font-mono-num font-semibold text-[#0F7A32]">
                          {doc.weightDisplay}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[#5B6B63]">Госномер ТС</dt>
                        <dd className="mt-0.5 font-mono-num text-[#0F1713]">{doc.vehiclePlate}</dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-[#5B6B63]">
                          {doc.gisId === "vetis" ? "Температура" : "Влажность"}
                        </dt>
                        <dd className="mt-0.5 font-mono-num text-[#0F1713]">
                          {doc.moistureOrTemp} {doc.gisId === "vetis" ? "°C" : "%"}
                        </dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="text-[11px] text-[#5B6B63]">Поле / Площадка</dt>
                        <dd className="mt-0.5 text-[#28362F]">{doc.fieldOrSite}</dd>
                      </div>
                    </dl>
                  </div>

                  {doc.status === "error" && doc.flkError && (
                    <div className="rounded-[12px] border border-red-400/25 bg-red-500/[0.08] p-3.5">
                      <div className="flex items-start gap-2.5">
                        <KlTriangleAlertFill size={15} className="mt-0.5 shrink-0 text-red-600" />
                        <div>
                          <div className="font-mono-num text-[11.5px] font-semibold text-red-600">
                            {doc.flkError.code} — остановлено в Карантине до отправки
                          </div>
                          <p className="mt-1 text-[12px] leading-relaxed text-red-800">
                            {doc.flkError.message}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 space-y-2">
                        <label className="block text-[11px] text-[#5B6B63]">
                          Корректировка поля ({doc.flkError.field}):
                        </label>
                        <input
                          type="text"
                          data-testid="drawer-flk-input"
                          value={editVal}
                          onChange={(e) => setEditVal(e.target.value)}
                          className="font-mono-num w-full rounded-[8px] border border-[#0F1713]/[0.13] bg-[#F0F5F2]/90 px-3 py-2 text-[12.5px] text-[#0F1713] outline-none focus:border-[#16A23A]/50"
                        />
                        <button
                          type="button"
                          data-testid="drawer-autofix-btn"
                          onClick={() => setEditVal(String(doc.flkError!.suggestedFixValue))}
                          className="inline-flex items-center gap-1.5 rounded-[7px] border border-[#16A23A]/25 bg-[#16A23A]/14 px-2.5 py-1 text-[11.5px] font-medium text-[#0F7A32] transition hover:bg-[#16A23A]/22"
                        >
                          <KlZap size={12} />
                          <span>Автофикс: {doc.flkError.suggestedFixLabel}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {dataMode === "demo" && dispatchStep > 0 && doc.status !== "delivered" && (
                    <div className="rounded-[12px] border border-[#0F1713]/[0.09] bg-white/65 p-3.5">
                      <div className="space-y-2">
                        {[
                          { s: 1, text: "Проверка ФЛК и подписание КриптоПро DSS (МЧД 003)" },
                          { s: 2, text: `Передача пакета в ${GIS_NAMES[doc.gisId]}` },
                          { s: 3, text: "Запись квитанции в регистр 1С" },
                        ].map((item) => {
                          const done = dispatchStep > item.s;
                          const curr = dispatchStep === item.s;
                          return (
                            <div key={item.s} className="flex items-center gap-2.5 text-[12px]">
                              {done ? (
                                <KlCircleCheck size={14} className="text-[#16A23A]" />
                              ) : curr ? (
                                <KlRefreshCw size={14} className="animate-spin text-[#0F7A32]" />
                              ) : (
                                <span className="h-3 w-3 rounded-full border border-[#0F1713]/[0.18]" />
                              )}
                              <span className={done || curr ? "text-[#0F1713]" : "text-[#7A8A82]"}>
                                {item.text}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {doc.status === "delivered" && (dataMode === "live" || doc.receiptUuid) && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={SPRINGS.snappy}
                      className="rounded-[14px] border border-[#16A23A]/25 bg-[#16A23A]/[0.07] p-3.5"
                    >
                      <div className="flex items-center gap-3.5">
                        <QrCodeSvg seed={qrPayload} size={96} />
                        <div className="min-w-0 flex-1">
                          <div className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#0F7A32]">
                            <KlShieldCheckTwoTone size={15} className="text-[#16A23A]" />
                            <span>
                              {dataMode === "live"
                                ? "ISO QR-код паспорта партии"
                                : "Квитанция записана в 1С"}
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center justify-between gap-2 rounded-[7px] border border-[#0F1713]/[0.11] bg-[#F0F5F2]/90 px-2.5 py-1.5 font-mono-num text-[11px] font-semibold text-[#0F1713]">
                            <span className="truncate">
                              {dataMode === "live" ? doc.docNumber : doc.receiptUuid}
                            </span>
                            <CopyBadge
                              value={dataMode === "live" ? qrPayload : doc.receiptUuid ?? ""}
                              iconOnly
                              title="Скопировать данные QR"
                            />
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[#5B6B63]">
                            <span className="inline-flex items-center gap-1.5">
                              <KlQrCode size={12} className="text-[#16A23A]" />
                              <span>
                                {dataMode === "live"
                                  ? "Сканируется камерой"
                                  : `Подписано УКЭП в ${doc.signedAt}`}
                              </span>
                            </span>
                            {singlePackage && (
                              <button
                                type="button"
                                onClick={() =>
                                  downloadTextFile(
                                    singlePackage.fileName,
                                    singlePackage.content,
                                    singlePackage.mime
                                  )
                                }
                                className="font-medium text-[#0F7A32] hover:underline"
                              >
                                Скачать {singlePackage.format.toUpperCase()}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </>
              )}
            </div>

            {doc.status !== "delivered" && (
              <div className="border-t border-[#0F1713]/[0.09] bg-[#0F1713]/[0.025] px-5 py-3.5">
                <button
                  type="button"
                  data-testid="drawer-submit-fix-btn"
                  disabled={dispatchStep > 0}
                  onClick={handleDispatch}
                  className="btn-agro-primary flex h-9 w-full items-center justify-center gap-2 rounded-[9px] text-[12.5px] font-medium text-white disabled:opacity-60"
                >
                  <KlShieldCheckTwoTone size={15} />
                  <span>
                    {dataMode === "live"
                      ? "Сохранить и перепроверить ФЛК"
                      : dispatchStep > 0
                      ? "Подписание УКЭП и отправка..."
                      : doc.status === "error"
                      ? "Исправить, подписать УКЭП и отправить"
                      : "Доотправить из очереди сейчас"}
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
