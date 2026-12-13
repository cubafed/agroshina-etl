import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpDown, Download, FileSpreadsheet } from "lucide-react";
import {
  KlCircleCheck,
  KlListFilter,
  KlSearch,
  KlShieldCheckTwoTone,
  KlTable,
  KlTriangleAlertFill,
  KlUpload,
  KlX,
  KlZap,
} from "@/components/icons";
import { CopyBadge } from "@/components/ui/CopyBadge";
import { GisAssetIcon } from "@/components/ui/GisAssetIcon";
import { downloadCsvTemplate } from "@/data/generators";
import { PAGE_VARIANTS, SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { DocStatus, GisId } from "@/types/etl";
import { DocumentGlassDrawer } from "./DocumentGlassDrawer";
import { RunsHistoryView } from "./RunsHistoryView";

const PAGE_SIZE = 20;

const GIS_SHORT: Record<GisId, string> = {
  zerno: "Зерно",
  semena: "Семена",
  zemlya: "ЕФИС",
  vetis: "ВетИС",
};

const STATUS_WEIGHT: Record<DocStatus, number> = {
  error: 0,
  queued: 1,
  delivered: 2,
};

type RegSort = "none" | "weight" | "status";

export function RegistryScreen() {
  const {
    profile,
    registryTab,
    setRegistryTab,
    docs,
    runsHistory,
    docFilterStatus,
    setDocFilterStatus,
    docFilterGis,
    setDocFilterGis,
    docFilterRunId,
    setDocFilterRunId,
    docSearch,
    setDocSearch,
    activeDrawerDocId,
    setActiveDrawerDocId,
    loadDemoCsv500,
    importCsvFile,
    bulkAutofixAndSend,
  } = useAgro();

  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isDragging, setIsDragging] = useState(false);
  const [compact, setCompact] = useState(false);
  const [sortBy, setSortBy] = useState<RegSort>("none");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [focusedIdx, setFocusedIdx] = useState<number>(-1);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    let list = docs.filter((d) => {
      if (profile !== "all" && d.profile !== profile) return false;
      if (docFilterStatus !== "all" && d.status !== docFilterStatus) return false;
      if (docFilterGis !== "all" && d.gisId !== docFilterGis) return false;
      if (docFilterRunId && d.runId !== docFilterRunId) return false;
      if (q) {
        const hay = `${d.docNumber} ${d.cultureOrProduct} ${d.vehiclePlate} ${d.fieldOrSite} ${d.receiptUuid ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy !== "none") {
      list = [...list].sort((a, b) => {
        const av = sortBy === "weight" ? a.weightKg : STATUS_WEIGHT[a.status];
        const bv = sortBy === "weight" ? b.weightKg : STATUS_WEIGHT[b.status];
        return sortDir === "asc" ? av - bv : bv - av;
      });
    }
    return list;
  }, [docs, profile, docFilterStatus, docFilterGis, docFilterRunId, docSearch, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredDocs.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageDocs = filteredDocs.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  // Keyboard J / K / Enter across Registry rows
  useEffect(() => {
    if (registryTab !== "docs" || activeDrawerDocId) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.metaKey || e.ctrlKey || e.altKey || pageDocs.length === 0) return;

      if (e.key.toLowerCase() === "j") {
        e.preventDefault();
        setFocusedIdx((i) => Math.min(pageDocs.length - 1, i + 1));
      } else if (e.key.toLowerCase() === "k") {
        e.preventDefault();
        setFocusedIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "Enter" && focusedIdx >= 0 && pageDocs[focusedIdx]) {
        e.preventDefault();
        setActiveDrawerDocId(pageDocs[focusedIdx].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [registryTab, activeDrawerDocId, pageDocs, focusedIdx, setActiveDrawerDocId]);

  const toggleSort = (field: RegSort) => {
    if (sortBy !== field) {
      setSortBy(field);
      setSortDir(field === "status" ? "asc" : "desc");
    } else if (sortDir === "desc") {
      setSortDir("asc");
    } else {
      setSortBy("none");
    }
  };

  const errorDocsInView = useMemo(
    () => filteredDocs.filter((d) => d.status === "error"),
    [filteredDocs]
  );

  const activeDoc = useMemo(
    () => docs.find((d) => d.id === activeDrawerDocId) ?? null,
    [docs, activeDrawerDocId]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      importCsvFile(file.name, String(reader.result ?? ""));
      setPage(1);
    };
    reader.readAsText(file, "utf-8");
  };

  const exportDocs = (items: typeof filteredDocs, format: "csv" | "json") => {
    if (items.length === 0) return;
    let blob: Blob;
    let ext: string;
    if (format === "json") {
      blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json;charset=utf-8;" });
      ext = "json";
    } else {
      const header = "doc_number;entity_type;gis;product;weight_display;vehicle_plate;status;receipt_uuid";
      const rows = items.map(
        (d) =>
          `${d.docNumber};${d.entityType};${d.gisId};${d.cultureOrProduct};${d.weightDisplay};${d.vehiclePlate};${d.status};${d.receiptUuid ?? ""}`
      );
      blob = new Blob(["\uFEFF" + [header, ...rows].join("\n")], {
        type: "text/csv;charset=utf-8;",
      });
      ext = "csv";
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `agroshina_registry_${items.length}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const padY = compact ? "py-1.5" : "py-2.5";

  return (
    <motion.div
      variants={PAGE_VARIANTS}
      initial="initial"
      animate="animate"
      exit="exit"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        handleFile(e.dataTransfer.files?.[0]);
      }}
      className="relative space-y-4 pb-16"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      <AnimatePresence>
        {isDragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="liquid-glass-drawer fixed inset-4 z-50 flex flex-col items-center justify-center rounded-[20px] border-2 border-dashed border-[#16A23A]/60"
          >
            <KlUpload size={38} className="text-[#16A23A]" />
            <p className="mt-3 font-display text-[18px] font-semibold text-[#0F1713]">
              Отпустите CSV-файл выгрузки 1С
            </p>
            <p className="mt-1 text-[12.5px] text-[#5B6B63]">
              Строки пройдут проверку ФЛК и распределятся по целевым ФГИС
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="font-display text-[20px] font-semibold text-[#0F1713]">
            Реестр и Карантин
          </h1>
          <span className="rounded-[6px] bg-[#0F1713]/[0.055] px-2 py-0.5 font-mono-num text-[11.5px] text-[#5B6B63]">
            {filteredDocs.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportDocs(filteredDocs, "json")}
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[#0F1713]/[0.10] bg-white/70 px-2.5 text-[12px] font-medium text-[#28362F] transition hover:border-[#0F1713]/[0.20] hover:text-[#0F1713]"
            title="Экспорт текущей выборки в JSON"
          >
            <Download className="h-3.5 w-3.5 text-[#5B6B63]" />
            <span>JSON</span>
          </button>

          <button
            type="button"
            onClick={downloadCsvTemplate}
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[#0F1713]/[0.10] bg-white/70 px-3 text-[12px] font-medium text-[#28362F] transition hover:border-[#0F1713]/[0.20] hover:text-[#0F1713]"
          >
            <Download className="h-3.5 w-3.5 text-[#5B6B63]" />
            <span>Шаблон CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              loadDemoCsv500();
              setPage(1);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[#0F1713]/[0.10] bg-white/70 px-3 text-[12px] font-medium text-[#28362F] transition hover:border-[#16A23A]/40 hover:text-[#015421]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#16A23A]" />
            <span>Пакет 1С (500 строк)</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-agro-primary inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3.5 text-[12px] font-medium text-white"
          >
            <KlUpload size={13} />
            <span>Импорт CSV</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <section className="dark-surface rounded-[14px] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex rounded-[9px] border border-[#0F1713]/[0.09] bg-[#F0F5F2]/90 p-0.5">
            <button
              type="button"
              onClick={() => setRegistryTab("docs")}
              className={`relative inline-flex items-center gap-1.5 rounded-[7px] px-3 py-1 text-[12px] font-medium transition ${
                registryTab === "docs" ? "text-[#0F1713]" : "text-[#5B6B63]"
              }`}
            >
              {registryTab === "docs" && (
                <motion.span
                  layoutId="reg-dark-tab"
                  transition={SPRINGS.snappy}
                  className="dark-pill-active absolute inset-0 -z-10 rounded-[7px]"
                />
              )}
              <KlTable size={13} />
              <span>Документы</span>
              <span className="font-mono-num text-[10.5px] text-[#5B6B63]">{filteredDocs.length}</span>
            </button>

            <button
              type="button"
              onClick={() => setRegistryTab("runs")}
              className={`relative inline-flex items-center gap-1.5 rounded-[7px] px-3 py-1 text-[12px] font-medium transition ${
                registryTab === "runs" ? "text-[#0F1713]" : "text-[#5B6B63]"
              }`}
            >
              {registryTab === "runs" && (
                <motion.span
                  layoutId="reg-dark-tab"
                  transition={SPRINGS.snappy}
                  className="dark-pill-active absolute inset-0 -z-10 rounded-[7px]"
                />
              )}
              <span>История пакетов</span>
              <span className="font-mono-num text-[10.5px] text-[#5B6B63]">{runsHistory.length}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {registryTab === "docs" && errorDocsInView.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds(new Set(errorDocsInView.map((d) => d.id)))}
                className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-red-400/25 bg-red-500/10 px-3 text-[11.5px] font-medium text-red-600 transition hover:bg-red-500/18"
              >
                <KlZap size={12} />
                <span>Выбрать весь Карантин ФЛК ({errorDocsInView.length})</span>
              </button>
            )}

            {registryTab === "docs" && (
              <div className="inline-flex rounded-[7px] border border-[#0F1713]/[0.09] bg-[#F0F5F2]/90 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setCompact(false)}
                  className={`rounded-[5px] px-2 py-1 font-medium transition ${
                    !compact ? "bg-white shadow-xs text-[#0F1713]" : "text-[#5B6B63]"
                  }`}
                >
                  Стандарт
                </button>
                <button
                  type="button"
                  onClick={() => setCompact(true)}
                  className={`rounded-[5px] px-2 py-1 font-medium transition ${
                    compact ? "bg-white shadow-xs text-[#0F1713]" : "text-[#5B6B63]"
                  }`}
                >
                  Компакт
                </button>
              </div>
            )}
          </div>
        </div>

        {registryTab === "docs" && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[#0F1713]/[0.07] pt-2.5">
            <div className="relative w-[240px]">
              <KlSearch
                size={13}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#7A8A82]"
              />
              <input
                type="text"
                value={docSearch}
                onChange={(e) => {
                  setDocSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Номер, культура, ТС, UUID..."
                className="h-8 w-full rounded-[8px] border border-[#0F1713]/[0.10] bg-[#F0F5F2]/90 pl-8 pr-2.5 text-[12px] text-[#0F1713] placeholder-[#86968E] outline-none focus:border-[#16A23A]/50"
              />
            </div>

            <div className="inline-flex rounded-[8px] border border-[#0F1713]/[0.09] bg-[#F0F5F2]/90 p-0.5">
              {(
                [
                  { id: "all", label: "Все" },
                  { id: "delivered", label: "Доставлено" },
                  { id: "queued", label: "Outbox" },
                  { id: "error", label: "Карантин ФЛК" },
                ] as { id: DocStatus | "all"; label: string }[]
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    setDocFilterStatus(st.id);
                    setPage(1);
                  }}
                  className={`rounded-[6px] px-2.5 py-1 text-[11.5px] font-medium transition ${
                    docFilterStatus === st.id
                      ? "bg-white shadow-xs text-[#0F1713]"
                      : "text-[#5B6B63] hover:text-[#0F1713]"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1.5">
              <KlListFilter size={13} className="text-[#7A8A82]" />
              <select
                aria-label="Фильтр по ГИС"
                value={docFilterGis}
                onChange={(e) => {
                  setDocFilterGis(e.target.value as GisId | "all");
                  setPage(1);
                }}
                className="h-8 rounded-[8px] border border-[#0F1713]/[0.10] bg-[#F0F5F2]/90 px-2.5 text-[11.5px] text-[#0F1713] outline-none"
              >
                <option value="all">Все ФГИС</option>
                <option value="zerno">ФГИС «Зерно»</option>
                <option value="semena">ФГИС «Семеноводство»</option>
                <option value="zemlya">ЕФИС ЗСН (Земля)</option>
                <option value="vetis">ФГИС «ВетИС»</option>
              </select>
            </div>

            {docFilterRunId && (
              <span className="inline-flex items-center gap-1 rounded-[7px] border border-[#16A23A]/25 bg-[#16A23A]/14 px-2 py-1 font-mono-num text-[11px] text-[#0F7A32]">
                Пакет: {docFilterRunId}
                <button type="button" onClick={() => setDocFilterRunId(null)}>
                  <KlX size={11} />
                </button>
              </span>
            )}
          </div>
        )}
      </section>

      {registryTab === "runs" ? (
        <RunsHistoryView />
      ) : (
        <section className="dark-surface overflow-hidden rounded-[14px]">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="h-[36px] border-b border-[#0F1713]/[0.08] bg-[#0F1713]/[0.02] text-[11px] font-medium uppercase tracking-wider text-[#5B6B63]">
                  <th className="w-10 px-3.5">
                    <input
                      type="checkbox"
                      aria-label="Выбрать страницу"
                      checked={pageDocs.length > 0 && pageDocs.every((d) => selectedIds.has(d.id))}
                      onChange={(e) =>
                        setSelectedIds(e.target.checked ? new Set(pageDocs.map((d) => d.id)) : new Set())
                      }
                      className="h-3.5 w-3.5 accent-[#16A23A]"
                    />
                  </th>
                  <th className="whitespace-nowrap px-3">Документ и ГИС</th>
                  <th className="whitespace-nowrap px-3">Культура / Продукция</th>
                  <th className="whitespace-nowrap px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("weight")}
                      className={`inline-flex items-center gap-1 uppercase transition hover:text-[#0F1713] ${
                        sortBy === "weight" ? "text-[#0F7A32]" : ""
                      }`}
                    >
                      <span>Масса и ТС</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="whitespace-nowrap px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("status")}
                      className={`inline-flex items-center gap-1 uppercase transition hover:text-[#0F1713] ${
                        sortBy === "status" ? "text-[#0F7A32]" : ""
                      }`}
                    >
                      <span>Статус и ФЛК</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="whitespace-nowrap px-4 text-right">Квитанция Write-Back</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F1713]/[0.07] text-[13px]">
                {pageDocs.map((doc, idx) => {
                  const checked = selectedIds.has(doc.id);
                  const focused = idx === focusedIdx;
                  return (
                    <tr
                      key={doc.id}
                      onClick={() => {
                        setFocusedIdx(idx);
                        setActiveDrawerDocId(doc.id);
                      }}
                      className={`cursor-pointer transition-colors ${
                        checked
                          ? "bg-[#16A23A]/[0.09]"
                          : focused
                          ? "bg-[#0F1713]/[0.045] ring-1 ring-inset ring-[#16A23A]/30"
                          : doc.status === "error"
                          ? "bg-red-500/[0.03] hover:bg-red-500/[0.07]"
                          : "hover:bg-[#16A23A]/[0.045]"
                      }`}
                    >
                      <td className={`px-3.5 ${padY}`} onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelect(doc.id)}
                          aria-label={`Выбрать ${doc.docNumber}`}
                          className="h-3.5 w-3.5 accent-[#16A23A]"
                        />
                      </td>

                      <td className={`whitespace-nowrap px-3 ${padY}`}>
                        <div className="flex items-center gap-2">
                          <GisAssetIcon id={doc.gisId} size={20} className="rounded-[5px]" />
                          <div>
                            <div className="flex items-center gap-1">
                              <span className="font-mono-num text-[12px] font-medium text-[#0F1713]">
                                {doc.docNumber}
                              </span>
                              <CopyBadge value={doc.docNumber} iconOnly title="Скопировать номер" />
                            </div>
                            <div className="text-[11px] text-[#7A8A82]">
                              {GIS_SHORT[doc.gisId]} · {doc.entityType} · {doc.createdAt}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className={`px-3 ${padY}`}>
                        <div className="font-medium text-[#0F1713]">{doc.cultureOrProduct}</div>
                        <div className="mt-0.5 max-w-[230px] truncate text-[11px] text-[#5B6B63]">
                          {doc.fieldOrSite}
                        </div>
                      </td>

                      <td className={`whitespace-nowrap px-3 ${padY}`}>
                        <div className="font-mono-num text-[12px] font-medium text-[#0F1713]">
                          {doc.weightDisplay}
                        </div>
                        <div className="mt-0.5 font-mono-num text-[11px] text-[#7A8A82]">
                          ТС: {doc.vehiclePlate}
                        </div>
                      </td>

                      <td className={`px-3 ${padY}`}>
                        {doc.status === "delivered" ? (
                          <span className="inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[#16A23A]/22 bg-[#16A23A]/12 px-2 text-[11px] font-medium text-[#0F7A32]">
                            <KlCircleCheck size={11} className="text-[#16A23A]" />
                            Доставлено
                          </span>
                        ) : doc.status === "queued" ? (
                          <span className="inline-flex h-[22px] items-center whitespace-nowrap rounded-[6px] border border-amber-400/25 bg-amber-500/12 px-2 text-[11px] font-medium text-amber-700">
                            Outbox
                          </span>
                        ) : (
                          <div>
                            <span className="inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-[6px] border border-red-400/25 bg-red-500/14 px-2 font-mono-num text-[11px] font-medium text-red-600">
                              <KlTriangleAlertFill size={10} />
                              {doc.flkError?.code ?? "ФЛК"}
                            </span>
                            <div className="mt-0.5 max-w-[220px] truncate text-[10.5px] text-red-600/85">
                              {doc.flkError?.message}
                            </div>
                          </div>
                        )}
                      </td>

                      <td className={`whitespace-nowrap px-4 text-right ${padY}`}>
                        {doc.receiptUuid ? (
                          <div className="inline-flex items-center justify-end gap-1">
                            <span className="font-mono-num text-[11px] text-[#0F7A32]">
                              {doc.receiptUuid}
                            </span>
                            <CopyBadge value={doc.receiptUuid} iconOnly title="Скопировать UUID" />
                          </div>
                        ) : (
                          <span className="rounded-[6px] border border-[#0F1713]/[0.09] bg-white/70 px-2 py-1 text-[11px] text-[#28362F]">
                            Инспектор →
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-[#0F1713]/[0.08] bg-[#0F1713]/[0.02] px-4 py-2.5 text-[11.5px] text-[#5B6B63]">
            <span>
              Показано <strong className="font-mono-num text-[#0F1713]">{pageDocs.length}</strong> из{" "}
              <strong className="font-mono-num text-[#0F1713]">{filteredDocs.length}</strong>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-[7px] border border-[#0F1713]/[0.10] bg-white/70 px-2.5 py-1 text-[#0F1713] disabled:opacity-35"
              >
                Назад
              </button>
              <span className="font-mono-num px-2 text-[#0F1713]">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-[7px] border border-[#0F1713]/[0.10] bg-white/70 px-2.5 py-1 text-[#0F1713] disabled:opacity-35"
              >
                Далее
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Floating Dark Liquid Glass Bulk Action Bar */}
      {createPortal(
        <AnimatePresence>
          {selectedIds.size > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
              transition={SPRINGS.snappy}
              className="liquid-glass-drawer fixed bottom-12 left-1/2 z-30 flex -translate-x-1/2 flex-wrap items-center gap-3 rounded-[14px] px-4 py-2.5"
            >
              <span className="font-mono-num text-[12px] font-semibold text-[#0F1713]">
                Выбрано: {selectedIds.size}
              </span>

              <button
                type="button"
                onClick={() => {
                  bulkAutofixAndSend(Array.from(selectedIds));
                  setSelectedIds(new Set());
                }}
                className="btn-agro-primary inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3 text-[12px] font-medium text-white"
              >
                <KlShieldCheckTwoTone size={14} />
                <span>Автофикс + Подписать УКЭП (DSS)</span>
              </button>

              <button
                type="button"
                onClick={() => exportDocs(docs.filter((d) => selectedIds.has(d.id)), "csv")}
                className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[#0F1713]/[0.11] bg-[#0F1713]/[0.035] px-3 text-[12px] font-medium text-[#0F1713] transition hover:bg-[#0F1713]/[0.06]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Экспорт CSV</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="rounded-md p-1 text-[#5B6B63] hover:bg-[#0F1713]/[0.06] hover:text-[#0F1713]"
                title="Снять выделение"
              >
                <KlX size={14} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      <DocumentGlassDrawer
        doc={activeDoc}
        filteredDocs={filteredDocs}
        onClose={() => setActiveDrawerDocId(null)}
        onSelectDoc={(id) => setActiveDrawerDocId(id)}
      />
    </motion.div>
  );
}
