import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { ArrowUpDown, Download, FileCode2, FileSpreadsheet, FileText, MoreHorizontal, Upload } from "lucide-react";
import { KlSearch, KlShieldCheckTwoTone, KlUpload, KlX } from "@/components/icons";
import { CopyBadge } from "@/components/ui/CopyBadge";
import { GisAssetIcon } from "@/components/ui/GisAssetIcon";
import { LiveEmptyWorkspaceCard } from "@/components/ui/LiveEmptyWorkspaceCard";
import { downloadCsvTemplate } from "@/data/generators";
import { PAGE_VARIANTS, SPRINGS, TAP_SCALE, TRANSITIONS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { DocRecord, DocStatus, GisId } from "@/types/etl";
import { DocumentGlassDrawer } from "./DocumentGlassDrawer";
import { RunsHistoryView } from "./RunsHistoryView";

const PAGE_SIZE = 20;

const GIS_SHORT: Record<GisId, string> = {
  zerno: "Зерно",
  semena: "Семена",
  zemlya: "Земля",
  vetis: "ВетИС",
};

const STATUS_WEIGHT: Record<DocStatus, number> = {
  error: 0,
  queued: 1,
  delivered: 2,
};

type RegSort = "none" | "weight" | "status";

function hasSafeAutofix(doc: DocRecord): boolean {
  const list = doc.flkViolations && doc.flkViolations.length > 0
    ? doc.flkViolations
    : doc.flkError
    ? [doc.flkError]
    : [];
  return list.some(
    (v) =>
      (v.fixKind === "safe_auto" || v.autoFixable === true) &&
      v.suggestedFixValue !== undefined
  );
}

export function RegistryScreen() {
  const {
    dataMode,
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
    importCsvFile,
    importRealFile,
    pullFromODataEndpoint,
    pushWriteBackTo1C,
    exportPackage,
    downloadAgroRentgenReport,
    bulkAutofixAndSend,
  } = useAgro();

  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isDragging, setIsDragging] = useState(false);
  const [sortBy, setSortBy] = useState<RegSort>("none");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  // Сброс страницы и выделения при смене режима, профиля или фильтров (P1 #9, #10)
  useEffect(() => {
    setPage(1);
    setSelectedIds(new Set());
  }, [dataMode, profile, docFilterStatus, docFilterGis, docFilterRunId, docSearch]);

  const baseFilteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return docs.filter((d) => {
      if (profile !== "all" && d.profile !== profile) return false;
      if (docFilterGis !== "all" && d.gisId !== docFilterGis) return false;
      if (docFilterRunId && d.runId !== docFilterRunId) return false;
      if (q) {
        const hay = `${d.docNumber} ${d.cultureOrProduct} ${d.vehiclePlate} ${d.fieldOrSite} ${d.receiptUuid ?? ""} ${d.canonicalCode ?? ""} ${d.receiverInn ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [docs, profile, docFilterGis, docFilterRunId, docSearch]);

  const totalErrorCount = useMemo(
    () => baseFilteredDocs.filter((d) => d.status === "error").length,
    [baseFilteredDocs]
  );

  const filteredDocs = useMemo(() => {
    let list = baseFilteredDocs.filter((d) => {
      if (docFilterStatus !== "all" && d.status !== docFilterStatus) return false;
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
  }, [baseFilteredDocs, docFilterStatus, sortBy, sortDir]);

  // Отсекаем устаревшие selectedIds, если документы изменились
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const validIds = new Set(filteredDocs.map((d) => d.id));
      let changed = false;
      const next = new Set<string>();
      prev.forEach((id) => {
        if (validIds.has(id)) next.add(id);
        else changed = true;
      });
      return changed ? next : prev;
    });
  }, [filteredDocs]);

  const totalPages = Math.max(1, Math.ceil(filteredDocs.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageDocs = filteredDocs.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const errorDocsInView = useMemo(
    () => filteredDocs.filter((d) => d.status === "error"),
    [filteredDocs]
  );

  const safeAutoErrorDocs = useMemo(
    () => errorDocsInView.filter((d) => hasSafeAutofix(d)),
    [errorDocsInView]
  );

  const filteredDocIds = useMemo(() => filteredDocs.map((d) => d.id), [filteredDocs]);

  const activeDoc = useMemo(
    () => docs.find((d) => d.id === activeDrawerDocId) ?? null,
    [docs, activeDrawerDocId]
  );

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
    if (dataMode === "live") {
      void importRealFile(file).then(() => setPage(1));
      return;
    }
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
      const esc = (v: string | number | undefined | null) => {
        const s = String(v ?? "");
        return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const header = "doc_number;entity_type;gis;product;weight_display;vehicle_plate;status;receipt_uuid";
      const rows = items.map((d) =>
        [
          d.docNumber,
          d.entityType,
          d.gisId,
          d.cultureOrProduct,
          d.weightDisplay,
          d.vehiclePlate,
          d.status,
          d.receiptUuid ?? "",
        ]
          .map(esc)
          .join(";")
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
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const selectedArray = Array.from(selectedIds);

  if (dataMode === "live" && docs.length === 0) {
    return (
      <motion.div
        variants={PAGE_VARIANTS}
        initial="initial"
        animate="animate"
        exit="exit"
        className="space-y-4 pb-16"
      >
        <LiveEmptyWorkspaceCard />
      </motion.div>
    );
  }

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
        accept=".csv,.tsv,.txt,.json,text/csv,application/json"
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
            className="porcelain-elevated fixed inset-4 z-50 flex flex-col items-center justify-center rounded-[20px] border-2 border-dashed border-[#16A23A]/60"
          >
            <KlUpload size={38} className="text-[#16A23A]" />
            <p className="mt-3 font-display text-[18px] font-medium text-[#141A17]">
              Отпустите CSV / TSV / JSON-файл выгрузки 1С
            </p>
            <p className="mt-1 text-[13px] text-[#4F5B54]">
              Записи пройдут проверку ФЛК и распределятся по целевым ФГИС
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Единое светлое полотно Реестра */}
      <section className="porcelain-canvas overflow-hidden rounded-[18px]">
        {/* Верхняя панель вкладок и фильтров внутри полотна */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#141A17]/[0.075] px-5 py-3">
          <LayoutGroup id="registry-tabs">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setRegistryTab("docs")}
                className={`relative rounded-[8px] px-3 py-1.5 text-[12.5px] transition-colors ${
                  registryTab === "docs"
                    ? "font-medium text-[#141A17]"
                    : "text-[#4F5B54] hover:text-[#141A17]"
                }`}
              >
                {registryTab === "docs" && (
                  <motion.span
                    layoutId="reg-tab-pill"
                    transition={SPRINGS.snappy}
                    className="porcelain-nav-active absolute inset-0 rounded-[8px]"
                  />
                )}
                <span className="relative z-10">
                  Документы · <span className="font-mono-num">{filteredDocs.length}</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setRegistryTab("runs")}
                className={`relative rounded-[8px] px-3 py-1.5 text-[12.5px] transition-colors ${
                  registryTab === "runs"
                    ? "font-medium text-[#141A17]"
                    : "text-[#4F5B54] hover:text-[#141A17]"
                }`}
              >
                {registryTab === "runs" && (
                  <motion.span
                    layoutId="reg-tab-pill"
                    transition={SPRINGS.snappy}
                    className="porcelain-nav-active absolute inset-0 rounded-[8px]"
                  />
                )}
                <span className="relative z-10">
                  История загрузок · <span className="font-mono-num">{runsHistory.length}</span>
                </span>
              </button>
            </div>
          </LayoutGroup>

          <div className="flex flex-wrap items-center gap-2">
            {registryTab === "docs" && (
              <>
                <div className="relative">
                  <KlSearch
                    size={13}
                    className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#848F88]"
                  />
                  <input
                    type="text"
                    value={docSearch}
                    onChange={(e) => {
                      setDocSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Номер, культура, ИНН, ТС…"
                    className="h-8 w-[195px] rounded-[8px] border border-[#141A17]/[0.1] bg-white/80 pl-8 pr-2.5 text-[12.5px] text-[#141A17] outline-none placeholder:text-[#848F88] focus:border-[#16A23A]"
                  />
                </div>

                <select
                  value={docFilterStatus}
                  onChange={(e) => {
                    setDocFilterStatus(e.target.value as DocStatus | "all");
                    setPage(1);
                  }}
                  className="h-8 rounded-[8px] border border-[#141A17]/[0.1] bg-white/80 px-2.5 text-[12.5px] text-[#141A17] outline-none focus:border-[#16A23A]"
                >
                  <option value="all">Все статусы</option>
                  <option value="delivered">
                    {dataMode === "live" ? "Валидны (готовы)" : "Доставлены"}
                  </option>
                  {dataMode === "demo" && <option value="queued">В очереди</option>}
                  <option value="error">Карантин ФЛК ({totalErrorCount})</option>
                </select>

                <select
                  value={docFilterGis}
                  onChange={(e) => {
                    setDocFilterGis(e.target.value as GisId | "all");
                    setPage(1);
                  }}
                  className="h-8 rounded-[8px] border border-[#141A17]/[0.1] bg-white/80 px-2.5 text-[12.5px] text-[#141A17] outline-none focus:border-[#16A23A]"
                >
                  <option value="all">Все ФГИС</option>
                  <option value="zerno">ФГИС «Зерно»</option>
                  <option value="semena">ФГИС «Семеноводство»</option>
                  <option value="zemlya">ЕФИС ЗСН (Земля)</option>
                  <option value="vetis">ФГИС «ВетИС»</option>
                </select>
              </>
            )}

            {/* Кнопка «АгроРентген» — реальный отчёт качества данных HTML/PDF */}
            <motion.button
              type="button"
              whileTap={TAP_SCALE.compact}
              transition={SPRINGS.tactile}
              onClick={() => downloadAgroRentgenReport(filteredDocIds)}
              data-testid="registry-agrorentgen-btn"
              title="Скачать печатный отчёт аудита качества данных (HTML → PDF)"
              className="btn-agro-secondary inline-flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 text-[12px] font-medium"
            >
              <FileText className="h-3.5 w-3.5 text-[#0D7A32]" />
              <span className="hidden md:inline">АгроРентген</span>
            </motion.button>

            {/* Компактное меню операций импорта и экспорта пакетов ФГИС */}
            <div className="relative" ref={menuRef}>
              <motion.button
                type="button"
                whileTap={TAP_SCALE.compact}
                transition={SPRINGS.tactile}
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Импорт и экспорт пакетов ФГИС"
                data-testid="registry-export-menu-btn"
                className="btn-agro-secondary inline-flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 text-[12px] font-medium"
              >
                <Download className="h-3.5 w-3.5 text-[#4F5B54]" />
                <span className="hidden sm:inline">Пакеты ФГИС</span>
                <MoreHorizontal className="h-3.5 w-3.5 text-[#848F88]" />
              </motion.button>

              <AnimatePresence>
                {menuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={TRANSITIONS.dialogEnter}
                    className="porcelain-elevated absolute right-0 top-[38px] z-30 w-[260px] rounded-[12px] p-1.5"
                  >
                    {dataMode === "live" && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            void pullFromODataEndpoint();
                          }}
                          className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[12.5px] font-medium text-[#0D7A32] hover:bg-[#16A23A]/[0.08]"
                        >
                          <Upload className="h-3.5 w-3.5 text-[#0D7A32]" />
                          Забрать из 1С (OData GET)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            void pushWriteBackTo1C(undefined, filteredDocIds);
                          }}
                          className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[12.5px] font-medium text-[#0D7A32] hover:bg-[#16A23A]/[0.08]"
                        >
                          <Download className="h-3.5 w-3.5 text-[#0D7A32]" />
                          Write-Back в 1С (текущий фильтр)
                        </button>
                        <div className="my-1 border-t border-[#141A17]/[0.07]" />
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        fileInputRef.current?.click();
                      }}
                      className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[12.5px] text-[#141A17] hover:bg-[#141A17]/[0.045]"
                    >
                      <Upload className="h-3.5 w-3.5 text-[#4F5B54]" />
                      Загрузить файл CSV / JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        downloadCsvTemplate();
                      }}
                      className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[12.5px] text-[#141A17] hover:bg-[#141A17]/[0.045]"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-[#4F5B54]" />
                      Скачать шаблон CSV
                    </button>
                    <div className="my-1 border-t border-[#141A17]/[0.07]" />
                    <div className="px-2.5 py-1 text-[10.5px] font-medium uppercase tracking-wider text-[#848F88]">
                      Экспорт готовых пакетов ({filteredDocs.length})
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        downloadAgroRentgenReport(filteredDocIds);
                      }}
                      className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[12.5px] font-medium text-[#0D7A32] hover:bg-[#16A23A]/[0.08]"
                    >
                      <FileText className="h-3.5 w-3.5 text-[#0D7A32]" />
                      Отчёт «АгроРентген» (HTML/PDF)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        exportPackage("zerno_json", filteredDocIds);
                      }}
                      className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[12.5px] text-[#141A17] hover:bg-[#141A17]/[0.045]"
                    >
                      <FileCode2 className="h-3.5 w-3.5 text-[#0D7A32]" />
                      ФГИС «Зерно» — СДИЗ JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        exportPackage("zerno_xml", filteredDocIds);
                      }}
                      className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[12.5px] text-[#141A17] hover:bg-[#141A17]/[0.045]"
                    >
                      <FileCode2 className="h-3.5 w-3.5 text-[#0D7A32]" />
                      ФГИС «Зерно» — СДИЗ XML
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        exportPackage("vetis_soap", filteredDocIds);
                      }}
                      className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[12.5px] text-[#141A17] hover:bg-[#141A17]/[0.045]"
                    >
                      <FileCode2 className="h-3.5 w-3.5 text-[#0D7A32]" />
                      ВетИС — SOAP XML эВСД
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        if (dataMode === "live") exportPackage("clean_csv", filteredDocIds);
                        else exportDocs(filteredDocs, "csv");
                      }}
                      className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[12.5px] text-[#141A17] hover:bg-[#141A17]/[0.045]"
                    >
                      <Download className="h-3.5 w-3.5 text-[#4F5B54]" />
                      Очищенный реестр CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        exportDocs(filteredDocs, "json");
                      }}
                      className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[12.5px] text-[#141A17] hover:bg-[#141A17]/[0.045]"
                    >
                      <Download className="h-3.5 w-3.5 text-[#4F5B54]" />
                      Таблица JSON
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Активный фильтр пакета + честная сводка карантина (автоисправимо vs ручной разбор) */}
        {registryTab === "docs" && (docFilterRunId || errorDocsInView.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#141A17]/[0.065] bg-[#141A17]/[0.018] px-5 py-2 text-[12px]">
            <div className="flex flex-wrap items-center gap-2.5">
              {docFilterRunId && (
                <span className="inline-flex items-center gap-1.5 rounded-[6px] bg-white px-2 py-0.5 text-[#141A17] ring-1 ring-[#141A17]/[0.08]">
                  Пакет: <span className="font-mono-num">{docFilterRunId}</span>
                  <button
                    type="button"
                    onClick={() => setDocFilterRunId(null)}
                    className="text-[#848F88] hover:text-[#141A17]"
                  >
                    <KlX size={11} />
                  </button>
                </span>
              )}
              {errorDocsInView.length > 0 && (
                <span className="text-[#4F5B54]">
                  В карантине ФЛК:{" "}
                  <strong className="font-mono-num text-[#B42318]">{errorDocsInView.length}</strong> док.
                  {dataMode === "live" && (
                    <span className="ml-2 text-[#848F88]">
                      · Безопасный автофикс:{" "}
                      <strong className="font-mono-num text-[#0D7A32]">{safeAutoErrorDocs.length}</strong>{" "}
                      · Ручной разбор / НСИ:{" "}
                      <strong className="font-mono-num text-[#141A17]">
                        {errorDocsInView.length - safeAutoErrorDocs.length}
                      </strong>
                    </span>
                  )}
                </span>
              )}
            </div>

            {errorDocsInView.length > 0 && (
              dataMode === "live" ? (
                safeAutoErrorDocs.length > 0 ? (
                  <button
                    type="button"
                    data-testid="registry-bulk-autofix-btn"
                    onClick={() => bulkAutofixAndSend(safeAutoErrorDocs.map((d) => d.id))}
                    className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#0D7A32] hover:underline"
                  >
                    <KlShieldCheckTwoTone size={13} />
                    <span>Применить безопасные автофиксы ({safeAutoErrorDocs.length})</span>
                  </button>
                ) : (
                  <span
                    data-testid="registry-manual-only-hint"
                    className="text-[11.5px] text-[#848F88]"
                  >
                    Нажмите на строку для правки поля или привязки НСИ
                  </span>
                )
              ) : (
                <button
                  type="button"
                  data-testid="registry-bulk-autofix-btn"
                  onClick={() => bulkAutofixAndSend(errorDocsInView.map((d) => d.id))}
                  className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#0D7A32] hover:underline"
                >
                  <KlShieldCheckTwoTone size={13} />
                  <span>Исправить и подписать УКЭП ({errorDocsInView.length})</span>
                </button>
              )
            )}
          </div>
        )}

        {/* Таблица документов или история пакетов */}
        {registryTab === "runs" ? (
          <div className="p-4">
            <RunsHistoryView />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="h-10 border-b border-[#141A17]/[0.075] bg-[#141A17]/[0.02] text-[12px] font-medium text-[#848F88]">
                    <th className="w-10 px-5">
                      <input
                        type="checkbox"
                        aria-label="Выбрать все ошибки"
                        checked={
                          errorDocsInView.length > 0 &&
                          errorDocsInView.every((d) => selectedIds.has(d.id))
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedIds(new Set(errorDocsInView.map((d) => d.id)));
                          } else {
                            setSelectedIds(new Set());
                          }
                        }}
                        className="h-3.5 w-3.5 rounded accent-[#16A23A]"
                      />
                    </th>
                    <th className="whitespace-nowrap px-3 font-medium">Документ</th>
                    <th className="whitespace-nowrap px-3 font-medium">ФГИС</th>
                    <th className="whitespace-nowrap px-3 font-medium">Продукция / объект</th>
                    <th className="whitespace-nowrap px-3 text-right font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort("weight")}
                        className="inline-flex items-center gap-1 hover:text-[#141A17]"
                      >
                        Масса / площадь
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="whitespace-nowrap px-3 font-medium">Транспорт / площадка</th>
                    <th className="whitespace-nowrap px-5 font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort("status")}
                        className="inline-flex items-center gap-1 hover:text-[#141A17]"
                      >
                        Статус
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#141A17]/[0.065] text-[13px]">
                  {pageDocs.map((doc) => {
                    const checked = selectedIds.has(doc.id);
                    const violCount = doc.flkViolations?.length ?? (doc.flkError ? 1 : 0);
                    return (
                      <tr
                        key={doc.id}
                        onClick={() => setActiveDrawerDocId(doc.id)}
                        className="cursor-pointer transition-colors hover:bg-[#141A17]/[0.028]"
                      >
                        <td
                          className="px-5 py-3"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelect(doc.id);
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {}}
                            className="h-3.5 w-3.5 rounded accent-[#16A23A]"
                          />
                        </td>

                        <td className="whitespace-nowrap px-3 py-3">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono-num text-[12.5px] font-medium text-[#141A17]">
                              {doc.docNumber}
                            </span>
                            <CopyBadge value={doc.docNumber} iconOnly title="Скопировать номер" />
                          </div>
                          <div className="text-[11.5px] text-[#848F88]">
                            {doc.entityType} · {doc.createdAt}
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-3 py-3">
                          <span className="inline-flex items-center gap-2 text-[12.5px] text-[#141A17]">
                            <GisAssetIcon id={doc.gisId} size={20} />
                            <span>{GIS_SHORT[doc.gisId]}</span>
                          </span>
                        </td>

                        <td className="max-w-[240px] truncate px-3 py-3 text-[13px] text-[#141A17]">
                          {doc.cultureOrProduct}
                        </td>

                        <td className="whitespace-nowrap px-3 py-3 text-right font-mono-num text-[12.5px] text-[#141A17]">
                          {doc.weightDisplay}
                        </td>

                        <td className="max-w-[200px] truncate px-3 py-3 text-[12.5px] text-[#4F5B54]">
                          <span className="font-mono-num text-[#141A17]">{doc.vehiclePlate}</span>
                          {doc.fieldOrSite && <span className="text-[#848F88]"> · {doc.fieldOrSite}</span>}
                        </td>

                        <td className="whitespace-nowrap px-5 py-3">
                          {doc.status === "delivered" ? (
                            <span className="inline-flex items-center gap-2 text-[12.5px] text-[#141A17]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#16A23A]" />
                              {dataMode === "live"
                                ? doc.receiptUuid
                                  ? "Валиден · 1С QR"
                                  : "Валиден (готов)"
                                : "Доставлен"}
                            </span>
                          ) : doc.status === "queued" ? (
                            <span className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#D97706]/[0.09] px-2 py-0.5 text-[12px] font-medium text-[#9A5B06]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
                              В очереди
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#DC2626]/[0.085] px-2 py-0.5 text-[12px] font-medium text-[#B42318]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#DC2626]" />
                              <span>{doc.flkError?.code ?? "Ошибка ФЛК"}</span>
                              {violCount > 1 && (
                                <span className="rounded bg-[#DC2626]/15 px-1 font-mono-num text-[10.5px]">
                                  +{violCount - 1}
                                </span>
                              )}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-[#141A17]/[0.075] px-5 py-3 text-[12px] text-[#4F5B54]">
                <span>
                  Страница <strong className="font-mono-num text-[#141A17]">{safePage}</strong> из{" "}
                  <span className="font-mono-num">{totalPages}</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage(Math.max(1, safePage - 1))}
                    className="btn-agro-secondary h-7 rounded-[7px] px-2.5 text-[12px] disabled:opacity-40"
                  >
                    Назад
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage(Math.min(totalPages, safePage + 1))}
                    className="btn-agro-secondary h-7 rounded-[7px] px-2.5 text-[12px] disabled:opacity-40"
                  >
                    Вперёд
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* Панель массового действия при выборе чекбоксов */}
      {createPortal(
        <AnimatePresence>
          {selectedArray.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              transition={SPRINGS.snappy}
              className="porcelain-elevated fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-[14px] px-4 py-2.5"
            >
              <span className="text-[12.5px] font-medium text-[#141A17]">
                Выбрано: <span className="font-mono-num">{selectedArray.length}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  bulkAutofixAndSend(selectedArray);
                  setSelectedIds(new Set());
                }}
                className="btn-agro-primary inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3 text-[12px] font-medium text-white"
              >
                <KlShieldCheckTwoTone size={13} />
                {dataMode === "live" ? "Безопасный автофикс ФЛК" : "Исправить и подписать УКЭП"}
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-[12px] text-[#848F88] hover:text-[#141A17]"
              >
                Снять выбор
              </button>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* Инспектор документа */}
      <DocumentGlassDrawer
        doc={activeDoc}
        filteredDocs={filteredDocs}
        onClose={() => setActiveDrawerDocId(null)}
        onSelectDoc={(id) => setActiveDrawerDocId(id)}
      />
    </motion.div>
  );
}
