import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Check, ChevronLeft, Download, SlidersHorizontal, Wrench } from "lucide-react";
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
import { OFFICIAL_NSI_DICTIONARIES } from "@/data/seedData";
import { downloadTextFile, generateSingleDocPackage } from "@/lib/exportPackages";
import { normalizeRfPlate, validateInnRF } from "@/lib/realEtlEngine";
import { SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { DocFieldPatch, DocFlkViolation, DocRecord, FlkEditableField } from "@/types/etl";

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

const FIELD_META: Record<
  FlkEditableField,
  { label: string; placeholder: string; inputType: "text" | "date" }
> = {
  vehiclePlate: {
    label: "Госномер ТС (ГОСТ Р 50577)",
    placeholder: "Например: А774МР23",
    inputType: "text",
  },
  moistureOrTemp: {
    label: "Влажность (%) / Температура (°C)",
    placeholder: "Например: 13.4 или 4.0",
    inputType: "text",
  },
  weightKg: {
    label: "Масса нетто (кг)",
    placeholder: "Например: 38500",
    inputType: "text",
  },
  cultureOrProduct: {
    label: "Культура / продукция",
    placeholder: "Наименование по справочнику",
    inputType: "text",
  },
  fieldOrSite: {
    label: "Поле (кадастр) / Площадка «Цербер»",
    placeholder: "23:15:0401001:48 или RU-23-884120",
    inputType: "text",
  },
  receiverInn: {
    label: "ИНН получателя (10 или 12 цифр)",
    placeholder: "Например: 2310094820",
    inputType: "text",
  },
  docDate: {
    label: "Дата документа (ГГГГ-ММ-ДД)",
    placeholder: "2026-12-14",
    inputType: "date",
  },
  tareExpiry: {
    label: "Срок годности тары / декларации",
    placeholder: "2027-06-01",
    inputType: "date",
  },
  quarantineUntil: {
    label: "Дата снятия каренции",
    placeholder: "2026-12-14",
    inputType: "date",
  },
};

function getFieldValue(doc: DocRecord, field: FlkEditableField): string {
  const raw = doc.rawSource;
  switch (field) {
    case "vehiclePlate":
      return String(raw?.vehiclePlate ?? doc.vehiclePlate ?? "");
    case "moistureOrTemp":
      return String(raw?.moistureOrTemp ?? doc.moistureOrTemp ?? "");
    case "weightKg":
      return String(raw?.weightKg ?? doc.weightKg ?? "");
    case "cultureOrProduct":
      return String(raw?.cultureOrProduct ?? doc.cultureOrProduct ?? "");
    case "fieldOrSite":
      return String(raw?.fieldOrSite ?? doc.fieldOrSite ?? "");
    case "receiverInn":
      return String(raw?.receiverInn ?? doc.receiverInn ?? "");
    case "docDate": {
      const val = String(raw?.docDate ?? doc.docDate ?? "");
      return val.length >= 10 ? val.slice(0, 10) : val;
    }
    case "tareExpiry": {
      const val = String(raw?.tareExpiry ?? doc.tareExpiry ?? "");
      return val.length >= 10 ? val.slice(0, 10) : val;
    }
    case "quarantineUntil": {
      const val = String(raw?.quarantineUntil ?? doc.quarantineUntil ?? "");
      return val.length >= 10 ? val.slice(0, 10) : val;
    }
  }
}

export function DocumentGlassDrawer({
  doc,
  filteredDocs,
  onClose,
  onSelectDoc,
}: DocumentGlassDrawerProps) {
  const {
    dataMode,
    liveOrgProfile,
    updateDocFieldAndSend,
    applyDocSafeAutofixes,
    enableMappingRule,
    mapNsiForDoc,
  } = useAgro();

  const [viewMode, setViewMode] = useState<"visual" | "raw">("visual");
  const [fieldDrafts, setFieldDrafts] = useState<Partial<Record<FlkEditableField, string>>>({});
  const [nsiSelection, setNsiSelection] = useState<Record<string, { code: string; label: string }>>({});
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

  const violations: DocFlkViolation[] = useMemo(() => {
    if (!doc) return [];
    if (doc.flkViolations && doc.flkViolations.length > 0) return doc.flkViolations;
    if (doc.flkError) return [doc.flkError];
    return [];
  }, [doc]);

  const safeAutoViolations = useMemo(
    () =>
      violations.filter(
        (v) =>
          (v.fixKind === "safe_auto" || v.autoFixable === true) &&
          v.suggestedFixValue !== undefined
      ),
    [violations]
  );

  const manualViolations = useMemo(
    () =>
      violations.filter((v) => {
        const kind = v.fixKind ?? (dataMode === "demo" ? "safe_auto" : "manual_input");
        return kind === "manual_input" || (dataMode === "demo" && kind === "safe_auto");
      }),
    [violations, dataMode]
  );

  useEffect(() => {
    clearTimers();
    if (!doc) return;
    setDispatchStep(0);
    setSelectedStageIdx(doc.status === "error" ? 2 : doc.status === "queued" ? 4 : 5);

    const nextDrafts: Partial<Record<FlkEditableField, string>> = {};
    const nextNsi: Record<string, { code: string; label: string }> = {};
    const vList =
      doc.flkViolations && doc.flkViolations.length > 0
        ? doc.flkViolations
        : doc.flkError
        ? [doc.flkError]
        : [];

    for (const v of vList) {
      if (nextDrafts[v.field] === undefined) {
        nextDrafts[v.field] = getFieldValue(doc, v.field);
      }
      if (v.fixKind === "nsi_map" && v.nsiSuggestion) {
        const opts = OFFICIAL_NSI_DICTIONARIES[v.nsiSuggestion.dictionaryGroup] ?? [];
        const initCode = v.nsiSuggestion.code || opts[0]?.code || "";
        const matchedOpt = opts.find((o) => o.code === initCode) ?? opts[0];
        nextNsi[v.code] = {
          code: matchedOpt?.code ?? initCode,
          label: matchedOpt?.label ?? v.nsiSuggestion.label,
        };
      }
    }
    setFieldDrafts(nextDrafts);
    setNsiSelection(nextNsi);
    return () => clearTimers();
  }, [doc]);

  useEffect(() => {
    if (!doc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === "ArrowLeft" && prevDoc) onSelectDoc(prevDoc.id);
      if (e.key === "ArrowRight" && nextDoc) onSelectDoc(nextDoc.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doc, prevDoc, nextDoc, onClose, onSelectDoc]);

  const buildPatch = (): DocFieldPatch => {
    const patch: DocFieldPatch = {};
    const editableFields = Array.from(
      new Set(
        violations
          .filter((v) => v.fixKind !== "enable_rule" && v.fixKind !== "nsi_map")
          .map((v) => v.field)
      )
    );

    for (const f of editableFields) {
      const rawVal = fieldDrafts[f];
      if (rawVal === undefined) continue;
      if (f === "moistureOrTemp" || f === "weightKg") {
        const trimmed = rawVal.replace(",", ".").trim();
        const parsedNum = trimmed === "" ? 0 : Number(trimmed);
        patch[f] = Number.isFinite(parsedNum) ? parsedNum : 0;
      } else {
        patch[f] = rawVal.trim();
      }
    }
    return patch;
  };

  const handleDispatch = () => {
    if (!doc || dispatchStep > 0) return;
    const patch = buildPatch();

    if (dataMode === "live") {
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

  const renderInlineValidation = (field: FlkEditableField, val: string) => {
    const trimmed = val.trim();
    if (!trimmed) return null;
    if (field === "receiverInn") {
      const check = validateInnRF(trimmed);
      return (
        <div
          className={`mt-1 text-[11px] font-medium ${
            check.valid ? "text-[#0D7A32]" : "text-[#B42318]"
          }`}
        >
          {check.valid
            ? "Контрольная сумма ИНН ФНС верна"
            : check.reason ?? "Неверная контрольная сумма ИНН"}
        </div>
      );
    }
    if (field === "vehiclePlate") {
      const check = normalizeRfPlate(trimmed);
      return (
        <div
          className={`mt-1 text-[11px] font-medium ${
            check.valid ? "text-[#0D7A32]" : "text-[#B42318]"
          }`}
        >
          {check.valid
            ? `Соответствует ГОСТ Р 50577 → ${check.normalized}`
            : "Не соответствует ГОСТ Р 50577 (ожидается формат А123ВС23)"}
        </div>
      );
    }
    return null;
  };

  let firstManualInputAssigned = false;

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
            className="liquid-glass-drawer fixed bottom-3 right-3 top-3 z-50 flex w-[500px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-[18px]"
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
                    ? doc.receiptUuid
                      ? "Валиден · Write-Back"
                      : "Валиден (готов)"
                    : "Доставлено"
                  : doc.status === "queued"
                  ? "В очереди"
                  : `Карантин ФЛК (${violations.length})`}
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
                  {/* В Live-режиме — сводка детерминированной проверки ФЛК и НСИ */}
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
                            : `${violations.length} наруш.`}
                        </span>
                      </div>

                      <div className="space-y-1.5 text-[11.5px]">
                        <div className="flex items-center justify-between rounded-[7px] bg-[#F0F5F2]/90 px-2.5 py-1.5">
                          <span className="text-[#5B6B63]">Сопоставление НСИ:</span>
                          <span className="font-mono-num font-medium text-[#0F1713]">
                            {doc.canonicalCode
                              ? `${doc.canonicalCode} · ${doc.canonicalLabel ?? ""}`
                              : "Не найдено в словаре"}
                          </span>
                        </div>
                        {doc.receiverInn && (
                          <div className="flex items-center justify-between rounded-[7px] bg-[#F0F5F2]/90 px-2.5 py-1.5">
                            <span className="text-[#5B6B63]">ИНН получателя:</span>
                            <span className="font-mono-num font-medium text-[#0F1713]">{doc.receiverInn}</span>
                          </div>
                        )}
                        {doc.docDate && (
                          <div className="flex items-center justify-between rounded-[7px] bg-[#F0F5F2]/90 px-2.5 py-1.5">
                            <span className="text-[#5B6B63]">Дата документа:</span>
                            <span className="font-mono-num font-medium text-[#0F1713]">
                              {doc.docDate.slice(0, 10)}
                            </span>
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

                  {/* Атрибуты документа */}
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
                      {doc.tareExpiry && (
                        <div>
                          <dt className="text-[11px] text-[#5B6B63]">Срок тары</dt>
                          <dd className="mt-0.5 font-mono-num text-[#0F1713]">{doc.tareExpiry}</dd>
                        </div>
                      )}
                      {doc.quarantineUntil && (
                        <div>
                          <dt className="text-[11px] text-[#5B6B63]">Каренция до</dt>
                          <dd className="mt-0.5 font-mono-num text-[#0F1713]">{doc.quarantineUntil}</dd>
                        </div>
                      )}
                    </dl>
                  </div>

                  {/* Честный мульти-редактор всех нарушений ФЛК */}
                  {doc.status === "error" && violations.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#B42318]">
                          Разбор нарушений ФЛК ({violations.length})
                        </span>
                        {dataMode === "live" && safeAutoViolations.length > 0 && (
                          <button
                            type="button"
                            data-testid="drawer-apply-all-safe-btn"
                            onClick={() => applyDocSafeAutofixes(doc.id)}
                            className="inline-flex items-center gap-1 rounded-[7px] border border-[#16A23A]/30 bg-[#16A23A]/14 px-2.5 py-1 text-[11px] font-medium text-[#0F7A32] transition hover:bg-[#16A23A]/22"
                          >
                            <KlZap size={12} />
                            <span>Применить все безопасные ({safeAutoViolations.length})</span>
                          </button>
                        )}
                      </div>

                      {violations.map((v, idx) => {
                        const kind =
                          v.fixKind ??
                          (dataMode === "demo" && v.suggestedFixValue !== undefined
                            ? "safe_auto"
                            : "manual_input");
                        const meta = FIELD_META[v.field];

                        // 1. Включение отключённого правила маппинга
                        if (kind === "enable_rule" && v.ruleId) {
                          return (
                            <div
                              key={`${v.code}-${v.field}-${idx}`}
                              className="rounded-[12px] border border-[#2563EB]/25 bg-[#2563EB]/[0.06] p-3.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-start gap-2">
                                  <SlidersHorizontal className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />
                                  <div>
                                    <div className="font-mono-num text-[11.5px] font-semibold text-[#1D4ED8]">
                                      {v.code} · Отключено правило маппинга
                                    </div>
                                    <p className="mt-1 text-[12px] leading-relaxed text-[#28362F]">
                                      {v.message}
                                    </p>
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                data-testid={`drawer-enable-rule-${v.ruleId}`}
                                onClick={() => enableMappingRule(v.ruleId!)}
                                className="mt-2.5 inline-flex items-center gap-1.5 rounded-[7px] border border-[#16A23A]/30 bg-[#16A23A]/14 px-2.5 py-1.5 text-[11.5px] font-medium text-[#0F7A32] transition hover:bg-[#16A23A]/22"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>{v.suggestedFixLabel ?? "Включить правило в «Схемы и НСИ»"}</span>
                              </button>
                            </div>
                          );
                        }

                        // 2. Привязка НСИ прямо из инспектора (без затирания исходного наименования 1С!)
                        if (kind === "nsi_map" && v.nsiSuggestion) {
                          const opts =
                            OFFICIAL_NSI_DICTIONARIES[v.nsiSuggestion.dictionaryGroup] ?? [];
                          const chosen = nsiSelection[v.code] ?? {
                            code: opts[0]?.code ?? "",
                            label: opts[0]?.label ?? "",
                          };
                          return (
                            <div
                              key={`${v.code}-${v.field}-${idx}`}
                              className="rounded-[12px] border border-amber-400/35 bg-amber-500/[0.07] p-3.5"
                            >
                              <div className="flex items-start gap-2">
                                <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-mono-num text-[11.5px] font-semibold text-amber-700">
                                      {v.code} · Справочник НСИ
                                    </span>
                                    {v.nsiSuggestion.confidence > 0 && (
                                      <span className="font-mono-num text-[10.5px] text-[#5B6B63]">
                                        совпадение {v.nsiSuggestion.confidence}%
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-1 text-[12px] leading-relaxed text-[#28362F]">
                                    {v.message}
                                  </p>
                                  {v.manualHint && (
                                    <p className="mt-1 text-[11px] text-[#5B6B63]">{v.manualHint}</p>
                                  )}
                                </div>
                              </div>

                              <div className="mt-2.5 flex min-w-0 flex-col gap-2 sm:flex-row">
                                <select
                                  data-testid="drawer-nsi-select"
                                  value={chosen.code}
                                  onChange={(e) => {
                                    const found = opts.find((o) => o.code === e.target.value);
                                    if (found) {
                                      setNsiSelection((prev) => ({
                                        ...prev,
                                        [v.code]: { code: found.code, label: found.label },
                                      }));
                                    }
                                  }}
                                  className="min-w-0 w-full flex-1 truncate rounded-[8px] border border-[#0F1713]/[0.13] bg-[#F0F5F2]/90 px-2.5 py-1.5 text-[12px] text-[#0F1713] outline-none focus:border-[#16A23A]"
                                >
                                  {opts.map((o) => (
                                    <option key={o.code} value={o.code}>
                                      {o.code} — {o.label}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  data-testid="drawer-nsi-bind-btn"
                                  onClick={() => {
                                    if (chosen.code) {
                                      mapNsiForDoc(
                                        v.nsiSuggestion!.raw1cValue,
                                        v.nsiSuggestion!.gisId,
                                        chosen.code,
                                        chosen.label
                                      );
                                    }
                                  }}
                                  className="btn-agro-primary inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-[8px] px-3 text-[11.5px] font-medium text-white"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Привязать НСИ</span>
                                </button>
                              </div>
                            </div>
                          );
                        }

                        // 3. Детерминированный безопасный автофикс (в Live — мгновенно применяет без выдумок)
                        if (kind === "safe_auto" && dataMode === "live" && v.suggestedFixValue !== undefined) {
                          return (
                            <div
                              key={`${v.code}-${v.field}-${idx}`}
                              className="rounded-[12px] border border-[#16A23A]/30 bg-[#16A23A]/[0.07] p-3.5"
                            >
                              <div className="flex items-start gap-2">
                                <KlZap size={14} className="mt-0.5 shrink-0 text-[#0F7A32]" />
                                <div className="min-w-0 flex-1">
                                  <div className="font-mono-num text-[11.5px] font-semibold text-[#0F7A32]">
                                    {v.code} · Безопасный автофикс
                                  </div>
                                  <p className="mt-1 text-[12px] leading-relaxed text-[#28362F]">
                                    {v.message}
                                  </p>
                                  <button
                                    type="button"
                                    data-testid="drawer-autofix-btn"
                                    onClick={() => {
                                      const patch: DocFieldPatch = {};
                                      if (v.field === "moistureOrTemp" || v.field === "weightKg") {
                                        patch[v.field] = Number(v.suggestedFixValue);
                                      } else {
                                        patch[v.field] = String(v.suggestedFixValue);
                                      }
                                      updateDocFieldAndSend(doc.id, patch);
                                    }}
                                    className="mt-2.5 inline-flex items-center gap-1.5 rounded-[7px] border border-[#16A23A]/35 bg-[#16A23A]/16 px-2.5 py-1 text-[11.5px] font-medium text-[#0F7A32] transition hover:bg-[#16A23A]/24"
                                  >
                                    <KlZap size={12} />
                                    <span>Применить: {v.suggestedFixLabel ?? String(v.suggestedFixValue)}</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        }

                        // 4. Ручной ввод оператора (все 9 полей + живая проверка контрольной суммы/ГОСТ)
                        const isFirstManual = !firstManualInputAssigned;
                        firstManualInputAssigned = true;
                        const val = fieldDrafts[v.field] ?? "";
                        const fieldLabel =
                          v.field === "moistureOrTemp"
                            ? doc.gisId === "vetis"
                              ? "Температура (°C)"
                              : "Влажность зерна (%)"
                            : meta.label;

                        return (
                          <div
                            key={`${v.code}-${v.field}-${idx}`}
                            className="rounded-[12px] border border-red-400/25 bg-red-500/[0.07] p-3.5"
                          >
                            <div className="flex items-start gap-2.5">
                              <KlTriangleAlertFill size={15} className="mt-0.5 shrink-0 text-red-600" />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono-num text-[11.5px] font-semibold text-red-600">
                                    {v.code}
                                  </span>
                                  <span className="inline-flex items-center gap-1 rounded-[5px] bg-red-500/12 px-1.5 py-0.5 text-[10px] font-medium text-red-700">
                                    <Wrench className="h-2.5 w-2.5" />
                                    Требует ввода оператора
                                  </span>
                                </div>
                                <p className="mt-1 text-[12px] leading-relaxed text-red-800">
                                  {v.message}
                                </p>
                                {v.manualHint && (
                                  <p className="mt-1 text-[11px] leading-snug text-[#5B6B63]">
                                    {v.manualHint}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="mt-3">
                              <label className="mb-1 block text-[11px] font-medium text-[#5B6B63]">
                                {fieldLabel}
                              </label>
                              <input
                                type={meta.inputType}
                                data-testid={
                                  isFirstManual ? "drawer-flk-input" : `drawer-flk-input-${v.field}`
                                }
                                data-field={v.field}
                                value={val}
                                placeholder={meta.placeholder}
                                onChange={(e) =>
                                  setFieldDrafts((prev) => ({ ...prev, [v.field]: e.target.value }))
                                }
                                className="font-mono-num w-full rounded-[8px] border border-[#0F1713]/[0.13] bg-[#F0F5F2]/90 px-3 py-2 text-[12.5px] text-[#0F1713] outline-none focus:border-[#16A23A]/50"
                              />
                              {renderInlineValidation(v.field, val)}

                              {dataMode === "demo" && v.suggestedFixValue !== undefined && (
                                <button
                                  type="button"
                                  data-testid="drawer-autofix-btn"
                                  onClick={() =>
                                    setFieldDrafts((prev) => ({
                                      ...prev,
                                      [v.field]: String(v.suggestedFixValue),
                                    }))
                                  }
                                  className="mt-2 inline-flex items-center gap-1.5 rounded-[7px] border border-[#16A23A]/25 bg-[#16A23A]/14 px-2.5 py-1 text-[11.5px] font-medium text-[#0F7A32] transition hover:bg-[#16A23A]/22"
                                >
                                  <KlZap size={12} />
                                  <span>Подставить (демо): {v.suggestedFixLabel}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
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
                              {doc.receiptUuid
                                ? "Квитанция записана в 1С (Write-Back)"
                                : "ISO QR-код паспорта партии"}
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center justify-between gap-2 rounded-[7px] border border-[#0F1713]/[0.11] bg-[#F0F5F2]/90 px-2.5 py-1.5 font-mono-num text-[11px] font-semibold text-[#0F1713]">
                            <span className="truncate">
                              {doc.receiptUuid ?? doc.docNumber}
                            </span>
                            <CopyBadge
                              value={doc.receiptUuid ?? qrPayload}
                              iconOnly
                              title="Скопировать номер квитанции / QR"
                            />
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[#5B6B63]">
                            <span className="inline-flex items-center gap-1.5">
                              <KlQrCode size={12} className="text-[#16A23A]" />
                              <span>
                                {doc.receiptUuid && doc.signedAt
                                  ? `Подтверждено в ${doc.signedAt}`
                                  : "Сканируется камерой"}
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

            {doc.status !== "delivered" && (manualViolations.length > 0 || doc.status === "queued") && (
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
                      ? "Сохранить правки и перепроверить ФЛК"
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
