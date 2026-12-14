import { useRef, useState } from "react";
import { Upload, FileSpreadsheet, Settings2, Database, CloudDownload } from "lucide-react";
import { useAgro } from "@/store/AgroContext";

interface LiveEmptyWorkspaceCardProps {
  compact?: boolean;
}

export function LiveEmptyWorkspaceCard({ compact = false }: LiveEmptyWorkspaceCardProps) {
  const {
    importRealFile,
    loadSample1CFile,
    pullFromODataEndpoint,
    syncingODataEndpointId,
    importBusConfig,
    setDataMode,
  } = useAgro();
  const [dragOver, setDragOver] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const configInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    await importRealFile(files[0]);
  };

  const handleLoadSample = async () => {
    setLoadingSample(true);
    try {
      await loadSample1CFile();
    } finally {
      setLoadingSample(false);
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        void handleFiles(e.dataTransfer.files);
      }}
      className={`rounded-[16px] border-2 border-dashed transition-colors ${
        dragOver
          ? "border-[#16A23A] bg-[#16A23A]/[0.06]"
          : "border-[#141A17]/[0.14] bg-white/70"
      } ${compact ? "p-6" : "p-9"}`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.tsv,.txt,.json"
        className="hidden"
        onChange={(e) => {
          void handleFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={configInputRef}
        type="file"
        accept=".json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void importBusConfig(f);
          e.target.value = "";
        }}
      />

      <div className="mx-auto flex max-w-[680px] flex-col items-center text-center">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#0B6B2B]/[0.08] text-[#0B6B2B]">
          <Database className="h-5 w-5" />
        </div>

        <div className="mb-1.5 inline-flex items-center gap-2 rounded-full border border-[#0B6B2B]/20 bg-[#0B6B2B]/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-[#0B6B2B]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#16A23A]" />
          Рабочий режим · 0 моков · автосохранение в браузере
        </div>

        <h2 className="mt-2 font-display text-[20px] font-semibold tracking-tight text-[#141A17]">
          Рабочий контур готов к приёму выгрузок 1С
        </h2>
        <p className="mt-2 max-w-[540px] text-[13.5px] leading-relaxed text-[#4F5B54]">
          Заберите документы напрямую из 1С по Standard OData v3 или перетащите реальный файл
          выгрузки (CSV, TSV, JSON в UTF-8 / Windows-1251). Движок сверит НСИ, проверит ФЛК и
          соберёт готовые XML/JSON пакеты для ФГИС «Зерно» и ВетИС.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            data-testid="empty-pull-odata-btn"
            disabled={Boolean(syncingODataEndpointId)}
            onClick={() => void pullFromODataEndpoint()}
            className="btn-agro-primary inline-flex h-9 items-center gap-2 rounded-[10px] px-4 text-[13px] font-medium text-white disabled:opacity-50"
          >
            <CloudDownload className="h-4 w-4" />
            <span>
              {syncingODataEndpointId ? "Подключение к 1С OData..." : "Забрать из 1С (OData)"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-[#141A17]/[0.14] bg-white px-4 text-[13px] font-medium text-[#141A17] transition-colors hover:bg-[#141A17]/[0.04]"
          >
            <Upload className="h-4 w-4 text-[#0B6B2B]" />
            <span>Загрузить файл 1С (CSV / JSON)</span>
          </button>

          <button
            type="button"
            disabled={loadingSample}
            onClick={() => void handleLoadSample()}
            className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-[#141A17]/[0.14] bg-white px-4 text-[13px] font-medium text-[#141A17] transition-colors hover:bg-[#141A17]/[0.04] disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#0B6B2B]" />
            <span>
              {loadingSample
                ? "Загрузка и парсинг..."
                : "Прогнать реальный файл 1С (25 строк)"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => configInputRef.current?.click()}
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#141A17]/[0.1] px-3.5 text-[12.5px] font-medium text-[#4F5B54] transition-colors hover:bg-[#141A17]/[0.04] hover:text-[#141A17]"
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span>Импорт конфига</span>
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-[11.5px] text-[#848F88]">
          <span>Поддержка: UTF-8, Windows-1251, разделители «;», «,», Tab</span>
          <span>·</span>
          <button
            type="button"
            onClick={() => setDataMode("demo")}
            className="text-[#0B6B2B] underline decoration-[#0B6B2B]/30 underline-offset-2 hover:decoration-[#0B6B2B]"
          >
            Вернуться в демо-витрину
          </button>
        </div>
      </div>
    </div>
  );
}
