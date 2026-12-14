import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { generateDemoCsvDocs, parseUploadedCsv } from "@/data/generators";
import {
  INITIAL_DOCS,
  INITIAL_GIS,
  INITIAL_GOLDEN_DICT,
  INITIAL_HOURLY,
  INITIAL_MAPPING_RULES,
  INITIAL_NOTIFICATIONS,
  INITIAL_NSI_CONFLICTS,
  INITIAL_RUNS,
  INITIAL_SOURCES,
  INITIAL_THROUGHPUT,
  SANDBOX_PRESETS,
} from "@/data/seedData";
import { INITIAL_ENDPOINTS, INITIAL_TRANSFERS } from "@/data/transferSeed";
import { normalizePlate, runTransformPipeline, type TargetPayload } from "@/engine/transformEngine";
import {
  BASE_LIVE_ENDPOINTS,
  BASE_LIVE_GOLDEN_DICT,
  DATA_MODE_STORAGE_KEY,
  DEFAULT_FLK_THRESHOLDS,
  clearLiveWorkspaceStorage,
  evaluateDocRecord,
  loadLiveWorkspaceFromStorage,
  parse1CFileBuffer,
  recomputeLiveWorkspace,
  saveLiveWorkspaceToStorage,
  type LiveWorkspacePersist,
} from "@/lib/realEtlEngine";
import {
  downloadTextFile,
  generateAgroRentgenReportHtml,
  generateCleanCsv,
  generateVetisSoapXml,
  generateZernoSdizJson,
  generateZernoSdizXml,
  parseBusConfig,
  serializeBusConfig,
} from "@/lib/exportPackages";
import { probeEndpoint } from "@/lib/realEndpointProbe";
import { fetch1CODataDocuments, pushWriteBackTo1COData } from "@/lib/odataConnector";
import type {
  BellNotification,
  BulkAutofixReport,
  DataMode,
  DocFieldPatch,
  DocRecord,
  DocStatus,
  EndpointConfig,
  EngineEventLog,
  EventTag,
  FarmProfile,
  FlkThresholds,
  GisHealth,
  GisId,
  GisNodeState,
  GoldenDictEntry,
  HourlyPoint,
  MappingRule,
  NsiConflictItem,
  ODataPollIntervalSec,
  RunHistoryItem,
  RunMode,
  RunStatus,
  SandboxInputRow,
  ScreenId,
  SourceId,
  SourceNodeState,
  TemplateId,
  ThroughputPoint,
  TransferPipeline,
  VolumePreset,
} from "@/types/etl";

export interface LiveOrgProfile {
  orgName: string;
  mchdNumber: string;
  mchdInn: string;
  mchdHolder: string;
  mchdValidUntil: string;
}

export const DEFAULT_LIVE_ORG_PROFILE: LiveOrgProfile = {
  orgName: "Ваше хозяйство",
  mchdNumber: "",
  mchdInn: "",
  mchdHolder: "",
  mchdValidUntil: "",
};

export interface ToastItem {
  id: string;
  tone: "success" | "warning" | "error" | "info";
  title: string;
  subtitle?: string;
}

export type LiveTailTag = EventTag;
export type LiveTailEvent = EngineEventLog;

function detWave(seed: number, min: number, max: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  const frac = s - Math.floor(s);
  return Math.round(min + frac * (max - min));
}

function nowTimeStr(): string {
  return new Date().toTimeString().slice(0, 8);
}

function deriveTransferState(
  t: TransferPipeline,
  sources: SourceNodeState[],
  gisNodes: GisNodeState[],
  keepSyncing = false
): TransferPipeline {
  const activeSources = sources.filter((s) => t.sourceIds.includes(s.id) && s.enabled);
  const targets = gisNodes.filter((g) => t.targetGis.includes(g.id) && g.enabled);
  const queuedSum = targets.reduce((acc, g) => acc + g.queuedCount, 0);

  if (t.userPaused) {
    return {
      ...t,
      status: "paused",
      effectiveRowsPerHour: 0,
      lagMs: 0,
      queuedInOutbox: queuedSum,
      statusReason: "Остановлен оператором",
    };
  }

  if (activeSources.length === 0 || targets.length === 0) {
    return {
      ...t,
      status: "error",
      effectiveRowsPerHour: 0,
      lagMs: 0,
      queuedInOutbox: queuedSum,
      statusReason: "Отключён источник или все целевые шлюзы ФГИС",
    };
  }

  const downGis = targets.filter((g) => g.health === "down");
  const drainingGis = targets.filter((g) => g.health !== "down" && g.queuedCount > 0);
  const throttledGis = targets.filter((g) => g.health === "throttled");

  if (downGis.length > 0) {
    const healthyRatio = (targets.length - downGis.length) / targets.length;
    return {
      ...t,
      status: "buffering",
      effectiveRowsPerHour: Math.round(t.rowsPerHour * healthyRatio),
      lagMs: healthyRatio > 0 ? Math.round(t.baseLagMs * 1.45) : 0,
      queuedInOutbox: queuedSum,
      statusReason: `Шлюз ${downGis.map((g) => g.fullName).join(", ")} недоступен — накопление в буфере`,
    };
  }

  if (drainingGis.length > 0 || keepSyncing) {
    return {
      ...t,
      status: "syncing",
      effectiveRowsPerHour: Math.round(t.rowsPerHour * 1.35),
      lagMs: Math.round(t.baseLagMs * 1.15),
      queuedInOutbox: queuedSum,
      statusReason:
        queuedSum > 0
          ? `Доотправка из буфера ожидания: осталось ${queuedSum.toLocaleString("ru-RU")} док.`
          : "Идёт внеочередной пакет обмена",
    };
  }

  if (throttledGis.length > 0) {
    return {
      ...t,
      status: "active",
      effectiveRowsPerHour: Math.round(t.rowsPerHour * 0.4),
      lagMs: Math.round(t.baseLagMs * 1.65),
      queuedInOutbox: queuedSum,
      statusReason: `Ограничение скорости шлюза ${throttledGis[0].shortName} (35%)`,
    };
  }

  return {
    ...t,
    status: "active",
    effectiveRowsPerHour: t.rowsPerHour,
    lagMs: t.lagMs > 0 ? t.lagMs : t.baseLagMs,
    queuedInOutbox: queuedSum,
    statusReason: undefined,
  };
}

interface AgroContextValue {
  // Режим данных (Демо ↔ Реальные данные) и реквизиты хозяйства
  dataMode: DataMode;
  setDataMode: (mode: DataMode) => void;
  resetLiveWorkspace: () => void;
  liveOrgProfile: LiveOrgProfile;
  updateLiveOrgProfile: (patch: Partial<LiveOrgProfile>) => void;
  importRealFile: (file: File) => Promise<void>;
  loadSample1CFile: () => Promise<void>;
  exportPackage: (
    kind: "zerno_json" | "zerno_xml" | "vetis_soap" | "clean_csv" | "config_json",
    docIds?: string[]
  ) => void;
  downloadAgroRentgenReport: (docIds?: string[]) => void;
  importBusConfig: (file: File) => Promise<void>;

  // Настраиваемые пороги ФЛК (живой пересчёт)
  flkThresholds: FlkThresholds;
  updateFlkThresholds: (patch: Partial<FlkThresholds>) => void;
  resetFlkThresholds: () => void;

  // Авто-опрос 1С OData (CDC Watch) + Авто Write-Back
  odataPollIntervalSec: ODataPollIntervalSec;
  setOdataPollIntervalSec: (sec: ODataPollIntervalSec) => void;
  odataAutoWriteBack: boolean;
  setOdataAutoWriteBack: (enabled: boolean) => void;
  odataLastPollAt: string | null;

  // Навигация, тема, профиль и диалоги
  theme: "light" | "dark";
  toggleTheme: () => void;
  screen: ScreenId;
  setScreen: (s: ScreenId) => void;
  profile: FarmProfile;
  setProfile: (p: FarmProfile) => void;
  commandOpen: boolean;
  setCommandOpen: (v: boolean) => void;
  diagnosticsOpen: boolean;
  setDiagnosticsOpen: (v: boolean) => void;
  createTransferOpen: boolean;
  setCreateTransferOpen: (v: boolean) => void;
  mchdModalOpen: boolean;
  setMchdModalOpen: (v: boolean) => void;
  shortcutsOpen: boolean;
  setShortcutsOpen: (v: boolean) => void;
  topProgressBusy: boolean;

  // Живой движок и Журнал событий
  engineLive: boolean;
  setEngineLive: (v: boolean) => void;
  toggleEngineLive: () => void;
  liveTailOpen: boolean;
  setLiveTailOpen: (v: boolean) => void;
  liveTailPaused: boolean;
  setLiveTailPaused: (v: boolean) => void;
  liveTailEvents: EngineEventLog[];
  eventLogs: EngineEventLog[];
  clearLiveTail: () => void;

  // Потоки (Трансферы) и Подключения (Эндпоинты)
  transfers: TransferPipeline[];
  selectedTransferId: string | null;
  setSelectedTransferId: (id: string | null) => void;
  activeTransferId: string | null;
  setActiveTransferId: (id: string | null) => void;
  syncTransferNow: (transferId: string) => void;
  toggleTransferPause: (transferId: string) => void;
  replayOutboxForGis: (gisId: GisId) => void;
  deleteTransfer: (transferId: string) => void;
  addTransfer: (input: {
    name: string;
    sourceId: SourceId;
    sourceLabel: string;
    targetGis: GisId[];
    mode: TransferPipeline["mode"];
    modeLabel: string;
    schedule: string;
    profile: FarmProfile;
    strictFlk: boolean;
  }) => void;

  endpoints: EndpointConfig[];
  pingingEndpointId: string | null;
  syncingODataEndpointId: string | null;
  pingEndpoint: (endpointId: string) => void;
  testEndpoint: (endpointId: string) => void;
  pullFromODataEndpoint: (
    endpointId?: string,
    opts?: { silent?: boolean }
  ) => Promise<{ addedCount: number; newValidDocIds: string[] }>;
  pushWriteBackTo1C: (
    endpointId?: string,
    docIds?: string[],
    opts?: { silent?: boolean }
  ) => Promise<void>;
  addEndpoint: (ep: Omit<EndpointConfig, "id" | "lastCheckedAt" | "docsToday" | "queuedCount" | "status" | "latencyMs">) => void;
  updateEndpoint: (
    endpointId: string,
    patch: Partial<Pick<EndpointConfig, "name" | "protocol" | "host" | "authType" | "profile" | "gisId" | "sourceId" | "version">>
  ) => void;
  deleteEndpoint: (endpointId: string) => void;

  // Источники, шлюзы ФГИС и нагрузочный прогон
  sources: SourceNodeState[];
  gisNodes: GisNodeState[];
  toggleSourceEnabled: (id: SourceId) => void;
  toggleGisEnabled: (id: GisId) => void;
  setGisHealth: (id: GisId, health: GisHealth) => void;
  toggleGisOutage: (id: GisId) => void;
  activeGisCount: number;
  healthyGisCount: number;

  volumePreset: VolumePreset;
  setVolumePreset: (v: VolumePreset) => void;
  runMode: RunMode;
  setRunMode: (m: RunMode) => void;
  runStatus: RunStatus;
  processedRows: number;
  liveSpeedPerSec: number;
  startOrResumeRun: () => void;
  pauseRun: () => void;
  resetRun: () => void;
  hourlyData: HourlyPoint[];
  throughputSeries: ThroughputPoint[];

  // Схемы и НСИ
  templateId: TemplateId;
  setTemplateId: (t: TemplateId) => void;
  sandboxInput: SandboxInputRow;
  setSandboxField: <K extends keyof SandboxInputRow>(key: K, value: SandboxInputRow[K]) => void;
  applySandboxPreset: (kind: "clean" | "dirty") => void;
  mappingRules: MappingRule[];
  toggleMappingRule: (ruleId: string) => void;
  enableMappingRule: (ruleId: string) => void;
  livePayloads: TargetPayload[];
  nsiConflicts: NsiConflictItem[];
  updateConflictSelection: (conflictId: string, code: string, label: string) => void;
  resolveNsiConflict: (conflictId: string) => void;
  mapNsiForDoc: (raw1cValue: string, gisId: GisId, canonicalCode: string, canonicalLabel: string) => void;
  goldenDict: GoldenDictEntry[];
  addGoldenDictEntry: (entry: Omit<GoldenDictEntry, "id" | "usageCount" | "learnedAt">) => void;
  deleteGoldenDictEntry: (id: string) => void;

  // Реестр и карантин
  registryTab: "docs" | "runs";
  setRegistryTab: (t: "docs" | "runs") => void;
  docs: DocRecord[];
  runsHistory: RunHistoryItem[];
  docFilterStatus: DocStatus | "all";
  setDocFilterStatus: (s: DocStatus | "all") => void;
  docFilterGis: GisId | "all";
  setDocFilterGis: (g: GisId | "all") => void;
  docFilterRunId: string | null;
  setDocFilterRunId: (r: string | null) => void;
  docSearch: string;
  setDocSearch: (q: string) => void;
  activeDrawerDocId: string | null;
  setActiveDrawerDocId: (id: string | null) => void;

  loadDemoCsv500: () => void;
  importCsvFile: (fileName: string, text: string) => void;
  updateDocFieldAndSend: (docId: string, patch: DocFieldPatch) => void;
  fixAndResendDoc: (docId: string, patch: DocFieldPatch) => void;
  applyDocSafeAutofixes: (docId: string) => number;
  bulkAutofixAndSend: (docIds?: string[]) => BulkAutofixReport;
  fixAllErrors: (docIds?: string[]) => BulkAutofixReport;
  navigateToRegistryFiltered: (opts: {
    status?: DocStatus | "all";
    gis?: GisId | "all";
    runId?: string | null;
  }) => void;

  // Уведомления и тосты
  notifications: BellNotification[];
  unreadCount: number;
  bellShakeKey: number;
  markAllNotificationsRead: () => void;
  triggerNotificationAction: (notif: BellNotification) => void;
  toasts: ToastItem[];
  dismissToast: (id: string) => void;
}

const INITIAL_EVENTS: EngineEventLog[] = [
  {
    id: "ev-1",
    time: "14:22:18",
    tag: "КВИТАНЦИЯ",
    transferId: "tr-zerno-sdiz",
    transferCode: "ПТ-01",
    gisId: "zerno",
    count: 14,
    latencyMs: 128,
    message: "ПТ-01: квитанция СДИЗ-RU-23-99481204 записана в регистр 1С:Агрокомплекс (128 мс).",
  },
  {
    id: "ev-2",
    time: "14:22:14",
    tag: "ПОДПИСЬ",
    transferId: "tr-zerno-sdiz",
    transferCode: "ПТ-01",
    gisId: "zerno",
    count: 14,
    latencyMs: 68,
    message: "КриптоПро DSS: пакетная подпись УКЭП по МЧД 003 (14 документов, 68 мс).",
  },
  {
    id: "ev-3",
    time: "14:22:09",
    tag: "ПОТОК",
    transferId: "tr-cross-forage",
    transferCode: "ПТ-02",
    gisId: "vetis",
    count: 1,
    latencyMs: 142,
    message: "ПТ-02: списано 40,0 т ячменя из ФГИС «Зерно» и оприходовано в ВетИС МТФ-2.",
  },
  {
    id: "ev-4",
    time: "14:21:58",
    tag: "ФЛК",
    transferId: "tr-zerno-sdiz",
    transferCode: "ПТ-01",
    gisId: "zerno",
    message: "ФЛК-309: влажность 16,4% выше порога 14,5% — документ ПАРТ-2026-00914 переведён в Карантин.",
  },
  {
    id: "ev-5",
    time: "14:21:42",
    tag: "ПОТОК",
    transferId: "tr-seeds-efis",
    transferCode: "ПТ-03",
    gisId: "zemlya",
    latencyMs: 84,
    message: "ПТ-03: обновлён контур Поля №14 в ЕФИС ЗСН (КН 23:15:0401001:48, 84 мс).",
  },
];

interface WorkspaceSlice {
  transfers: TransferPipeline[];
  endpoints: EndpointConfig[];
  sources: SourceNodeState[];
  gisNodes: GisNodeState[];
  hourlyData: HourlyPoint[];
  throughputSeries: ThroughputPoint[];
  mappingRules: MappingRule[];
  nsiConflicts: NsiConflictItem[];
  goldenDict: GoldenDictEntry[];
  docs: DocRecord[];
  runsHistory: RunHistoryItem[];
  eventLogs: EngineEventLog[];
  notifications: BellNotification[];
}

function buildEmptyGisNodes(): GisNodeState[] {
  return INITIAL_GIS.map((g) => ({
    ...g,
    health: "healthy",
    latencyMs: 0,
    queuedCount: 0,
    deliveredCount: 0,
    errorCount: 0,
    draining: false,
  }));
}

function buildDemoSlice(): WorkspaceSlice {
  return {
    transfers: INITIAL_TRANSFERS,
    endpoints: INITIAL_ENDPOINTS,
    sources: INITIAL_SOURCES,
    gisNodes: INITIAL_GIS,
    hourlyData: INITIAL_HOURLY,
    throughputSeries: INITIAL_THROUGHPUT,
    mappingRules: INITIAL_MAPPING_RULES,
    nsiConflicts: INITIAL_NSI_CONFLICTS,
    goldenDict: INITIAL_GOLDEN_DICT,
    docs: INITIAL_DOCS,
    runsHistory: INITIAL_RUNS,
    eventLogs: INITIAL_EVENTS,
    notifications: INITIAL_NOTIFICATIONS,
  };
}

function buildLiveSliceFromPersist(saved: LiveWorkspacePersist | null): {
  slice: WorkspaceSlice;
  orgProfile: LiveOrgProfile;
  flkThresholds: FlkThresholds;
} {
  const baseGis = buildEmptyGisNodes();
  const baseSources = INITIAL_SOURCES.map((s) => ({ ...s, ratePerSec: 0 }));
  const mappingRules = saved?.mappingRules?.length
    ? saved.mappingRules
    : INITIAL_MAPPING_RULES.map((r) => ({ ...r }));
  const goldenDict = saved?.goldenDict?.length
    ? saved.goldenDict
    : BASE_LIVE_GOLDEN_DICT.map((g) => ({ ...g }));
  const endpoints = saved?.endpoints?.length
    ? saved.endpoints
    : BASE_LIVE_ENDPOINTS.map((e) => ({ ...e }));
  const customTransfers = saved?.customTransfers ?? [];
  const rawDocs = saved?.docs ?? [];
  const rawRuns = saved?.runsHistory ?? [];
  const flkThresholds: FlkThresholds = {
    ...DEFAULT_FLK_THRESHOLDS,
    ...(saved?.flkThresholds ?? {}),
  };

  const computed = recomputeLiveWorkspace({
    docs: rawDocs,
    runsHistory: rawRuns,
    rules: mappingRules,
    goldenDict,
    endpoints,
    customTransfers,
    baseGisNodes: baseGis,
    flkThresholds,
  });

  return {
    slice: {
      transfers: computed.transfers,
      endpoints: computed.endpoints,
      sources: baseSources,
      gisNodes: computed.gisNodes,
      hourlyData: computed.hourlyData,
      throughputSeries: computed.throughputSeries,
      mappingRules,
      nsiConflicts: computed.nsiConflicts,
      goldenDict: computed.goldenDict,
      docs: computed.docs,
      runsHistory: computed.runsHistory,
      eventLogs: saved?.eventLogs ?? [],
      notifications: [],
    },
    orgProfile: {
      orgName: saved?.orgName || DEFAULT_LIVE_ORG_PROFILE.orgName,
      mchdNumber: saved?.mchdNumber || "",
      mchdInn: saved?.mchdInn || "",
      mchdHolder: saved?.mchdHolder || "",
      mchdValidUntil: saved?.mchdValidUntil || "",
    },
    flkThresholds,
  };
}

const AgroContext = createContext<AgroContextValue | null>(null);

export function AgroProvider({ children }: { children: React.ReactNode }) {
  const initialBoot = useMemo(() => {
    let mode: DataMode = "demo";
    try {
      const savedMode = window.localStorage.getItem(DATA_MODE_STORAGE_KEY);
      if (savedMode === "live" || savedMode === "demo") mode = savedMode;
    } catch {}
    const demo = buildDemoSlice();
    const liveHydrated = buildLiveSliceFromPersist(loadLiveWorkspaceFromStorage());
    return {
      mode,
      demo,
      live: liveHydrated.slice,
      orgProfile: liveHydrated.orgProfile,
      flkThresholds: liveHydrated.flkThresholds,
    };
  }, []);

  const [dataMode, setDataModeState] = useState<DataMode>(initialBoot.mode);
  const [liveOrgProfile, setLiveOrgProfile] = useState<LiveOrgProfile>(initialBoot.orgProfile);
  const [flkThresholds, setFlkThresholds] = useState<FlkThresholds>(initialBoot.flkThresholds);
  const [odataPollIntervalSec, setOdataPollIntervalSec] = useState<ODataPollIntervalSec>(0);
  const [odataAutoWriteBack, setOdataAutoWriteBack] = useState<boolean>(false);
  const [odataLastPollAt, setOdataLastPollAt] = useState<string | null>(null);
  const modeCacheRef = useRef<Record<DataMode, WorkspaceSlice>>({
    demo: initialBoot.demo,
    live: initialBoot.live,
  });
  const activeInit = initialBoot.mode === "live" ? initialBoot.live : initialBoot.demo;

  const [theme, setTheme] = useState<"light" | "dark">(() => {
    try {
      return window.localStorage.getItem("agroshina-theme") === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem("agroshina-theme", theme);
    } catch {}
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === "dark" ? "light" : "dark"));
  }, []);

  const [screen, setScreen] = useState<ScreenId>("transfers");
  const [profile, setProfileState] = useState<FarmProfile>("all");
  const [commandOpen, setCommandOpen] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [createTransferOpen, setCreateTransferOpen] = useState(false);
  const [mchdModalOpen, setMchdModalOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const [engineLive, setEngineLive] = useState(initialBoot.mode === "demo");
  const [liveTailOpen, setLiveTailOpen] = useState(false);
  const [liveTailPaused, setLiveTailPaused] = useState(false);
  const [eventLogs, setEventLogs] = useState<EngineEventLog[]>(activeInit.eventLogs);

  // Потоки и подключения
  const [transfers, setTransfers] = useState<TransferPipeline[]>(activeInit.transfers);
  const [selectedTransferId, setSelectedTransferId] = useState<string | null>(activeInit.transfers[0]?.id ?? null);
  const [endpoints, setEndpoints] = useState<EndpointConfig[]>(activeInit.endpoints);
  const [pingingEndpointId, setPingingEndpointId] = useState<string | null>(null);
  const [syncingODataEndpointId, setSyncingODataEndpointId] = useState<string | null>(null);

  // Источники, ФГИС, графики
  const [sources, setSources] = useState<SourceNodeState[]>(activeInit.sources);
  const [gisNodes, setGisNodes] = useState<GisNodeState[]>(activeInit.gisNodes);
  const [volumePreset, setVolumePreset] = useState<VolumePreset>(25000);
  const [runMode, setRunMode] = useState<RunMode>("batch");
  const [runStatus, setRunStatus] = useState<RunStatus>("idle");
  const [processedRows, setProcessedRows] = useState<number>(0);
  const [hourlyData, setHourlyData] = useState<HourlyPoint[]>(activeInit.hourlyData);
  const [throughputSeries, setThroughputSeries] = useState<ThroughputPoint[]>(activeInit.throughputSeries);

  // Схемы и НСИ
  const [templateId, setTemplateIdState] = useState<TemplateId>("grain_shipment");
  const [sandboxInput, setSandboxInput] = useState<SandboxInputRow>(SANDBOX_PRESETS.grain_shipment.clean);
  const [mappingRules, setMappingRules] = useState<MappingRule[]>(activeInit.mappingRules);
  const [nsiConflicts, setNsiConflicts] = useState<NsiConflictItem[]>(activeInit.nsiConflicts);
  const [goldenDict, setGoldenDict] = useState<GoldenDictEntry[]>(activeInit.goldenDict);

  // Реестр и карантин
  const [registryTab, setRegistryTab] = useState<"docs" | "runs">("docs");
  const [docs, setDocs] = useState<DocRecord[]>(activeInit.docs);
  const [runsHistory, setRunsHistory] = useState<RunHistoryItem[]>(activeInit.runsHistory);
  const [docFilterStatus, setDocFilterStatus] = useState<DocStatus | "all">("all");
  const [docFilterGis, setDocFilterGis] = useState<GisId | "all">("all");
  const [docFilterRunId, setDocFilterRunId] = useState<string | null>(null);
  const [docSearch, setDocSearch] = useState<string>("");
  const [activeDrawerDocId, setActiveDrawerDocId] = useState<string | null>(null);

  // Уведомления и тосты
  const [notifications, setNotifications] = useState<BellNotification[]>(activeInit.notifications);
  const [bellShakeKey, setBellShakeKey] = useState<number>(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const tickRef = useRef(0);
  const runAccRef = useRef({
    delivered: 0,
    queued: 0,
    errors: 0,
    byGis: { zerno: 0, semena: 0, zemlya: 0, vetis: 0 } as Record<GisId, number>,
    startedMs: 0,
    runId: "",
    finalized: false,
  });

  // Снимок состояния для атомарных операций и переключения режимов
  const stateRef = useRef({
    dataMode,
    liveOrgProfile,
    flkThresholds,
    odataPollIntervalSec,
    odataAutoWriteBack,
    transfers,
    sources,
    gisNodes,
    endpoints,
    mappingRules,
    nsiConflicts,
    goldenDict,
    docs,
    runsHistory,
    hourlyData,
    throughputSeries,
    eventLogs,
    notifications,
    liveTailPaused,
  });
  stateRef.current = {
    dataMode,
    liveOrgProfile,
    flkThresholds,
    odataPollIntervalSec,
    odataAutoWriteBack,
    transfers,
    sources,
    gisNodes,
    endpoints,
    mappingRules,
    nsiConflicts,
    goldenDict,
    docs,
    runsHistory,
    hourlyData,
    throughputSeries,
    eventLogs,
    notifications,
    liveTailPaused,
  };

  const pushToast = useCallback((tone: ToastItem["tone"], title: string, subtitle?: string) => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [{ id, tone, title, subtitle }, ...prev].slice(0, 2));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushNotification = useCallback((notif: Omit<BellNotification, "id" | "timestamp" | "read">) => {
    setNotifications((prev) => [
      {
        ...notif,
        id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        timestamp: "Только что",
        read: false,
      },
      ...prev.slice(0, 14),
    ]);
    setBellShakeKey((k) => k + 1);
  }, []);

  const pushEvent = useCallback(
    (entry: Omit<EngineEventLog, "id" | "time">) => {
      const time = nowTimeStr();
      const id = `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setEventLogs((prev) => [{ ...entry, id, time }, ...prev].slice(0, 60));
    },
    []
  );

  // Реактивный пересчёт всего рабочего контура в live-режиме (0% моков)
  const applyLiveRecompute = useCallback(
    (overrides?: {
      docs?: DocRecord[];
      runsHistory?: RunHistoryItem[];
      rules?: MappingRule[];
      goldenDict?: GoldenDictEntry[];
      endpoints?: EndpointConfig[];
      customTransfers?: TransferPipeline[];
      flkThresholds?: FlkThresholds;
    }) => {
      const snap = stateRef.current;
      const customTransfers =
        overrides?.customTransfers ?? snap.transfers.filter((t) => t.isCustom);
      const res = recomputeLiveWorkspace({
        docs: overrides?.docs ?? snap.docs,
        runsHistory: overrides?.runsHistory ?? snap.runsHistory,
        rules: overrides?.rules ?? snap.mappingRules,
        goldenDict: overrides?.goldenDict ?? snap.goldenDict,
        endpoints: overrides?.endpoints ?? snap.endpoints,
        customTransfers,
        baseGisNodes: buildEmptyGisNodes(),
        flkThresholds: overrides?.flkThresholds ?? snap.flkThresholds,
      });
      stateRef.current = {
        ...stateRef.current,
        docs: res.docs,
        nsiConflicts: res.nsiConflicts,
        goldenDict: res.goldenDict,
        gisNodes: res.gisNodes,
        transfers: res.transfers,
        endpoints: res.endpoints,
        hourlyData: res.hourlyData,
        throughputSeries: res.throughputSeries,
        runsHistory: res.runsHistory,
        ...(overrides?.rules ? { mappingRules: overrides.rules } : {}),
        ...(overrides?.flkThresholds ? { flkThresholds: overrides.flkThresholds } : {}),
      };
      setDocs(res.docs);
      setNsiConflicts(res.nsiConflicts);
      setGoldenDict(res.goldenDict);
      setGisNodes(res.gisNodes);
      setTransfers(res.transfers);
      setEndpoints(res.endpoints);
      setHourlyData(res.hourlyData);
      setThroughputSeries(res.throughputSeries);
      setRunsHistory(res.runsHistory);
      return res;
    },
    []
  );

  const updateFlkThresholds = useCallback(
    (patch: Partial<FlkThresholds>) => {
      const snap = stateRef.current;
      const next: FlkThresholds = { ...snap.flkThresholds, ...patch };
      setFlkThresholds(next);
      if (snap.dataMode === "live") {
        const prevQuar = snap.docs.filter((d) => d.status === "error").length;
        const res = applyLiveRecompute({ flkThresholds: next });
        const delta = res.stats.quarantine - prevQuar;
        pushEvent({
          tag: "ФЛК",
          count: res.stats.total,
          message: `Пороги ФЛК обновлены: влажность ≤${next.maxGrainMoisturePct}%, молоко ≤${next.maxMilkTempC} °C, СДИЗ ≤${next.maxSdizWeightTons} т, ретро ≤${next.maxRetroDays} дн. (карантин: ${res.stats.quarantine}${delta !== 0 ? `, ${delta > 0 ? "+" : ""}${delta}` : ""}).`,
        });
        if (delta !== 0) {
          pushToast(
            delta < 0 ? "success" : "warning",
            "Пороги ФЛК пересчитаны",
            `Валидно: ${res.stats.valid} · Карантин: ${res.stats.quarantine} (${delta > 0 ? "+" : ""}${delta})`
          );
        }
      }
    },
    [applyLiveRecompute, pushEvent, pushToast]
  );

  const resetFlkThresholds = useCallback(() => {
    const next = { ...DEFAULT_FLK_THRESHOLDS };
    setFlkThresholds(next);
    if (stateRef.current.dataMode === "live") {
      const res = applyLiveRecompute({ flkThresholds: next });
      pushToast(
        "info",
        "Пороги ФЛК сброшены к стандарту ГОСТ",
        `Валидно: ${res.stats.valid} · Карантин: ${res.stats.quarantine}`
      );
    } else {
      pushToast("info", "Пороги ФЛК сброшены к стандарту ГОСТ");
    }
  }, [applyLiveRecompute, pushToast]);

  // Автосохранение live-режима в localStorage (debounce 250ms)
  useEffect(() => {
    try {
      window.localStorage.setItem(DATA_MODE_STORAGE_KEY, dataMode);
    } catch {}
    if (dataMode !== "live") return;
    const timer = window.setTimeout(() => {
      const snap = stateRef.current;
      saveLiveWorkspaceToStorage({
        schemaVersion: 1,
        savedAt: new Date().toISOString(),
        orgName: snap.liveOrgProfile.orgName,
        mchdNumber: snap.liveOrgProfile.mchdNumber,
        mchdInn: snap.liveOrgProfile.mchdInn,
        mchdHolder: snap.liveOrgProfile.mchdHolder,
        mchdValidUntil: snap.liveOrgProfile.mchdValidUntil,
        docs: snap.docs,
        runsHistory: snap.runsHistory,
        mappingRules: snap.mappingRules,
        goldenDict: snap.goldenDict,
        endpoints: snap.endpoints,
        customTransfers: snap.transfers.filter((t) => t.isCustom),
        eventLogs: snap.eventLogs,
        flkThresholds: snap.flkThresholds,
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [
    dataMode,
    liveOrgProfile,
    flkThresholds,
    docs,
    runsHistory,
    mappingRules,
    goldenDict,
    endpoints,
    transfers,
    eventLogs,
  ]);

  const setDataMode = useCallback(
    (nextMode: DataMode) => {
      const snap = stateRef.current;
      if (snap.dataMode === nextMode) return;

      // Сохраняем текущий срез в кэш
      const currentSlice: WorkspaceSlice = {
        transfers: snap.transfers,
        endpoints: snap.endpoints,
        sources: snap.sources,
        gisNodes: snap.gisNodes,
        hourlyData: snap.hourlyData,
        throughputSeries: snap.throughputSeries,
        mappingRules: snap.mappingRules,
        nsiConflicts: snap.nsiConflicts,
        goldenDict: snap.goldenDict,
        docs: snap.docs,
        runsHistory: snap.runsHistory,
        eventLogs: snap.eventLogs,
        notifications: snap.notifications,
      };
      modeCacheRef.current[snap.dataMode] = currentSlice;

      if (snap.dataMode === "live") {
        saveLiveWorkspaceToStorage({
          schemaVersion: 1,
          savedAt: new Date().toISOString(),
          orgName: snap.liveOrgProfile.orgName,
          mchdNumber: snap.liveOrgProfile.mchdNumber,
          mchdInn: snap.liveOrgProfile.mchdInn,
          mchdHolder: snap.liveOrgProfile.mchdHolder,
          mchdValidUntil: snap.liveOrgProfile.mchdValidUntil,
          docs: snap.docs,
          runsHistory: snap.runsHistory,
          mappingRules: snap.mappingRules,
          goldenDict: snap.goldenDict,
          endpoints: snap.endpoints,
          customTransfers: snap.transfers.filter((t) => t.isCustom),
          eventLogs: snap.eventLogs,
          flkThresholds: snap.flkThresholds,
        });
      }

      const target = modeCacheRef.current[nextMode];
      setRunStatus("idle");
      setProcessedRows(0);
      setDiagnosticsOpen(false);
      setDocFilterRunId(null);
      setDocFilterStatus("all");
      setDocFilterGis("all");
      setDocSearch("");
      setActiveDrawerDocId(null);

      setTransfers(target.transfers);
      setSelectedTransferId(target.transfers[0]?.id ?? null);
      setEndpoints(target.endpoints);
      setSources(target.sources);
      setGisNodes(target.gisNodes);
      setHourlyData(target.hourlyData);
      setThroughputSeries(target.throughputSeries);
      setMappingRules(target.mappingRules);
      setNsiConflicts(target.nsiConflicts);
      setGoldenDict(target.goldenDict);
      setDocs(target.docs);
      setRunsHistory(target.runsHistory);
      setEventLogs(target.eventLogs);
      setNotifications(target.notifications);
      setEngineLive(nextMode === "demo");
      setDataModeState(nextMode);

      pushToast(
        nextMode === "live" ? "success" : "info",
        nextMode === "live" ? "Включён рабочий режим (Реальные данные)" : "Включён демонстрационный режим",
        nextMode === "live"
          ? "Моки и фоновые таймеры отключены · всё сохраняется локально"
          : "Показана витрина с интерактивной симуляцией потоков"
      );
    },
    [pushToast]
  );

  const resetLiveWorkspace = useCallback(() => {
    clearLiveWorkspaceStorage();
    const fresh = buildLiveSliceFromPersist(null);
    modeCacheRef.current.live = fresh.slice;
    setLiveOrgProfile(fresh.orgProfile);
    setFlkThresholds(fresh.flkThresholds);
    setOdataPollIntervalSec(0);
    setOdataAutoWriteBack(false);
    setOdataLastPollAt(null);
    if (stateRef.current.dataMode === "live") {
      setTransfers(fresh.slice.transfers);
      setSelectedTransferId(null);
      setEndpoints(fresh.slice.endpoints);
      setSources(fresh.slice.sources);
      setGisNodes(fresh.slice.gisNodes);
      setHourlyData(fresh.slice.hourlyData);
      setThroughputSeries(fresh.slice.throughputSeries);
      setMappingRules(fresh.slice.mappingRules);
      setNsiConflicts(fresh.slice.nsiConflicts);
      setGoldenDict(fresh.slice.goldenDict);
      setDocs(fresh.slice.docs);
      setRunsHistory(fresh.slice.runsHistory);
      setEventLogs([]);
      setNotifications([]);
      setDocFilterRunId(null);
      setDocFilterStatus("all");
      setDocFilterGis("all");
      setDocSearch("");
      setActiveDrawerDocId(null);
    }
    pushToast("info", "Рабочая база очищена", "Готово к загрузке новых выгрузок 1С");
  }, [pushToast]);

  const updateLiveOrgProfile = useCallback(
    (patch: Partial<LiveOrgProfile>) => {
      setLiveOrgProfile((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const clearLiveTail = useCallback(() => {
    setEventLogs([]);
  }, []);

  const toggleEngineLive = useCallback(() => {
    if (stateRef.current.dataMode === "live") return;
    setEngineLive((prev) => {
      const next = !prev;
      pushEvent({
        tag: "ПОТОК",
        message: next ? "Фоновый потоковый обмен возобновлён." : "Фоновый потоковый обмен приостановлен.",
      });
      return next;
    });
  }, [pushEvent]);

  // Страховка: selectedTransferId всегда принадлежит активному профилю хозяйства
  useEffect(() => {
    const visible = transfers.filter((t) => profile === "all" || t.profile === "all" || t.profile === profile);
    if (visible.length === 0) {
      if (selectedTransferId !== null) setSelectedTransferId(null);
      return;
    }
    if (!selectedTransferId || !visible.some((t) => t.id === selectedTransferId)) {
      setSelectedTransferId(visible[0].id);
    }
  }, [profile, transfers, selectedTransferId]);

  // Главный живой цикл ETL-движка (каждые 2,5 сек — СТРОГО ТОЛЬКО В ДЕМО-РЕЖИМЕ!)
  useEffect(() => {
    if (dataMode !== "demo" || !engineLive) return;

    const interval = window.setInterval(() => {
      tickRef.current += 1;
      const tick = tickRef.current;
      const snap = stateRef.current;
      const time = nowTimeStr();

      const nextGis = snap.gisNodes.map((g) => ({ ...g }));
      const gisById = Object.fromEntries(nextGis.map((g) => [g.id, g])) as Record<GisId, GisNodeState>;

      const perGisDelivered: Record<GisId, number> = { zerno: 0, semena: 0, zemlya: 0, vetis: 0 };
      const perGisBuffered: Record<GisId, number> = { zerno: 0, semena: 0, zemlya: 0, vetis: 0 };
      const newEvents: EngineEventLog[] = [];
      const newQuarantineDocs: DocRecord[] = [];
      const drainedDocGis: { gisId: GisId; count: number; clearAll: boolean }[] = [];
      const finishedDrainGisNames: string[] = [];

      // 1. Обработка активных потоков
      let nextTransfers = snap.transfers.map((tr, trIdx) => {
        const derived = deriveTransferState(tr, snap.sources, nextGis);
        if (derived.userPaused || derived.status === "error") {
          return derived;
        }

        const targets = nextGis.filter((g) => derived.targetGis.includes(g.id) && g.enabled);
        if (targets.length === 0) return derived;

        const baseBatch = Math.max(4, Math.round((derived.rowsPerHour / 3600) * 18));
        const jitter = detWave(tick * 13 + trIdx * 7, -3, 4);
        const batchTotal = Math.max(2, baseBatch + jitter);
        const perTarget = Math.max(1, Math.round(batchTotal / targets.length));

        let deliveredForTransfer = 0;
        let bufferedForTransfer = 0;
        let newLogMsg: { level: "ИНФО" | "ВНИМАНИЕ"; message: string } | null = null;

        targets.forEach((g) => {
          if (g.health === "down") {
            g.queuedCount += perTarget;
            perGisBuffered[g.id] += perTarget;
            bufferedForTransfer += perTarget;
          } else {
            const factor = g.health === "throttled" ? 0.35 : 1;
            const part = Math.max(1, Math.round(perTarget * factor));
            const disabledForGis = snap.mappingRules.filter((r) => !r.enabled && r.targetGis.includes(g.id));

            // Если выключено правило ФЛК — перехватываем реальный документ в Карантин
            if (disabledForGis.length > 0 && tick % 4 === 0 && trIdx === tick % snap.transfers.length) {
              const brokenRule = disabledForGis[0];
              g.errorCount += 1;
              const isVetis = g.id === "vetis";
              const docNum = isVetis
                ? `ВСД-2026-${88300 + tick}`
                : g.id === "semena"
                ? `СЕМ-2026-${11500 + tick}`
                : `СДИЗ-2026-${4250 + tick}`;
              newQuarantineDocs.push({
                id: `doc-live-${tick}-${g.id}`,
                docNumber: docNum,
                runId: "LIVE-STREAM",
                entityType: g.entities[0],
                profile: isVetis ? "livestock" : "crop",
                gisId: g.id,
                sourceId: derived.sourceIds[0] ?? "1c_erp",
                cultureOrProduct: isVetis ? "Молоко сырое коровье" : "Пшеница озимая 3 кл",
                weightKg: 24500,
                weightDisplay: "24.50 т",
                moistureOrTemp: isVetis ? 7.2 : 16.1,
                vehiclePlate: "а 774 мр 23",
                fieldOrSite: isVetis ? "МТФ-2 · RU-61-0048192" : "Поле №14 · 23:15:0401001:48",
                status: "error",
                flkError: {
                  code: brokenRule.flkCode,
                  field: brokenRule.sourceField.includes("plate")
                    ? "vehiclePlate"
                    : brokenRule.sourceField.includes("moist") || brokenRule.sourceField.includes("temp")
                    ? "moistureOrTemp"
                    : "cultureOrProduct",
                  message: brokenRule.flkErrorIfDisabled,
                  suggestedFixValue: brokenRule.sourceField.includes("plate")
                    ? "А774МР23"
                    : isVetis
                    ? 4.1
                    : 13.4,
                  suggestedFixLabel: "Исправить и отправить повторно",
                },
                createdAt: time,
              });
              newLogMsg = {
                level: "ВНИМАНИЕ",
                message: `${brokenRule.flkCode}: перехвачен документ ${docNum} в Карантин (правило «${brokenRule.title}» отключено).`,
              };
              newEvents.push({
                id: `ev-flk-${tick}-${trIdx}`,
                time,
                tag: "ФЛК",
                transferId: derived.id,
                transferCode: derived.code,
                gisId: g.id,
                message: `${derived.code}: ${brokenRule.flkCode} — документ ${docNum} переведён в Карантин.`,
              });
            }

            g.deliveredCount += part;
            perGisDelivered[g.id] += part;
            deliveredForTransfer += part;
          }
        });

        const nextLag =
          derived.status === "buffering" && deliveredForTransfer === 0
            ? 0
            : Math.max(
                140,
                Math.round(
                  derived.baseLagMs *
                    (targets.some((g) => g.health === "throttled") ? 1.65 : 1) +
                    detWave(tick * 5 + trIdx * 11, -38, 42)
                )
              );

        // По очереди пишем 1 осмысленное событие за тик (чтобы журнал оставался спокойным и читаемым)
        if (!newLogMsg && tick % snap.transfers.length === trIdx) {
          const primaryGis = targets[0];
          if (bufferedForTransfer > 0) {
            const downTarget = targets.find((g) => g.health === "down") ?? primaryGis;
            newLogMsg = {
              level: "ВНИМАНИЕ",
              message: `Шлюз ${downTarget.fullName} недоступен — отложено +${bufferedForTransfer} док. в буфер ожидания (в очереди ${downTarget.queuedCount}).`,
            };
            newEvents.push({
              id: `ev-buf-${tick}-${trIdx}`,
              time,
              tag: "БУФЕР",
              transferId: derived.id,
              transferCode: derived.code,
              gisId: downTarget.id,
              count: bufferedForTransfer,
              message: `${derived.code}: шлюз ${downTarget.fullName} недоступен — отложено +${bufferedForTransfer} записей в буфер.`,
            });
          } else if (deliveredForTransfer > 0) {
            const tag: EventTag = tick % 2 === 0 ? "КВИТАНЦИЯ" : "ПОТОК";
            newLogMsg = {
              level: "ИНФО",
              message:
                tag === "КВИТАНЦИЯ"
                  ? `Передано +${deliveredForTransfer} док. в ${primaryGis.fullName} (${nextLag} мс) · квитанции записаны в 1С.`
                  : `Поток обработал +${deliveredForTransfer} записей (${derived.sourceLabels[0]} → ${primaryGis.fullName}, ${nextLag} мс).`,
            };
            newEvents.push({
              id: `ev-ok-${tick}-${trIdx}`,
              time,
              tag,
              transferId: derived.id,
              transferCode: derived.code,
              gisId: primaryGis.id,
              count: deliveredForTransfer,
              latencyMs: nextLag,
              message: `${derived.code}: доставлено +${deliveredForTransfer} записей в ${primaryGis.fullName} (${nextLag} мс).`,
            });
          }
        }

        const updatedLogs = newLogMsg
          ? [{ time, level: newLogMsg.level, message: newLogMsg.message }, ...derived.logs].slice(0, 12)
          : derived.logs;

        return {
          ...derived,
          lagMs: nextLag,
          totalTransferred: derived.totalTransferred + deliveredForTransfer,
          lastSyncAt: deliveredForTransfer > 0 ? "Только что" : derived.lastSyncAt,
          logs: updatedLogs,
        };
      });

      // 2. Поэтапный дренаж буфера ожидания (для всех восстановленных ФГИС с queuedCount > 0)
      nextGis.forEach((g) => {
        if (g.health !== "down" && g.queuedCount > 0) {
          const drainChunk = Math.min(g.queuedCount, Math.max(24, Math.ceil(g.queuedCount * 0.38)));
          g.queuedCount = Math.max(0, g.queuedCount - drainChunk);
          g.deliveredCount += drainChunk;
          g.draining = g.queuedCount > 0;
          perGisDelivered[g.id] += drainChunk;

          drainedDocGis.push({
            gisId: g.id,
            count: Math.max(1, Math.ceil(drainChunk / 18)),
            clearAll: g.queuedCount === 0,
          });

          const affected = nextTransfers.filter((t) => !t.userPaused && t.targetGis.includes(g.id));
          const perTrDrain = affected.length > 0 ? Math.max(1, Math.round(drainChunk / affected.length)) : 0;

          nextTransfers = nextTransfers.map((t) => {
            if (t.userPaused || !t.targetGis.includes(g.id)) return t;
            const logText =
              g.queuedCount === 0
                ? `Буфер ожидания для ${g.fullName} полностью выгружен без потерь (+${perTrDrain} док., квитанции подтверждены).`
                : `Доотправка из буфера в ${g.fullName}: выгружено +${perTrDrain} док., осталось ${g.queuedCount}.`;
            return {
              ...t,
              totalTransferred: t.totalTransferred + perTrDrain,
              lastSyncAt: "Только что",
              logs: [{ time, level: "ИНФО" as const, message: logText }, ...t.logs].slice(0, 12),
            };
          });

          const leadCode = affected[0]?.code ?? "ШИНА";
          newEvents.push({
            id: `ev-drain-${tick}-${g.id}`,
            time,
            tag: g.queuedCount === 0 ? "КВИТАНЦИЯ" : "БУФЕР",
            transferId: affected[0]?.id,
            transferCode: leadCode,
            gisId: g.id,
            count: drainChunk,
            latencyMs: g.latencyMs,
            message:
              g.queuedCount === 0
                ? `${leadCode}: буфер ${g.fullName} выгружен полностью без потерь (${g.latencyMs} мс).`
                : `${leadCode}: доотправка из буфера ${g.fullName} +${drainChunk} док., осталось ${g.queuedCount}.`,
          });

          if (g.queuedCount === 0) {
            finishedDrainGisNames.push(g.fullName);
          }
        }
      });

      // Пересчитываем финальный статус каждого трансфера после дренажа
      nextTransfers = nextTransfers.map((t) => deriveTransferState(t, snap.sources, nextGis));

      // Синхронизируем эндпоинты с gisNodes (строгий инвариант: endpoint.queuedCount === gis.queuedCount)
      const nextEndpoints = snap.endpoints.map((ep) => {
        if (ep.kind === "target" && ep.gisId) {
          const g = gisById[ep.gisId];
          return {
            ...ep,
            status:
              g.health === "healthy" ? "connected" : g.health === "throttled" ? "throttled" : "offline",
            latencyMs: g.health === "down" ? 0 : g.latencyMs,
            lastPingMs: g.health === "down" ? 0 : g.latencyMs,
            queuedCount: g.queuedCount,
            docsToday: g.deliveredCount,
          } as EndpointConfig;
        }
        return ep;
      });

      const totalTickDelivered =
        perGisDelivered.zerno + perGisDelivered.semena + perGisDelivered.zemlya + perGisDelivered.vetis;
      const totalTickBuffered =
        perGisBuffered.zerno + perGisBuffered.semena + perGisBuffered.zemlya + perGisBuffered.vetis;

      setGisNodes(nextGis);
      setTransfers(nextTransfers);
      setEndpoints(nextEndpoints);

      if (newQuarantineDocs.length > 0 || drainedDocGis.length > 0) {
        setDocs((prevDocs) => {
          let updated = prevDocs;
          if (drainedDocGis.length > 0) {
            updated = updated.map((d) => {
              if (d.status !== "queued") return d;
              const match = drainedDocGis.find((x) => x.gisId === d.gisId);
              if (!match) return d;
              if (!match.clearAll && match.count <= 0) return d;
              match.count -= 1;
              return {
                ...d,
                status: "delivered",
                receiptUuid: `${d.gisId.toUpperCase()}-БФР-${100000 + detWave(tick + d.id.length, 0, 899999)}`,
                signedAt: time,
              };
            });
          }
          return newQuarantineDocs.length > 0 ? [...newQuarantineDocs, ...updated] : updated;
        });
      }

      if (totalTickDelivered > 0 || totalTickBuffered > 0) {
        const shortTime = time.slice(0, 5);
        setThroughputSeries((prev) => [
          ...prev.slice(-15),
          {
            time: shortTime,
            zerno: perGisDelivered.zerno,
            semena: perGisDelivered.semena,
            zemlya: perGisDelivered.zemlya,
            vetis: perGisDelivered.vetis,
            buffered: totalTickBuffered,
            total: totalTickDelivered,
          },
        ]);

        setHourlyData((prevH) => {
          const next = [...prevH];
          const last = { ...next[next.length - 1] };
          last.zerno += perGisDelivered.zerno;
          last.semena += perGisDelivered.semena;
          last.zemlya += perGisDelivered.zemlya;
          last.vetis += perGisDelivered.vetis;
          next[next.length - 1] = last;
          return next;
        });
      }

      if (newEvents.length > 0 && !snap.liveTailPaused) {
        setEventLogs((prev) => [...newEvents, ...prev].slice(0, 60));
      }

      finishedDrainGisNames.forEach((name) => {
        pushToast("success", `Буфер ${name} выгружен`, "Все отложенные документы доставлены без потерь");
      });
    }, 2500);

    return () => window.clearInterval(interval);
  }, [dataMode, engineLive, pushToast]);

  // Горячие клавиши (1–4, ⌘K, L, D, ?, Esc)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((v) => !v);
        return;
      }
      if (e.key === "Escape") {
        setShortcutsOpen(false);
        setMchdModalOpen(false);
        setCreateTransferOpen(false);
        setDiagnosticsOpen(false);
        setCommandOpen(false);
        setLiveTailOpen(false);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        (e.target as HTMLElement | null)?.isContentEditable
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "1") setScreen("transfers");
      else if (e.key === "2") setScreen("endpoints");
      else if (e.key === "3") setScreen("schemas");
      else if (e.key === "4") setScreen("registry");
      else if (e.key === "?" || (e.shiftKey && e.key === "/")) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      } else if (e.key.toLowerCase() === "l") {
        e.preventDefault();
        setLiveTailOpen((v) => !v);
      } else if (e.key.toLowerCase() === "d") {
        if (stateRef.current.dataMode !== "demo") return;
        e.preventDefault();
        setDiagnosticsOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const setProfile = useCallback((next: FarmProfile) => {
    setProfileState(next);
    if (next === "livestock") {
      setTemplateIdState("livestock_vsd");
      setSandboxInput(SANDBOX_PRESETS.livestock_vsd.clean);
    } else if (next === "crop") {
      setTemplateIdState("grain_shipment");
      setSandboxInput(SANDBOX_PRESETS.grain_shipment.clean);
    }
    setDocFilterGis("all");
  }, []);

  // Управление трансферами
  const toggleTransferPause = useCallback(
    (transferId: string) => {
      const snap = stateRef.current;
      const target = snap.transfers.find((t) => t.id === transferId);
      if (!target) return;

      const nextPaused = !target.userPaused;
      const time = nowTimeStr();

      setTransfers((prev) =>
        prev.map((t) => {
          if (t.id !== transferId) return t;
          const updated = deriveTransferState(
            {
              ...t,
              userPaused: nextPaused,
              logs: [
                {
                  time,
                  level: nextPaused ? "ВНИМАНИЕ" : "ИНФО",
                  message: nextPaused
                    ? "Поток поставлен на паузу оператором."
                    : "Поток возобновлён — обмен данными активен.",
                },
                ...t.logs.slice(0, 11),
              ],
            },
            snap.sources,
            snap.gisNodes
          );
          return updated;
        })
      );

      pushEvent({
        tag: "ПОТОК",
        transferId: target.id,
        transferCode: target.code,
        gisId: target.targetGis[0],
        message: nextPaused
          ? `${target.code}: поток поставлен на паузу оператором.`
          : `${target.code}: поток возобновлён.`,
      });
      pushToast(
        nextPaused ? "warning" : "success",
        nextPaused ? `${target.code} на паузе` : `${target.code} возобновлён`,
        target.name
      );
    },
    [pushEvent, pushToast]
  );

  const syncTransferNow = useCallback(
    (transferId: string) => {
      const snap = stateRef.current;
      const target = snap.transfers.find((t) => t.id === transferId);
      if (!target) return;

      if (snap.dataMode === "live") {
        const res = applyLiveRecompute();
        pushEvent({
          tag: "ФЛК",
          transferId: target.id,
          transferCode: target.code,
          gisId: target.targetGis[0],
          count: res.stats.total,
          message: `${target.code}: перепроверено ${res.stats.total} реальных строк (валидно ${res.stats.valid}, в карантине ${res.stats.quarantine}).`,
        });
        pushToast(
          res.stats.quarantine > 0 ? "warning" : "success",
          `${target.code}: перепроверка завершена`,
          `Валидно: ${res.stats.valid} · Карантин ФЛК: ${res.stats.quarantine}`
        );
        return;
      }

      if (target.userPaused) {
        pushToast("warning", `${target.code} на паузе`, "Снимите поток с паузы для запуска пакета");
        return;
      }

      const targetGisNodes = snap.gisNodes.filter((g) => target.targetGis.includes(g.id) && g.enabled);
      const allDown = targetGisNodes.length > 0 && targetGisNodes.every((g) => g.health === "down");
      const time = nowTimeStr();

      if (allDown) {
        const queuedAdd = 32;
        const perGis = Math.max(1, Math.round(queuedAdd / targetGisNodes.length));
        const downIds = new Set(targetGisNodes.map((g) => g.id));

        setGisNodes((prev) =>
          prev.map((g) => (downIds.has(g.id) ? { ...g, queuedCount: g.queuedCount + perGis } : g))
        );
        setEndpoints((prev) =>
          prev.map((ep) =>
            ep.gisId && downIds.has(ep.gisId) ? { ...ep, queuedCount: ep.queuedCount + perGis } : ep
          )
        );
        setTransfers((prev) =>
          prev.map((t) =>
            t.id === transferId
              ? {
                  ...t,
                  status: "buffering",
                  queuedInOutbox: t.queuedInOutbox + queuedAdd,
                  logs: [
                    {
                      time,
                      level: "ВНИМАНИЕ",
                      message: `Внеочередной пакет (+${queuedAdd} док.) помещён в буфер ожидания — шлюз ФГИС недоступен.`,
                    },
                    ...t.logs.slice(0, 11),
                  ],
                }
              : t
          )
        );
        const primaryGis = targetGisNodes[0];
        setDocs((prev) => [
          {
            id: `doc-buf-${Date.now()}`,
            docNumber:
              primaryGis.id === "vetis"
                ? `ВСД-2026-${Math.floor(88400 + Math.random() * 500)}`
                : `СДИЗ-2026-${Math.floor(4300 + Math.random() * 500)}`,
            runId: target.code,
            entityType: primaryGis.entities[0],
            profile: primaryGis.id === "vetis" ? "livestock" : "crop",
            gisId: primaryGis.id,
            sourceId: target.sourceIds[0] ?? "1c_erp",
            cultureOrProduct: primaryGis.id === "vetis" ? "Молоко сырое коровье в/с" : "Пшеница озимая 3 кл",
            weightKg: 34200,
            weightDisplay: "34.20 т",
            moistureOrTemp: primaryGis.id === "vetis" ? 4.1 : 13.3,
            vehiclePlate: "А774МР23",
            fieldOrSite: primaryGis.id === "vetis" ? "МТФ-2 · RU-61-0048192" : "Поле №14 · 23:15:0401001:48",
            status: "queued",
            createdAt: time,
          },
          ...prev,
        ]);

        pushEvent({
          tag: "БУФЕР",
          transferId: target.id,
          transferCode: target.code,
          gisId: primaryGis.id,
          count: queuedAdd,
          message: `${target.code}: внеочередной пакет (+${queuedAdd} док.) отложен в буфер ожидания.`,
        });
        pushToast("warning", `${target.code}: пакет отложен в буфер`, "Шлюз ФГИС недоступен — доотправка выполнится автоматически");
        return;
      }

      setTransfers((prev) =>
        prev.map((t) =>
          t.id === transferId
            ? { ...t, status: "syncing", statusReason: "Идёт внеочередной пакет обмена" }
            : t
        )
      );
      pushToast("info", `Запущен пакет ${target.code}`, target.name);

      window.setTimeout(() => {
        const cur = stateRef.current;
        if (cur.dataMode !== "demo") return;
        const freshTarget = cur.transfers.find((t) => t.id === transferId);
        if (!freshTarget) return;

        const added = detWave(Date.now(), 160, 380);
        const finishTime = nowTimeStr();
        const availableTargets = cur.gisNodes.filter(
          (g) => freshTarget.targetGis.includes(g.id) && g.enabled && g.health !== "down"
        );
        const primaryGis = availableTargets[0] ?? cur.gisNodes[0];
        const perGis = Math.max(1, Math.round(added / Math.max(1, availableTargets.length)));
        const availIds = new Set(availableTargets.map((g) => g.id));

        const disabledRules = cur.mappingRules.filter(
          (r) => !r.enabled && r.targetGis.some((gid) => availIds.has(gid))
        );
        const caughtError = disabledRules.length > 0;

        const nextGis = cur.gisNodes.map((g) => {
          if (!availIds.has(g.id)) return g;
          return {
            ...g,
            deliveredCount: g.deliveredCount + perGis,
            errorCount: g.errorCount + (caughtError && g.id === primaryGis.id ? 1 : 0),
          };
        });

        setGisNodes(nextGis);
        setEndpoints((prev) =>
          prev.map((ep) =>
            ep.gisId && availIds.has(ep.gisId)
              ? { ...ep, docsToday: ep.docsToday + perGis, lastCheckedAt: "Только что" }
              : ep
          )
        );

        const nextLag = Math.max(190, freshTarget.baseLagMs + detWave(tickRef.current + 3, -45, 55));
        setTransfers((prev) =>
          prev.map((t) => {
            if (t.id !== transferId) return t;
            const nextFlk = caughtError ? Math.max(88, Number((t.flkPassPct - 0.3).toFixed(1))) : t.flkPassPct;
            const withData: TransferPipeline = {
              ...t,
              totalTransferred: t.totalTransferred + added,
              lastSyncAt: "Только что",
              lagMs: nextLag,
              flkPassPct: nextFlk,
              logs: [
                {
                  time: finishTime,
                  level: caughtError ? "ВНИМАНИЕ" : "ИНФО",
                  message: caughtError
                    ? `Пакет выполнен: +${added} док. доставлено, 1 документ перехвачен (${disabledRules[0].flkCode}).`
                    : `Внеочередной пакет: передано +${added} док. в ${primaryGis.fullName}, квитанции записаны в 1С (${nextLag} мс).`,
                },
                ...t.logs.slice(0, 11),
              ],
            };
            return deriveTransferState(withData, cur.sources, nextGis);
          })
        );

        // Добавляем свежий документ в Реестр
        const isVetis = primaryGis.id === "vetis";
        const newDocNumber = isVetis
          ? `ВСД-2026-${Math.floor(88500 + Math.random() * 400)}`
          : primaryGis.id === "semena"
          ? `СЕМ-2026-${Math.floor(11600 + Math.random() * 300)}`
          : `СДИЗ-2026-${Math.floor(4400 + Math.random() * 500)}`;

        const freshDoc: DocRecord = {
          id: `doc-sync-${Date.now()}`,
          docNumber: newDocNumber,
          runId: freshTarget.code,
          entityType: primaryGis.entities[0],
          profile: isVetis ? "livestock" : "crop",
          gisId: primaryGis.id,
          sourceId: freshTarget.sourceIds[0] ?? "1c_erp",
          cultureOrProduct: isVetis ? "Молоко сырое коровье в/с" : "Пшеница озимая 3 кл",
          weightKg: 38600,
          weightDisplay: "38.60 т",
          moistureOrTemp: isVetis ? 4.0 : 13.1,
          vehiclePlate: "А774МР23",
          fieldOrSite: isVetis ? "МТФ-2 · RU-61-0048192" : "Поле №14 · 23:15:0401001:48",
          status: caughtError ? "error" : "delivered",
          flkError: caughtError
            ? {
                code: disabledRules[0].flkCode,
                field: "vehiclePlate",
                message: disabledRules[0].flkErrorIfDisabled,
                suggestedFixValue: "А774МР23",
                suggestedFixLabel: "Исправить и отправить повторно",
              }
            : undefined,
          receiptUuid: caughtError
            ? undefined
            : `${primaryGis.id.toUpperCase()}-2026-${Math.floor(100000 + Math.random() * 899999)}`,
          signedAt: caughtError ? undefined : finishTime,
          createdAt: finishTime,
        };
        setDocs((prev) => [freshDoc, ...prev]);

        setHourlyData((prevH) => {
          const next = [...prevH];
          const last = { ...next[next.length - 1] };
          availableTargets.forEach((g) => {
            last[g.id] += perGis;
          });
          next[next.length - 1] = last;
          return next;
        });

        pushEvent({
          tag: caughtError ? "ФЛК" : "КВИТАНЦИЯ",
          transferId: freshTarget.id,
          transferCode: freshTarget.code,
          gisId: primaryGis.id,
          count: added,
          latencyMs: nextLag,
          message: caughtError
            ? `${freshTarget.code}: +${added} док. доставлено, ${newDocNumber} остановлен (${disabledRules[0].flkCode}).`
            : `${freshTarget.code}: +${added} док. доставлено в ${primaryGis.fullName}, квитанция ${newDocNumber} в 1С.`,
        });
        pushToast(
          caughtError ? "warning" : "success",
          `${freshTarget.code} обновлён`,
          caughtError
            ? `Доставлено +${added}, но 1 документ в Карантине (${disabledRules[0].flkCode})`
            : `Доставлено +${added} записей, квитанции возвращены в 1С`
        );
      }, 720);
    },
    [pushEvent, pushToast]
  );

  const replayOutboxForGis = useCallback(
    (gisId: GisId) => {
      const snap = stateRef.current;
      const g = snap.gisNodes.find((x) => x.id === gisId);
      if (!g) return;
      if (g.health === "down") {
        pushToast("warning", `Шлюз ${g.fullName} недоступен`, "Сначала восстановите связь со шлюзом");
        return;
      }
      if (g.queuedCount === 0) {
        pushToast("info", "Буфер ожидания пуст", `Все документы для ${g.fullName} уже доставлены`);
        return;
      }

      const drainNow = engineLive
        ? Math.min(g.queuedCount, Math.max(80, Math.ceil(g.queuedCount * 0.5)))
        : g.queuedCount;
      const remaining = g.queuedCount - drainNow;
      const time = nowTimeStr();

      const nextGis = snap.gisNodes.map((node) =>
        node.id === gisId
          ? {
              ...node,
              queuedCount: remaining,
              deliveredCount: node.deliveredCount + drainNow,
              draining: remaining > 0,
            }
          : node
      );

      setGisNodes(nextGis);
      setEndpoints((prev) =>
        prev.map((ep) =>
          ep.gisId === gisId
            ? { ...ep, queuedCount: remaining, docsToday: ep.docsToday + drainNow, lastCheckedAt: "Только что" }
            : ep
        )
      );
      setTransfers((prev) =>
        prev.map((t) => {
          if (!t.targetGis.includes(gisId)) return t;
          const updated: TransferPipeline = {
            ...t,
            totalTransferred: t.totalTransferred + drainNow,
            lastSyncAt: "Только что",
            logs: [
              {
                time,
                level: "ИНФО",
                message: `Принудительная доотправка из буфера ${g.fullName}: +${drainNow} док. (осталось ${remaining}).`,
              },
              ...t.logs.slice(0, 11),
            ],
          };
          return deriveTransferState(updated, snap.sources, nextGis);
        })
      );
      if (remaining === 0) {
        setDocs((prev) =>
          prev.map((d) =>
            d.gisId === gisId && d.status === "queued"
              ? {
                  ...d,
                  status: "delivered",
                  receiptUuid: `${gisId.toUpperCase()}-БФР-${Math.floor(100000 + Math.random() * 899999)}`,
                  signedAt: time,
                }
              : d
          )
        );
      }

      pushEvent({
        tag: "БУФЕР",
        gisId,
        count: drainNow,
        message: `Принудительная выгрузка буфера ${g.fullName}: +${drainNow} док., осталось ${remaining}.`,
      });
      pushToast("success", `Выгрузка буфера ${g.fullName}`, `Отправлено +${drainNow} док., осталось ${remaining}`);
    },
    [engineLive, pushEvent, pushToast]
  );

  const deleteTransfer = useCallback(
    (transferId: string) => {
      const target = stateRef.current.transfers.find((t) => t.id === transferId);
      if (!target || !target.isCustom) return;
      setTransfers((prev) => prev.filter((t) => t.id !== transferId));
      pushEvent({
        tag: "ПОТОК",
        transferCode: target.code,
        message: `Пользовательский поток ${target.code} (${target.name}) удалён.`,
      });
      pushToast("info", `Поток ${target.code} удалён`, target.name);
    },
    [pushEvent, pushToast]
  );

  const addTransfer = useCallback(
    (input: {
      name: string;
      sourceId: SourceId;
      sourceLabel: string;
      targetGis: GisId[];
      mode: TransferPipeline["mode"];
      modeLabel: string;
      schedule: string;
      profile: FarmProfile;
      strictFlk: boolean;
    }) => {
      const snap = stateRef.current;
      const isLive = snap.dataMode === "live";
      const usedNums = new Set(
        snap.transfers.map((t) => Number(t.code.replace(/\D/g, "")) || 0)
      );
      let nextNum = snap.transfers.length + 1;
      while (usedNums.has(nextNum)) nextNum++;
      const codeNum = String(nextNum).padStart(2, "0");
      const code = `${isLive ? "РП" : "ПТ"}-${codeNum}`;
      const time = nowTimeStr();
      const baseLag = isLive ? 0 : input.mode === "batch" ? 740 : 310;
      const rowsPerHour = isLive ? 0 : input.mode === "batch" ? 4200 : 1850;
      const initialCount = isLive ? 0 : 1240;

      const created = deriveTransferState(
        {
          id: `trf-custom-${Date.now()}`,
          code,
          name: input.name,
          description: `Обмен ${input.sourceLabel} → ${input.targetGis.length} ФГИС (${input.modeLabel}).`,
          profile: input.profile,
          sourceIds: [input.sourceId],
          sourceLabels: [input.sourceLabel],
          targetGis: input.targetGis,
          mode: input.mode,
          modeLabel: input.modeLabel,
          status: "active",
          userPaused: false,
          isCustom: true,
          baseLagMs: baseLag,
          lagMs: baseLag,
          rowsPerHour,
          effectiveRowsPerHour: rowsPerHour,
          totalTransferred: initialCount,
          queuedInOutbox: 0,
          flkPassPct: isLive ? 100 : input.strictFlk ? 99.6 : 97.4,
          lastSyncAt: isLive ? "Ожидает импорт" : "Только что",
          schedule: input.schedule,
          logs: isLive
            ? [
                {
                  time,
                  level: "ИНФО",
                  message: `Создан рабочий поток ${code} (${input.modeLabel}${input.strictFlk ? " · строгая проверка ФЛК" : ""}). Счётчики заполнятся после загрузки файлов.`,
                },
              ]
            : [
                {
                  time,
                  level: "ИНФО",
                  message: `Поток ${code} создан и запущен (${input.modeLabel}${input.strictFlk ? " · строгая проверка ФЛК" : ""}).`,
                },
                {
                  time,
                  level: "ИНФО",
                  message: `Первичный пакет ${input.sourceLabel} → ${input.targetGis.length} ФГИС: передано 1 240 записей.`,
                },
              ],
        },
        snap.sources,
        snap.gisNodes
      );

      if (isLive) {
        const nextCustom = [created, ...snap.transfers.filter((t) => t.isCustom)];
        applyLiveRecompute({ customTransfers: nextCustom });
      } else {
        setTransfers((prev) => [created, ...prev]);
      }
      setSelectedTransferId(created.id);
      pushEvent({
        tag: "ПОТОК",
        transferId: created.id,
        transferCode: code,
        gisId: input.targetGis[0],
        count: initialCount,
        message: `Запущен новый поток ${code}: ${input.name}.`,
      });
      pushNotification({
        type: "success",
        title: `Создан поток ${code}`,
        description: `${input.name} (${input.modeLabel})`,
        action: { label: "Открыть Трансферы →", targetScreen: "transfers" },
      });
      pushToast("success", `Поток ${code} создан`, `${input.sourceLabel} → ${input.targetGis.length} ФГИС`);
    },
    [applyLiveRecompute, pushEvent, pushNotification, pushToast]
  );

  // Подключения (Эндпоинты)
  const pingEndpoint = useCallback(
    (endpointId: string) => {
      const snap = stateRef.current;
      const ep = snap.endpoints.find((e) => e.id === endpointId);
      if (!ep) return;
      setPingingEndpointId(endpointId);

      // В рабочем режиме делаем НАСТОЯЩИЙ браузерный HTTP-зонд (fetch + performance.now)
      if (snap.dataMode === "live") {
        void probeEndpoint(ep.host).then((res) => {
          setPingingEndpointId((cur) => (cur === endpointId ? null : cur));
          if (stateRef.current.dataMode !== "live") return;
          const nextEndpoints = stateRef.current.endpoints.map((e) =>
            e.id === endpointId
              ? {
                  ...e,
                  status: res.endpointStatus,
                  latencyMs: res.latencyMs,
                  lastPingMs: res.latencyMs,
                  lastCheckedAt: res.checkedAt,
                  probeStatus: res.probeStatus,
                  httpStatus: res.httpStatus,
                  probeNote: res.note,
                }
              : e
          );
          applyLiveRecompute({ endpoints: nextEndpoints });
          pushEvent({
            tag: res.endpointStatus === "offline" ? "БУФЕР" : "ПОТОК",
            gisId: ep.gisId,
            latencyMs: res.latencyMs,
            message: `HTTP-зонд ${ep.name} (${ep.host}): ${res.note}.`,
          });
          pushToast(
            res.endpointStatus === "offline"
              ? "error"
              : res.probeStatus === "cors_opaque"
                ? "info"
                : "success",
            `${ep.name}: ${res.endpointStatus === "offline" ? "недоступен" : "ответ получен"}`,
            res.note
          );
        });
        return;
      }

      window.setTimeout(() => {
        setPingingEndpointId((cur) => (cur === endpointId ? null : cur));
        if (stateRef.current.dataMode !== "demo") return;
        const ms =
          ep.status === "offline"
            ? 0
            : detWave(Date.now() + endpointId.length, ep.kind === "source" ? 14 : 68, ep.kind === "source" ? 42 : 148);
        setEndpoints((prev) =>
          prev.map((e) =>
            e.id === endpointId
              ? { ...e, latencyMs: ms, lastPingMs: ms, lastCheckedAt: "Только что" }
              : e
          )
        );
        if (ep.gisId && ep.status !== "offline") {
          setGisNodes((prev) =>
            prev.map((g) => (g.id === ep.gisId ? { ...g, latencyMs: ms } : g))
          );
        }
        pushEvent({
          tag: ep.status === "offline" ? "БУФЕР" : "ПОТОК",
          gisId: ep.gisId,
          latencyMs: ms,
          message:
            ep.status === "offline"
              ? `Проверка шлюза ${ep.name}: ошибка 503 — нет ответа, работает буфер ожидания.`
              : `Проверка подключения ${ep.name}: отклик ${ms} мс.`,
        });
        pushToast(
          ep.status === "offline" ? "error" : "success",
          ep.status === "offline" ? `${ep.name}: нет ответа (503)` : `${ep.name}: связь подтверждена`,
          ep.status === "offline" ? "Документы сохраняются в буфере ожидания" : `Отклик ${ms} мс · ${ep.authType}`
        );
      }, 450);
    },
    [applyLiveRecompute, pushEvent, pushToast]
  );

  const addEndpoint = useCallback(
    (ep: Omit<EndpointConfig, "id" | "lastCheckedAt" | "docsToday" | "queuedCount" | "status" | "latencyMs">) => {
      const isLive = stateRef.current.dataMode === "live";
      const latency = isLive ? 0 : ep.kind === "source" ? 22 : 98;
      const created: EndpointConfig = {
        ...ep,
        id: `ep-custom-${Date.now()}`,
        status: "connected",
        latencyMs: latency,
        lastPingMs: latency,
        lastCheckedAt: isLive ? "Не проверялся" : "Только что",
        docsToday: 0,
        queuedCount: 0,
        isCustom: true,
        probeStatus: isLive ? "unchecked" : undefined,
        probeNote: isLive ? "Нажмите «Проверить связь» для реального HTTP-зонда" : undefined,
      };
      setEndpoints((prev) => [created, ...prev]);
      pushEvent({
        tag: "ПОТОК",
        gisId: ep.gisId,
        latencyMs: latency,
        message: `Подключён новый узел: ${ep.name} (${ep.protocol}).`,
      });
      pushNotification({
        type: "success",
        title: `Новое подключение: ${ep.name}`,
        description: `${ep.protocol} · ${ep.host}`,
        action: { label: "Открыть Подключения →", targetScreen: "endpoints" },
      });
      pushToast("success", "Подключение добавлено", `${ep.name} (${ep.protocol})`);
    },
    [pushEvent, pushNotification, pushToast]
  );

  const updateEndpoint = useCallback(
    (
      endpointId: string,
      patch: Partial<Pick<EndpointConfig, "name" | "protocol" | "host" | "authType" | "profile" | "gisId" | "sourceId" | "version">>
    ) => {
      const nextEndpoints = stateRef.current.endpoints.map((ep) =>
        ep.id === endpointId
          ? {
              ...ep,
              ...patch,
              probeStatus: stateRef.current.dataMode === "live" ? ("unchecked" as const) : ep.probeStatus,
              probeNote:
                stateRef.current.dataMode === "live"
                  ? "Параметры обновлены — нажмите «Проверить связь»"
                  : ep.probeNote,
            }
          : ep
      );
      if (stateRef.current.dataMode === "live") {
        applyLiveRecompute({ endpoints: nextEndpoints });
      } else {
        setEndpoints(nextEndpoints);
      }
      pushToast("success", "Подключение обновлено", patch.name ?? patch.host);
    },
    [applyLiveRecompute, pushToast]
  );

  const deleteEndpoint = useCallback(
    (endpointId: string) => {
      const target = stateRef.current.endpoints.find((e) => e.id === endpointId);
      if (!target) return;
      const nextEndpoints = stateRef.current.endpoints.filter((e) => e.id !== endpointId);
      if (stateRef.current.dataMode === "live") {
        applyLiveRecompute({ endpoints: nextEndpoints });
      } else {
        setEndpoints(nextEndpoints);
      }
      pushEvent({
        tag: "ПОТОК",
        message: `Удалено подключение: ${target.name} (${target.host}).`,
      });
      pushToast("info", "Подключение удалено", target.name);
    },
    [applyLiveRecompute, pushEvent, pushToast]
  );

  // Источники и состояние шлюзов ФГИС
  const toggleSourceEnabled = useCallback((id: SourceId) => {
    const snap = stateRef.current;
    const nextSources = snap.sources.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s));
    setSources(nextSources);
    setTransfers((prev) => prev.map((t) => deriveTransferState(t, nextSources, snap.gisNodes)));
  }, []);

  const toggleGisEnabled = useCallback((id: GisId) => {
    const snap = stateRef.current;
    const nextGis = snap.gisNodes.map((g) => (g.id === id ? { ...g, enabled: !g.enabled } : g));
    setGisNodes(nextGis);
    setTransfers((prev) => prev.map((t) => deriveTransferState(t, snap.sources, nextGis)));
  }, []);

  const setGisHealth = useCallback(
    (id: GisId, health: GisHealth) => {
      const snap = stateRef.current;
      const targetGis = snap.gisNodes.find((g) => g.id === id);
      if (!targetGis) return;

      const time = nowTimeStr();
      const baseLat = targetGis.baseLatencyMs ?? 110;
      const nextLatency = health === "healthy" ? baseLat : health === "throttled" ? 680 : 0;
      const initialBurst = health === "down" ? 24 : 0;
      const nextQueued = health === "down" ? targetGis.queuedCount + initialBurst : targetGis.queuedCount;

      const nextGis = snap.gisNodes.map((g) =>
        g.id === id
          ? {
              ...g,
              health,
              latencyMs: nextLatency,
              queuedCount: nextQueued,
              draining: health === "healthy" && nextQueued > 0,
            }
          : g
      );

      setGisNodes(nextGis);
      setEndpoints((prev) =>
        prev.map((e) =>
          e.gisId === id
            ? {
                ...e,
                status: health === "healthy" ? "connected" : health === "throttled" ? "throttled" : "offline",
                latencyMs: nextLatency,
                lastPingMs: nextLatency,
                queuedCount: nextQueued,
                lastCheckedAt: "Только что",
              }
            : e
        )
      );

      setTransfers((prev) =>
        prev.map((t) => {
          if (!t.targetGis.includes(id)) return t;
          const logMsg =
            health === "down"
              ? `Шлюз ${targetGis.fullName} недоступен (503) — документы накапливаются в буфере ожидания (+${initialBurst}).`
              : health === "throttled"
              ? `Ограничение скорости шлюза ${targetGis.fullName} — темп снижен до 35%.`
              : nextQueued > 0
              ? `Шлюз ${targetGis.fullName} восстановлен — запущена доотправка ${nextQueued} док. из буфера ожидания.`
              : `Шлюз ${targetGis.fullName} работает в штатном режиме (${nextLatency} мс).`;
          const withLog: TransferPipeline = {
            ...t,
            logs: [
              {
                time,
                level: health === "down" ? "ОШИБКА" : health === "throttled" ? "ВНИМАНИЕ" : "ИНФО",
                message: logMsg,
              },
              ...t.logs.slice(0, 11),
            ],
          };
          return deriveTransferState(withLog, snap.sources, nextGis);
        })
      );

      if (health === "down") {
        pushEvent({
          tag: "БУФЕР",
          gisId: id,
          count: initialBurst,
          message: `Сбой шлюза ${targetGis.fullName} (503) — включён буфер ожидания без потери данных.`,
        });
        pushNotification({
          type: "warning",
          title: `Шлюз ${targetGis.fullName}: недоступен (503)`,
          description: "Включён буфер ожидания: документы накапливаются локально и уйдут после восстановления.",
          action: { label: "Открыть Подключения →", targetScreen: "endpoints" },
        });
        pushToast("warning", `${targetGis.fullName}: сбой 503`, "Документы сохраняются в буфере ожидания без потерь");
      } else if (health === "throttled") {
        pushEvent({
          tag: "ПОТОК",
          gisId: id,
          latencyMs: nextLatency,
          message: `Ограничение скорости шлюза ${targetGis.fullName} — темп адаптирован до 35%.`,
        });
        pushToast("warning", `${targetGis.fullName}: ограничение скорости`, "Темп отправки адаптирован до 35%");
      } else if (nextQueued > 0) {
        pushEvent({
          tag: "БУФЕР",
          gisId: id,
          count: nextQueued,
          latencyMs: nextLatency,
          message: `Шлюз ${targetGis.fullName} восстановлен — начата поэтапная выгрузка ${nextQueued} док. из буфера.`,
        });
        pushToast(
          "success",
          `Шлюз ${targetGis.fullName} восстановлен`,
          `Запущена автодоотправка ${nextQueued.toLocaleString("ru-RU")} док. из буфера`
        );
      } else {
        pushEvent({
          tag: "ПОТОК",
          gisId: id,
          latencyMs: nextLatency,
          message: `Шлюз ${targetGis.fullName} переведён в штатный режим (${nextLatency} мс).`,
        });
        pushToast("success", `${targetGis.fullName}: штатный режим`, "Канал активен, задержка в норме");
      }
    },
    [pushEvent, pushNotification, pushToast]
  );

  const toggleGisOutage = useCallback(
    (id: GisId) => {
      const g = stateRef.current.gisNodes.find((x) => x.id === id);
      if (!g) return;
      setGisHealth(id, g.health === "down" ? "healthy" : "down");
    },
    [setGisHealth]
  );

  const activeProfileSources = useMemo(
    () => sources.filter((s) => s.profiles.includes(profile) && s.enabled),
    [sources, profile]
  );
  const activeProfileGis = useMemo(
    () => gisNodes.filter((g) => g.profiles.includes(profile) && g.enabled),
    [gisNodes, profile]
  );
  const activeGisCount = activeProfileGis.length;
  const healthyGisCount = useMemo(
    () => activeProfileGis.filter((g) => g.health === "healthy").length,
    [activeProfileGis]
  );

  const liveSpeedPerSec = useMemo(() => {
    const srcSum = activeProfileSources.reduce((acc, s) => acc + s.ratePerSec, 0);
    if (srcSum === 0 || activeGisCount === 0) return 0;
    const healthFactor =
      activeProfileGis.reduce(
        (acc, g) => acc + (g.health === "healthy" ? 1 : g.health === "throttled" ? 0.35 : 0.15),
        0
      ) / activeGisCount;
    return Math.round(srcSum * (runMode === "batch" ? 2.4 : 1.0) * healthFactor);
  }, [activeProfileSources, activeProfileGis, activeGisCount, runMode]);

  const startOrResumeRun = useCallback(() => {
    if (runStatus === "paused") {
      setRunStatus("running");
      return;
    }
    const nextRunId = `ПАКЕТ-${String(843 + runsHistory.length).padStart(4, "0")}`;
    runAccRef.current = {
      delivered: 0,
      queued: 0,
      errors: 0,
      byGis: { zerno: 0, semena: 0, zemlya: 0, vetis: 0 },
      startedMs: Date.now(),
      runId: nextRunId,
      finalized: false,
    };
    setProcessedRows(0);
    setRunStatus("running");
  }, [runStatus, runsHistory.length]);

  const pauseRun = useCallback(() => setRunStatus("paused"), []);
  const resetRun = useCallback(() => {
    setRunStatus("idle");
    setProcessedRows(0);
  }, []);

  const profileRef = useRef(profile);
  profileRef.current = profile;
  const runModeRef = useRef(runMode);
  runModeRef.current = runMode;
  const volumeRef = useRef(volumePreset);
  volumeRef.current = volumePreset;

  const processedRowsRef = useRef(0);
  processedRowsRef.current = processedRows;

  useEffect(() => {
    if (dataMode !== "demo" || runStatus !== "running") return;
    const timer = window.setInterval(() => {
      const snap = stateRef.current;
      if (snap.dataMode !== "demo") return;
      const targetVol = volumeRef.current;
      const stepRows = Math.max(250, Math.round(targetVol / 20));
      const prev = processedRowsRef.current;
      const remaining = targetVol - prev;
      const delta = Math.min(remaining, stepRows);
      if (delta <= 0) return;

      const nextTotal = prev + delta;
      processedRowsRef.current = nextTotal;
      setProcessedRows(nextTotal);

      const currentGis = snap.gisNodes.filter((g) => g.profiles.includes(profileRef.current) && g.enabled);
      const perGisDelta = Math.max(1, Math.round(delta / Math.max(1, currentGis.length)));
      const byGisAdd: Record<GisId, number> = { zerno: 0, semena: 0, zemlya: 0, vetis: 0 };

      const nextGis = snap.gisNodes.map((g) => {
        if (!g.profiles.includes(profileRef.current) || !g.enabled) return g;
        byGisAdd[g.id] += perGisDelta;
        const errPart = Math.round(perGisDelta * 0.005);
        const okPart = Math.max(0, perGisDelta - errPart);
        runAccRef.current.errors += errPart;
        if (g.health === "down") {
          runAccRef.current.queued += okPart;
          return { ...g, queuedCount: g.queuedCount + okPart, errorCount: g.errorCount + errPart };
        }
        runAccRef.current.delivered += okPart;
        return { ...g, deliveredCount: g.deliveredCount + okPart, errorCount: g.errorCount + errPart };
      });

      setGisNodes(nextGis);
      setEndpoints((prevEps) =>
        prevEps.map((ep) => {
          if (!ep.gisId) return ep;
          const matched = nextGis.find((g) => g.id === ep.gisId);
          return matched ? { ...ep, docsToday: matched.deliveredCount, queuedCount: matched.queuedCount } : ep;
        })
      );

      (["zerno", "semena", "zemlya", "vetis"] as GisId[]).forEach((gid) => {
        runAccRef.current.byGis[gid] += byGisAdd[gid];
      });

      setHourlyData((prevH) => {
        if (prevH.length === 0) return prevH;
        const next = [...prevH];
        const last = { ...next[next.length - 1] };
        last.zerno += Math.round(byGisAdd.zerno * 0.25);
        last.semena += Math.round(byGisAdd.semena * 0.25);
        last.zemlya += Math.round(byGisAdd.zemlya * 0.25);
        last.vetis += Math.round(byGisAdd.vetis * 0.25);
        next[next.length - 1] = last;
        return next;
      });

      if (nextTotal >= targetVol && !runAccRef.current.finalized) {
        runAccRef.current.finalized = true;
        const acc = runAccRef.current;
        const durSec = Math.max(2, Math.round((Date.now() - acc.startedMs) / 1000));
        setRunsHistory((prevR) => [
          {
            id: acc.runId,
            label: `Нагрузочный пакет ${targetVol.toLocaleString("ru-RU")} (${runModeRef.current === "batch" ? "Пакетами" : "Потоком"})`,
            origin: "simulation",
            profile: profileRef.current,
            mode: runModeRef.current,
            totalRows: targetVol,
            delivered: acc.delivered,
            queued: acc.queued,
            errors: acc.errors,
            speedPerSec: Math.round(targetVol / durSec),
            durationSec: durSec,
            byGis: { ...acc.byGis },
            startedAt: `Сейчас, ${new Date().toTimeString().slice(0, 5)}`,
          },
          ...prevR,
        ]);
        const sampleDocs = generateDemoCsvDocs(16, profileRef.current, acc.runId, stateRef.current.mappingRules);
        setDocs((prevD) => [...sampleDocs, ...prevD]);
        setRunStatus("completed");
        pushEvent({
          tag: "КВИТАНЦИЯ",
          count: targetVol,
          message: `Нагрузочный прогон ${acc.runId} завершён: ${targetVol.toLocaleString("ru-RU")} записей за ${durSec} сек.`,
        });
        pushToast("success", `Прогон ${acc.runId} завершён`, `${targetVol.toLocaleString("ru-RU")} записей за ${durSec} сек`);
      }
    }, 220);
    return () => window.clearInterval(timer);
  }, [dataMode, runStatus, pushEvent, pushToast]);

  // Схемы и НСИ (сквозная причинность → Трансферы и Реестр)
  const setTemplateId = useCallback((t: TemplateId) => {
    setTemplateIdState(t);
    setSandboxInput(SANDBOX_PRESETS[t].clean);
  }, []);

  const setSandboxField = useCallback(<K extends keyof SandboxInputRow>(key: K, value: SandboxInputRow[K]) => {
    setSandboxInput((prev) => ({ ...prev, [key]: value }));
  }, []);

  const applySandboxPreset = useCallback(
    (kind: "clean" | "dirty") => {
      setSandboxInput(SANDBOX_PRESETS[templateId][kind]);
      pushToast(
        kind === "clean" ? "info" : "warning",
        kind === "clean" ? "Загружен эталон 1С" : "Загружена проблемная запись 1С",
        kind === "dirty" ? "Смотрите сработавшие проверки ФЛК справа" : "Все правила ФЛК пройдены"
      );
    },
    [templateId, pushToast]
  );

  const toggleMappingRule = useCallback(
    (ruleId: string) => {
      const snap = stateRef.current;
      const rule = snap.mappingRules.find((r) => r.id === ruleId);
      if (!rule) return;
      const nextEnabled = !rule.enabled;
      const time = nowTimeStr();
      const nextRules = snap.mappingRules.map((r) =>
        r.id === ruleId ? { ...r, enabled: nextEnabled } : r
      );

      setMappingRules(nextRules);

      if (snap.dataMode === "live") {
        const prevQuar = snap.docs.filter((d) => d.status === "error").length;
        const res = applyLiveRecompute({ rules: nextRules });
        const deltaQuar = res.stats.quarantine - prevQuar;
        pushEvent({
          tag: "ФЛК",
          gisId: rule.targetGis[0],
          count: res.stats.total,
          message: `Правило «${rule.title}» ${nextEnabled ? "включено" : "отключено"}: пересчитано ${res.stats.total} строк (карантин ${res.stats.quarantine}${deltaQuar !== 0 ? `, изменение ${deltaQuar > 0 ? "+" : ""}${deltaQuar}` : ""}).`,
        });
        pushToast(
          deltaQuar > 0 ? "warning" : "success",
          `Правило «${rule.title}» ${nextEnabled ? "включено" : "отключено"}`,
          res.stats.total > 0
            ? `Перепроверено ${res.stats.total} строк · Валидно: ${res.stats.valid} · Карантин: ${res.stats.quarantine}`
            : "Правило применится к следующей загруженной выгрузке"
        );
        return;
      }

      // Демо-режим: влияние на прохождение ФЛК у связанных потоков
      const deltaPct = nextEnabled ? 1.2 : -1.2;
      setTransfers((prev) =>
        prev.map((t) => {
          if (!t.targetGis.some((gid) => rule.targetGis.includes(gid))) return t;
          const nextFlk = Math.min(99.9, Math.max(88.0, Number((t.flkPassPct + deltaPct).toFixed(1))));
          return {
            ...t,
            flkPassPct: nextFlk,
            logs: [
              {
                time,
                level: nextEnabled ? "ИНФО" : "ВНИМАНИЕ",
                message: nextEnabled
                  ? `Включено правило ФЛК «${rule.title}» (${rule.flkCode}).`
                  : `Отключено правило ФЛК «${rule.title}» — повышен риск попадания документов в Карантин.`,
              },
              ...t.logs.slice(0, 11),
            ],
          };
        })
      );

      pushEvent({
        tag: "ФЛК",
        gisId: rule.targetGis[0],
        message: nextEnabled
          ? `Правило «${rule.title}» включено (${rule.flkCode}).`
          : `Правило «${rule.title}» отключено — входящие пакеты проверяются с риском ${rule.flkCode}.`,
      });
    },
    [applyLiveRecompute, pushEvent, pushToast]
  );

  const enableMappingRule = useCallback(
    (ruleId: string) => {
      const rule = stateRef.current.mappingRules.find((r) => r.id === ruleId);
      if (!rule || rule.enabled) return;
      toggleMappingRule(ruleId);
    },
    [toggleMappingRule]
  );

  const livePayloads = useMemo(
    () => runTransformPipeline(sandboxInput, mappingRules, goldenDict),
    [sandboxInput, mappingRules, goldenDict]
  );

  const updateConflictSelection = useCallback((conflictId: string, code: string, label: string) => {
    setNsiConflicts((prev) =>
      prev.map((c) => (c.id === conflictId ? { ...c, selectedCode: code, selectedLabel: label } : c))
    );
  }, []);

  const resolveNsiConflict = useCallback(
    (conflictId: string) => {
      const snap = stateRef.current;
      const target = snap.nsiConflicts.find((c) => c.id === conflictId);
      if (!target) return;

      const time = nowTimeStr();
      const newEntry: GoldenDictEntry = {
        id: `gd-${Date.now()}`,
        raw1cValue: target.raw1cValue,
        canonicalCode: target.selectedCode,
        canonicalLabel: target.selectedLabel,
        gisId: target.gisId,
        usageCount: target.affectedDocs,
        learnedAt: time,
        source: "operator",
      };

      if (snap.dataMode === "live") {
        const nextDict = [newEntry, ...snap.goldenDict];
        const prevQuar = snap.docs.filter((d) => d.status === "error").length;
        const res = applyLiveRecompute({ goldenDict: nextDict });
        const healed = Math.max(0, prevQuar - res.stats.quarantine);
        pushEvent({
          tag: "ФЛК",
          gisId: target.gisId,
          count: healed,
          message: `Словарь НСИ: «${target.raw1cValue}» → ${target.selectedCode}. Пересчитано: снято с карантина ${healed} док.`,
        });
        pushToast(
          "success",
          "Правило НСИ добавлено в словарь",
          healed > 0
            ? `${target.selectedCode} · снято с карантина ${healed} док.`
            : `${target.raw1cValue} → ${target.selectedCode}`
        );
        return;
      }

      const targetGisNode = snap.gisNodes.find((g) => g.id === target.gisId);
      const isDown = targetGisNode?.health === "down";
      const matchCodes = new Set(target.flkCodes ?? ["ФЛК-205", "ФЛК-219", "ФЛК-601"]);

      let healedCount = 0;
      const nextDocs = snap.docs.map((d) => {
        const matches =
          d.status === "error" &&
          d.gisId === target.gisId &&
          ((d.flkError && matchCodes.has(d.flkError.code)) || d.cultureOrProduct === target.raw1cValue);
        if (!matches) return d;
        healedCount += 1;
        return {
          ...d,
          cultureOrProduct: target.selectedLabel,
          status: (isDown ? "queued" : "delivered") as DocStatus,
          flkError: undefined,
          receiptUuid: isDown
            ? undefined
            : `НСИ-${target.gisId.toUpperCase()}-${Math.floor(100000 + Math.random() * 899999)}`,
          signedAt: isDown ? undefined : time,
        };
      });

      setNsiConflicts((prev) => prev.filter((c) => c.id !== conflictId));
      setGoldenDict((prev) => [newEntry, ...prev]);
      setDocs(nextDocs);

      if (healedCount > 0) {
        setGisNodes((prev) =>
          prev.map((g) =>
            g.id === target.gisId
              ? {
                  ...g,
                  deliveredCount: isDown ? g.deliveredCount : g.deliveredCount + healedCount,
                  queuedCount: isDown ? g.queuedCount + healedCount : g.queuedCount,
                  errorCount: Math.max(0, g.errorCount - healedCount),
                }
              : g
          )
        );
        setEndpoints((prev) =>
          prev.map((ep) =>
            ep.gisId === target.gisId
              ? {
                  ...ep,
                  docsToday: isDown ? ep.docsToday : ep.docsToday + healedCount,
                  queuedCount: isDown ? ep.queuedCount + healedCount : ep.queuedCount,
                }
              : ep
          )
        );
      }

      setTransfers((prev) =>
        prev.map((t) => {
          if (!t.targetGis.includes(target.gisId)) return t;
          return {
            ...t,
            totalTransferred: isDown ? t.totalTransferred : t.totalTransferred + healedCount,
            flkPassPct: Math.min(99.9, Number((t.flkPassPct + 0.3).toFixed(1))),
            logs: [
              {
                time,
                level: "ИНФО",
                message: `Словарь НСИ: «${target.raw1cValue}» → ${target.selectedCode}. Автоматически перепроведено ${healedCount} док.`,
              },
              ...t.logs.slice(0, 11),
            ],
          };
        })
      );

      pushEvent({
        tag: "КВИТАНЦИЯ",
        gisId: target.gisId,
        count: healedCount,
        message: `НСИ: «${target.raw1cValue}» → ${target.selectedCode} (перепроведено ${healedCount} док. в ${targetGisNode?.fullName ?? "ФГИС"}).`,
      });
      pushToast(
        "success",
        "Сопоставление сохранено в Единый словарь",
        healedCount > 0
          ? `${target.selectedCode} · автоматически перепроведено ${healedCount} док. из Карантина`
          : `${target.raw1cValue} → ${target.selectedCode}`
      );
    },
    [applyLiveRecompute, pushEvent, pushToast]
  );

  const addGoldenDictEntry = useCallback(
    (entry: Omit<GoldenDictEntry, "id" | "usageCount" | "learnedAt">) => {
      const created: GoldenDictEntry = {
        ...entry,
        id: `gd-op-${Date.now()}`,
        usageCount: 0,
        learnedAt: nowTimeStr(),
      };
      const nextDict = [created, ...stateRef.current.goldenDict];
      if (stateRef.current.dataMode === "live") {
        const res = applyLiveRecompute({ goldenDict: nextDict });
        pushToast(
          "success",
          "Правило добавлено в словарь НСИ",
          `Пересчитано ${res.stats.total} строк · Валидно: ${res.stats.valid}`
        );
      } else {
        setGoldenDict(nextDict);
        pushToast("success", "Правило добавлено в словарь НСИ", `${entry.raw1cValue} → ${entry.canonicalCode}`);
      }
    },
    [applyLiveRecompute, pushToast]
  );

  const deleteGoldenDictEntry = useCallback(
    (id: string) => {
      const nextDict = stateRef.current.goldenDict.filter((g) => g.id !== id);
      if (stateRef.current.dataMode === "live") {
        applyLiveRecompute({ goldenDict: nextDict });
      } else {
        setGoldenDict(nextDict);
      }
      pushToast("info", "Запись удалена из словаря НСИ");
    },
    [applyLiveRecompute, pushToast]
  );

  // Реестр и карантин (сквозная причинность → Трансферы, ФГИС, Эндпоинты, График)
  const loadDemoCsv500 = useCallback(() => {
    const runId = `ВЫГРУЗКА-${String(runsHistory.length + 1).padStart(3, "0")}`;
    const generated = generateDemoCsvDocs(500, profile, runId, mappingRules);
    const deliv = generated.filter((d) => d.status === "delivered").length;
    const queued = generated.filter((d) => d.status === "queued").length;
    const errs = generated.filter((d) => d.status === "error").length;

    const byGis: Record<GisId, number> = { zerno: 0, semena: 0, zemlya: 0, vetis: 0 };
    generated.forEach((d) => {
      byGis[d.gisId] += 1;
    });

    setDocs((prev) => [...generated, ...prev]);
    setRunsHistory((prev) => [
      {
        id: runId,
        label: "Выгрузка 1С:Агрокомплекс (500 строк CSV)",
        origin: "csv_demo",
        profile,
        mode: "batch",
        totalRows: 500,
        delivered: deliv,
        queued,
        errors: errs,
        speedPerSec: 500,
        durationSec: 1,
        byGis,
        startedAt: `Сейчас, ${new Date().toTimeString().slice(0, 5)}`,
      },
      ...prev,
    ]);
    setRegistryTab("docs");
    setDocFilterRunId(runId);
    setDocFilterStatus("all");
    pushEvent({
      tag: "ПОТОК",
      count: 500,
      message: `Загружен тестовый пакет ${runId}: 500 строк из 1С (доставлено ${deliv}, карантин ${errs}).`,
    });
    pushToast("success", `Загружено 500 записей (${runId})`, `В ФГИС: ${deliv} · На проверке ФЛК: ${errs}`);
  }, [profile, mappingRules, runsHistory.length, pushEvent, pushToast]);

  const ingestBufferInLive = useCallback(
    (fileName: string, buffer: ArrayBuffer) => {
      const snap = stateRef.current;
      let parsedRes;
      try {
        parsedRes = parse1CFileBuffer(fileName, buffer);
      } catch (err) {
        pushToast(
          "error",
          `Не удалось разобрать файл ${fileName}`,
          err instanceof Error ? err.message : "Проверьте формат CSV/TSV/JSON"
        );
        return;
      }

      if (parsedRes.rows.length === 0) {
        pushToast("error", "Файл не содержит строк данных", "Проверьте разделитель или скачайте шаблон CSV");
        return;
      }

      const runId = `ИМПОРТ-${String(snap.runsHistory.length + 1).padStart(3, "0")}`;
      const time = nowTimeStr();
      const baseTs = Date.now();

      const newRawDocs: DocRecord[] = parsedRes.rows.map((raw, idx) =>
        evaluateDocRecord(
          raw,
          { id: `live-doc-${baseTs}-${idx}`, runId, createdAt: time },
          snap.mappingRules,
          snap.goldenDict,
          snap.flkThresholds
        ).doc
      );

      const byGis: Record<GisId, number> = { zerno: 0, semena: 0, zemlya: 0, vetis: 0 };
      newRawDocs.forEach((d) => {
        byGis[d.gisId] += 1;
      });
      const validCount = newRawDocs.filter((d) => d.status !== "error").length;
      const errCount = newRawDocs.length - validCount;

      const newRun: RunHistoryItem = {
        id: runId,
        label: `${fileName} (${parsedRes.encoding.toUpperCase()})`,
        origin: "real_import",
        profile,
        mode: "batch",
        totalRows: newRawDocs.length,
        delivered: validCount,
        queued: 0,
        errors: errCount,
        speedPerSec: Math.round((newRawDocs.length / Math.max(1, parsedRes.parseTimeMs)) * 1000),
        durationSec: Number((parsedRes.parseTimeMs / 1000).toFixed(2)),
        byGis,
        startedAt: time.slice(0, 5),
      };

      const res = applyLiveRecompute({
        docs: [...newRawDocs, ...snap.docs],
        runsHistory: [newRun, ...snap.runsHistory],
      });

      setRegistryTab("docs");
      setDocFilterRunId(runId);
      setDocFilterStatus("all");

      pushEvent({
        tag: errCount > 0 ? "ФЛК" : "ПОТОК",
        count: newRawDocs.length,
        latencyMs: parsedRes.parseTimeMs,
        message: `Импорт ${fileName} (${parsedRes.format.toUpperCase()}, ${parsedRes.encoding}): ${newRawDocs.length} строк за ${parsedRes.parseTimeMs} мс · валидно ${validCount}, карантин ФЛК ${errCount}.`,
      });
      pushNotification({
        type: errCount > 0 ? "warning" : "success",
        title: `Загружен файл ${fileName}`,
        description: `${newRawDocs.length} строк · Валидно: ${validCount} · Карантин: ${errCount}${res.nsiConflicts.length > 0 ? ` · Конфликтов НСИ: ${res.nsiConflicts.length}` : ""}`,
        action: {
          label: errCount > 0 ? "Открыть Карантин →" : "Открыть Реестр →",
          targetScreen: "registry",
          filterStatus: errCount > 0 ? "error" : "all",
        },
      });
      pushToast(
        errCount > 0 ? "warning" : "success",
        `Файл ${fileName} разобран за ${parsedRes.parseTimeMs} мс`,
        `Валидно: ${validCount} · Карантин ФЛК: ${errCount} · Конфликтов НСИ: ${res.nsiConflicts.length}`
      );
    },
    [applyLiveRecompute, profile, pushEvent, pushNotification, pushToast]
  );

  const importRealFile = useCallback(
    async (file: File) => {
      const buf = await file.arrayBuffer();
      if (stateRef.current.dataMode !== "live") {
        setDataMode("live");
        window.setTimeout(() => {
          if (stateRef.current.dataMode === "live") {
            ingestBufferInLive(file.name, buf);
          }
        }, 0);
        return;
      }
      ingestBufferInLive(file.name, buf);
    },
    [ingestBufferInLive, setDataMode]
  );

  const loadSample1CFile = useCallback(async () => {
    try {
      const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "./";
      const res = await fetch(`${base}test-data/kuban_agro_vygruzka_1c_2026.csv`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = await res.arrayBuffer();
      if (stateRef.current.dataMode !== "live") return;
      ingestBufferInLive("kuban_agro_vygruzka_1c_2026.csv", buf);
    } catch (err) {
      if (stateRef.current.dataMode !== "live") return;
      pushToast(
        "error",
        "Не удалось загрузить файл выгрузки 1С",
        err instanceof Error ? err.message : "Загрузите CSV вручную с диска"
      );
    }
  }, [ingestBufferInLive, pushToast]);

  const pullFromODataEndpoint = useCallback(
    async (
      endpointId?: string,
      opts?: { silent?: boolean }
    ): Promise<{ addedCount: number; newValidDocIds: string[] }> => {
      const silent = Boolean(opts?.silent);
      const snap = stateRef.current;
      if (snap.dataMode !== "live") {
        return { addedCount: 0, newValidDocIds: [] };
      }
      const targetEp =
        (endpointId ? snap.endpoints.find((e) => e.id === endpointId) : null) ??
        snap.endpoints.find((e) => e.kind === "source") ??
        BASE_LIVE_ENDPOINTS[0];

      if (!targetEp) {
        if (!silent) {
          pushToast("error", "Источник 1С не найден", "Добавьте подключение источника в разделе «Подключения»");
        }
        return { addedCount: 0, newValidDocIds: [] };
      }

      setSyncingODataEndpointId(targetEp.id);
      try {
        const pulled = await fetch1CODataDocuments(targetEp.host);
        if (stateRef.current.dataMode !== "live") {
          return { addedCount: 0, newValidDocIds: [] };
        }
        const time = nowTimeStr();
        setOdataLastPollAt(time);

        if (pulled.rows.length === 0) {
          if (!silent) {
            pushToast("warning", "1С OData вернул 0 документов", pulled.endpointUrl);
          }
          return { addedCount: 0, newValidDocIds: [] };
        }

        const latestSnap = stateRef.current;
        const existingNumbers = new Set(latestSnap.docs.map((d) => d.docNumber));
        const deltaRows = pulled.rows.filter((r) => !existingNumbers.has(r.docNumber));

        if (deltaRows.length === 0) {
          const updatedEndpoints = latestSnap.endpoints.map((ep) =>
            ep.id === targetEp.id
              ? {
                  ...ep,
                  status: "connected" as const,
                  latencyMs: pulled.elapsedMs,
                  lastPingMs: pulled.elapsedMs,
                  lastCheckedAt: `OData ${time.slice(0, 5)}`,
                  probeStatus: "http_ok" as const,
                  probeNote: `OData GET: 0 новых из ${pulled.rows.length} (${pulled.elapsedMs} мс)`,
                }
              : ep
          );
          setEndpoints(updatedEndpoints);
          if (!silent) {
            pushToast(
              "info",
              "Новых документов в 1С нет",
              `Все ${pulled.rows.length} документов уже загружены (локальные правки и квитанции сохранены)`
            );
          }
          return { addedCount: 0, newValidDocIds: [] };
        }

        const runNum = latestSnap.runsHistory.length + 1;
        const runId = `ODATA-${String(runNum).padStart(3, "0")}`;
        const baseTs = Date.now();

        const incomingDocs: DocRecord[] = deltaRows.map((raw, idx) =>
          evaluateDocRecord(
            raw,
            { id: `odata-doc-${baseTs}-${idx}`, runId, createdAt: time },
            latestSnap.mappingRules,
            latestSnap.goldenDict,
            latestSnap.flkThresholds
          ).doc
        );

        const mergedDocs = [...incomingDocs, ...latestSnap.docs];

        const byGis: Record<GisId, number> = { zerno: 0, semena: 0, zemlya: 0, vetis: 0 };
        incomingDocs.forEach((d) => {
          byGis[d.gisId] += 1;
        });
        const validCount = incomingDocs.filter((d) => d.status !== "error").length;
        const errCount = incomingDocs.length - validCount;

        const newRun: RunHistoryItem = {
          id: runId,
          label: `${targetEp.name} (${silent ? "Авто-опрос OData" : "HTTP OData"})`,
          origin: "real_import",
          profile,
          mode: silent ? "stream" : "batch",
          totalRows: incomingDocs.length,
          delivered: validCount,
          queued: 0,
          errors: errCount,
          speedPerSec: Math.round((incomingDocs.length / Math.max(1, pulled.elapsedMs)) * 1000),
          durationSec: Number((pulled.elapsedMs / 1000).toFixed(2)),
          byGis,
          startedAt: time.slice(0, 5),
        };

        const updatedEndpoints = latestSnap.endpoints.map((ep) =>
          ep.id === targetEp.id
            ? {
                ...ep,
                status: "connected" as const,
                latencyMs: pulled.elapsedMs,
                lastPingMs: pulled.elapsedMs,
                lastCheckedAt: `OData ${time.slice(0, 5)}`,
                docsToday: mergedDocs.length,
                probeStatus: "http_ok" as const,
                probeNote: `OData GET: +${incomingDocs.length} новых (${pulled.elapsedMs} мс)`,
              }
            : ep
        );

        const res = applyLiveRecompute({
          docs: mergedDocs,
          runsHistory: [newRun, ...latestSnap.runsHistory],
          endpoints: updatedEndpoints,
        });

        if (!silent) {
          setRegistryTab("docs");
          setDocFilterRunId(runId);
          setDocFilterStatus("all");
        }

        const newDocIdSet = new Set(incomingDocs.map((d) => d.id));
        const recomputedNewValidIds = res.docs
          .filter((d) => newDocIdSet.has(d.id) && d.status === "delivered")
          .map((d) => d.id);

        pushEvent({
          tag: errCount > 0 ? "ФЛК" : "ПОТОК",
          count: incomingDocs.length,
          latencyMs: pulled.elapsedMs,
          message: `1С OData ${silent ? "авто-опрос" : "GET"} (${targetEp.host}): +${incomingDocs.length} новых док. за ${pulled.elapsedMs} мс · валидно ${recomputedNewValidIds.length}, карантин ${incomingDocs.length - recomputedNewValidIds.length}.`,
        });
        pushToast(
          errCount > 0 ? "warning" : "success",
          `1С OData: +${incomingDocs.length} новых док. (${pulled.elapsedMs} мс)`,
          `Валидно: ${recomputedNewValidIds.length} · Карантин ФЛК: ${incomingDocs.length - recomputedNewValidIds.length} · Конфликтов НСИ: ${res.nsiConflicts.length}`
        );

        return { addedCount: incomingDocs.length, newValidDocIds: recomputedNewValidIds };
      } catch (err) {
        if (stateRef.current.dataMode !== "live") {
          return { addedCount: 0, newValidDocIds: [] };
        }
        const msg = err instanceof Error ? err.message : "Ошибка сети";
        setEndpoints((prev) =>
          prev.map((ep) =>
            ep.id === targetEp.id
              ? {
                  ...ep,
                  status: "offline",
                  probeStatus: "network_error",
                  probeNote: `Нет связи с 1С OData: ${msg}`,
                }
              : ep
          )
        );
        if (!silent) {
          pushToast(
            "error",
            "Не удалось забрать документы из 1С OData",
            `${msg}. Убедитесь, что локальная песочница 1С запущена на ${targetEp.host}`
          );
        }
        return { addedCount: 0, newValidDocIds: [] };
      } finally {
        setSyncingODataEndpointId((cur) => (cur === targetEp.id ? null : cur));
      }
    },
    [applyLiveRecompute, profile, pushEvent, pushToast]
  );

  const pushWriteBackTo1C = useCallback(
    async (endpointId?: string, docIds?: string[], opts?: { silent?: boolean }) => {
      const silent = Boolean(opts?.silent);
      const snap = stateRef.current;
      if (snap.dataMode !== "live") return;
      const targetEp =
        (endpointId ? snap.endpoints.find((e) => e.id === endpointId) : null) ??
        snap.endpoints.find((e) => e.kind === "source") ??
        BASE_LIVE_ENDPOINTS[0];

      if (!targetEp) {
        if (!silent) {
          pushToast("error", "Источник 1С не найден", "Добавьте подключение 1С OData");
        }
        return;
      }

      const pool = docIds?.length
        ? snap.docs.filter((d) => docIds.includes(d.id))
        : snap.docs;
      const validDocs = pool.filter((d) => d.status === "delivered");
      if (validDocs.length === 0) {
        if (!silent) {
          pushToast(
            "warning",
            "Нет валидных документов для Write-Back",
            "Сначала загрузите документы и устраните ошибки ФЛК"
          );
        }
        return;
      }

      const sentIds = new Set(validDocs.map((d) => d.id));
      setSyncingODataEndpointId(targetEp.id);
      try {
        const wb = await pushWriteBackTo1COData(targetEp.host, validDocs, snap.liveOrgProfile.mchdInn);
        if (stateRef.current.dataMode !== "live") return;
        const signedAt = nowTimeStr();

        setDocs((prev) => {
          const next = prev.map((d) => {
            if (!sentIds.has(d.id) || d.status !== "delivered") return d;
            const recUuid = wb.receiptMap[d.docNumber];
            if (!recUuid) return d;
            return {
              ...d,
              receiptUuid: recUuid,
              signedAt,
            };
          });
          stateRef.current = { ...stateRef.current, docs: next };
          return next;
        });

        setEndpoints((prev) =>
          prev.map((ep) =>
            ep.id === targetEp.id
              ? {
                  ...ep,
                  status: "connected",
                  latencyMs: wb.elapsedMs,
                  lastPingMs: wb.elapsedMs,
                  lastCheckedAt: `WB ${signedAt.slice(0, 5)}`,
                  probeStatus: "http_ok",
                  probeNote: `Write-Back POST: ${wb.written} квитанций (${wb.elapsedMs} мс)`,
                }
              : ep
          )
        );

        pushEvent({
          tag: "КВИТАНЦИЯ",
          count: wb.written,
          latencyMs: wb.elapsedMs,
          message: `Write-Back в 1С (${wb.registerUrl}): записано ${wb.written} квитанций и QR-кодов за ${wb.elapsedMs} мс.`,
        });
        if (!silent) {
          pushToast(
            "success",
            `Write-Back в 1С выполнен (${wb.written} квитанций)`,
            `Регистр сведений 1С обновлён за ${wb.elapsedMs} мс`
          );
        }
      } catch (err) {
        if (stateRef.current.dataMode !== "live") return;
        const msg = err instanceof Error ? err.message : "Ошибка сети";
        if (!silent) {
          pushToast("error", "Ошибка Write-Back в 1С OData", msg);
        }
      } finally {
        setSyncingODataEndpointId((cur) => (cur === targetEp.id ? null : cur));
      }
    },
    [pushEvent, pushToast]
  );

  // Реальный интервальный авто-опрос 1С OData (CDC Watch Mode) + Авто Write-Back
  const odataPollBusyRef = useRef(false);
  useEffect(() => {
    if (dataMode !== "live" || odataPollIntervalSec <= 0) return;

    const runCycle = async () => {
      if (odataPollBusyRef.current || stateRef.current.dataMode !== "live") return;
      odataPollBusyRef.current = true;
      try {
        const res = await pullFromODataEndpoint(undefined, { silent: true });
        if (
          stateRef.current.dataMode === "live" &&
          stateRef.current.odataAutoWriteBack &&
          res.addedCount > 0 &&
          res.newValidDocIds.length > 0
        ) {
          await pushWriteBackTo1C(undefined, res.newValidDocIds, { silent: false });
        }
      } finally {
        odataPollBusyRef.current = false;
      }
    };

    const timer = window.setInterval(() => {
      void runCycle();
    }, odataPollIntervalSec * 1000);

    return () => window.clearInterval(timer);
  }, [dataMode, odataPollIntervalSec, pullFromODataEndpoint, pushWriteBackTo1C]);

  const exportPackage = useCallback(
    (
      kind: "zerno_json" | "zerno_xml" | "vetis_soap" | "clean_csv" | "config_json",
      docIds?: string[]
    ) => {
      const snap = stateRef.current;
      if (kind === "config_json") {
        const json = serializeBusConfig({
          mappingRules: snap.mappingRules,
          goldenDict: snap.goldenDict,
          endpoints: snap.endpoints,
          customTransfers: snap.transfers.filter((t) => t.isCustom),
          flkThresholds: snap.flkThresholds,
        });
        downloadTextFile(
          `agroshina_config_${new Date().toISOString().slice(0, 10)}.json`,
          json,
          "application/json;charset=utf-8"
        );
        pushToast("success", "Конфигурация шины сохранена", "Правила и пороги ФЛК, словарь НСИ, эндпоинты и потоки");
        return;
      }

      const pool = docIds?.length
        ? snap.docs.filter((d) => docIds.includes(d.id))
        : snap.docs;

      if (kind === "zerno_json") {
        const res = generateZernoSdizJson(pool);
        if (res.count === 0) {
          pushToast("warning", "Нет валидных документов ФГИС «Зерно»", "Исправьте ошибки в карантине или загрузите файл");
          return;
        }
        downloadTextFile(res.fileName, res.content, "application/json;charset=utf-8");
        pushToast("success", `Выгружен пакет ФГИС «Зерно» (JSON)`, `${res.count} валидных документов · ${res.fileName}`);
      } else if (kind === "zerno_xml") {
        const res = generateZernoSdizXml(pool);
        if (res.count === 0) {
          pushToast("warning", "Нет валидных документов ФГИС «Зерно»", "Исправьте ошибки в карантине или загрузите файл");
          return;
        }
        downloadTextFile(res.fileName, res.content, "application/xml;charset=utf-8");
        pushToast("success", `Выгружен пакет ФГИС «Зерно» (XML)`, `${res.count} валидных СДИЗ · ${res.fileName}`);
      } else if (kind === "vetis_soap") {
        const res = generateVetisSoapXml(pool);
        if (res.count === 0) {
          pushToast("warning", "Нет валидных документов ВетИС", "Исправьте ошибки в карантине или загрузите файл");
          return;
        }
        downloadTextFile(res.fileName, res.content, "application/xml;charset=utf-8");
        pushToast("success", `Выгружен пакет ВетИС (SOAP XML)`, `${res.count} валидных эВСД · ${res.fileName}`);
      } else if (kind === "clean_csv") {
        const res = generateCleanCsv(pool);
        if (res.count === 0) {
          pushToast("warning", "Нет строк для экспорта", "Загрузите выгрузку 1С");
          return;
        }
        downloadTextFile(res.fileName, res.content, "text/csv;charset=utf-8");
        pushToast("success", `Выгружен очищенный CSV`, `${res.count} строк · ${res.fileName}`);
      }
    },
    [pushToast]
  );

  const downloadAgroRentgenReport = useCallback(
    (docIds?: string[]) => {
      const snap = stateRef.current;
      const pool = docIds?.length
        ? snap.docs.filter((d) => docIds.includes(d.id))
        : snap.docs;
      if (pool.length === 0) {
        pushToast(
          "warning",
          "Нет документов для отчёта «АгроРентген»",
          "Загрузите выгрузку 1С (CSV/JSON) или заберите документы из 1С OData"
        );
        return;
      }

      const report = generateAgroRentgenReportHtml({
        orgName: snap.dataMode === "live" ? snap.liveOrgProfile.orgName : "АО «Кубань-Агро» (Демо)",
        orgInn: snap.dataMode === "live" ? snap.liveOrgProfile.mchdInn : "2310158496",
        docs: pool,
        nsiConflicts: snap.nsiConflicts,
        flkThresholds: snap.flkThresholds,
        dataMode: snap.dataMode,
      });

      downloadTextFile(report.fileName, report.content, "text/html;charset=utf-8");
      const validCnt = pool.filter((d) => d.status !== "error").length;
      const errCnt = pool.length - validCnt;
      pushEvent({
        tag: "ФЛК",
        count: pool.length,
        message: `Сформирован отчёт «АгроРентген» (${report.fileName}): ${pool.length} док., валидно ${validCnt}, карантин ${errCnt}.`,
      });
      pushToast(
        "success",
        "Отчёт «АгроРентген» сформирован",
        `${pool.length} док. (валидно ${validCnt}, карантин ${errCnt}) · откройте HTML для печати в PDF`
      );
    },
    [pushEvent, pushToast]
  );

  const importBusConfig = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const cfg = parseBusConfig(text);
        const nextThresholds: FlkThresholds = {
          ...DEFAULT_FLK_THRESHOLDS,
          ...(cfg.flkThresholds ?? {}),
        };
        setMappingRules(cfg.mappingRules);
        setFlkThresholds(nextThresholds);
        if (stateRef.current.dataMode === "live") {
          applyLiveRecompute({
            rules: cfg.mappingRules,
            goldenDict: cfg.goldenDict,
            endpoints: cfg.endpoints,
            customTransfers: cfg.customTransfers,
            flkThresholds: nextThresholds,
          });
        } else {
          setGoldenDict(cfg.goldenDict);
          setEndpoints(cfg.endpoints);
        }
        pushToast(
          "success",
          "Конфигурация шины импортирована",
          `Правил ФЛК: ${cfg.mappingRules.length} · Словарь НСИ: ${cfg.goldenDict.length} · Эндпоинтов: ${cfg.endpoints.length}`
        );
      } catch (err) {
        pushToast(
          "error",
          "Ошибка импорта конфигурации",
          err instanceof Error ? err.message : "Выберите корректный JSON-файл конфигурации"
        );
      }
    },
    [applyLiveRecompute, pushToast]
  );

  const importCsvFile = useCallback(
    (fileName: string, text: string) => {
      const snap = stateRef.current;
      if (snap.dataMode === "live") {
        const encoded = new TextEncoder().encode(text).buffer;
        ingestBufferInLive(fileName, encoded);
        return;
      }

      const runId = `CSV-${String(snap.runsHistory.length + 1).padStart(3, "0")}`;
      const rawParsed = parseUploadedCsv(text, runId, snap.mappingRules);
      if (rawParsed.length === 0) {
        pushToast("error", "Файл CSV пуст", "Проверьте формат или скачайте шаблон");
        return;
      }

      // Учитываем реальное состояние шлюзов ФГИС (при сбое 503 валидные строки уходят в Буфер ожидания!)
      const downSet = new Set(snap.gisNodes.filter((g) => g.health === "down").map((g) => g.id));
      const parsed = rawParsed.map((d) =>
        d.status === "delivered" && downSet.has(d.gisId)
          ? { ...d, status: "queued" as DocStatus, receiptUuid: undefined, signedAt: undefined }
          : d
      );

      const delivByGis: Record<GisId, number> = { zerno: 0, semena: 0, zemlya: 0, vetis: 0 };
      const queuedByGis: Record<GisId, number> = { zerno: 0, semena: 0, zemlya: 0, vetis: 0 };
      const errByGis: Record<GisId, number> = { zerno: 0, semena: 0, zemlya: 0, vetis: 0 };
      const byGis: Record<GisId, number> = { zerno: 0, semena: 0, zemlya: 0, vetis: 0 };

      parsed.forEach((d) => {
        byGis[d.gisId] += 1;
        if (d.status === "delivered") delivByGis[d.gisId] += 1;
        else if (d.status === "queued") queuedByGis[d.gisId] += 1;
        else errByGis[d.gisId] += 1;
      });

      const deliv = parsed.filter((d) => d.status === "delivered").length;
      const queued = parsed.filter((d) => d.status === "queued").length;
      const errs = parsed.filter((d) => d.status === "error").length;

      const nextGis = snap.gisNodes.map((g) => ({
        ...g,
        deliveredCount: g.deliveredCount + delivByGis[g.id],
        queuedCount: g.queuedCount + queuedByGis[g.id],
        errorCount: g.errorCount + errByGis[g.id],
      }));

      setGisNodes(nextGis);
      setEndpoints((prev) =>
        prev.map((ep) =>
          ep.gisId
            ? {
                ...ep,
                docsToday: ep.docsToday + delivByGis[ep.gisId],
                queuedCount: ep.queuedCount + queuedByGis[ep.gisId],
              }
            : ep
        )
      );
      setTransfers((prev) =>
        prev.map((t) => {
          const add = t.targetGis.reduce((acc, gid) => acc + delivByGis[gid], 0);
          const updated = add > 0 ? { ...t, totalTransferred: t.totalTransferred + add, lastSyncAt: "Только что" } : t;
          return deriveTransferState(updated, snap.sources, nextGis);
        })
      );
      setHourlyData((prevH) => {
        if (prevH.length === 0) return prevH;
        const next = [...prevH];
        const last = { ...next[next.length - 1] };
        last.zerno += delivByGis.zerno;
        last.semena += delivByGis.semena;
        last.zemlya += delivByGis.zemlya;
        last.vetis += delivByGis.vetis;
        next[next.length - 1] = last;
        return next;
      });

      setDocs((prev) => [...parsed, ...prev]);
      setRunsHistory((prev) => [
        {
          id: runId,
          label: `Импорт CSV: ${fileName}`,
          origin: "csv_upload",
          profile,
          mode: "batch",
          totalRows: parsed.length,
          delivered: deliv,
          queued,
          errors: errs,
          speedPerSec: parsed.length,
          durationSec: 1,
          byGis,
          startedAt: `Сейчас, ${new Date().toTimeString().slice(0, 5)}`,
        },
        ...prev,
      ]);
      setRegistryTab("docs");
      setDocFilterRunId(runId);
      setDocFilterStatus("all");
      pushEvent({
        tag: errs > 0 ? "ФЛК" : queued > 0 ? "БУФЕР" : "КВИТАНЦИЯ",
        count: parsed.length,
        message: `Импорт ${fileName}: ${parsed.length} строк (доставлено ${deliv}, в буфере ${queued}, карантин ФЛК ${errs}).`,
      });
      pushToast(
        "success",
        `Файл ${fileName} обработан`,
        `В ФГИС: ${deliv}${queued > 0 ? ` · В буфере: ${queued}` : ""} · Карантин ФЛК: ${errs}`
      );
    },
    [ingestBufferInLive, profile, pushEvent, pushToast]
  );

  const mapNsiForDoc = useCallback(
    (raw1cValue: string, gisId: GisId, canonicalCode: string, canonicalLabel: string) => {
      const cleaned = raw1cValue.trim();
      if (!cleaned || !canonicalCode) return;
      const snap = stateRef.current;
      const time = nowTimeStr();
      const keyNorm = cleaned.toLowerCase();
      const filteredDict = snap.goldenDict.filter(
        (g) => !(g.gisId === gisId && g.raw1cValue.trim().toLowerCase() === keyNorm)
      );
      const newEntry: GoldenDictEntry = {
        id: `gd-drawer-${Date.now()}`,
        raw1cValue: cleaned,
        canonicalCode,
        canonicalLabel,
        gisId,
        usageCount: 1,
        learnedAt: time,
        source: "operator",
      };
      const nextDict = [newEntry, ...filteredDict];

      if (snap.dataMode === "live") {
        const prevQuar = snap.docs.filter((d) => d.status === "error").length;
        const res = applyLiveRecompute({ goldenDict: nextDict });
        const healed = Math.max(0, prevQuar - res.stats.quarantine);
        pushEvent({
          tag: "ФЛК",
          gisId,
          count: healed,
          message: `НСИ из инспектора: «${cleaned}» → ${canonicalCode} (${canonicalLabel}). Снято с карантина: ${healed} док.`,
        });
        pushToast(
          "success",
          `Привязано к НСИ: ${canonicalCode}`,
          healed > 0
            ? `Снято с карантина ${healed} док. · правило сохранено в Единый словарь`
            : "Правило сохранено в Единый словарь (проверьте остальные поля документа)"
        );
        return;
      }

      setGoldenDict(nextDict);
      setDocs((prev) =>
        prev.map((d) =>
          d.gisId === gisId && d.cultureOrProduct.trim().toLowerCase() === keyNorm
            ? { ...d, canonicalCode, canonicalLabel }
            : d
        )
      );
      pushToast("success", `Привязано к НСИ: ${canonicalCode}`, `${cleaned} → ${canonicalLabel}`);
    },
    [applyLiveRecompute, pushEvent, pushToast]
  );

  const updateDocFieldAndSend = useCallback(
    (docId: string, patch: DocFieldPatch) => {
      const snap = stateRef.current;
      const targetDoc = snap.docs.find((d) => d.id === docId);
      if (!targetDoc) return;

      // В рабочем режиме применяем патч ко всем 9 полям rawSource и ЧЕСТНО перепроверяем все правила ФЛК!
      if (snap.dataMode === "live") {
        const prevCount =
          targetDoc.flkViolations?.length ?? (targetDoc.flkError ? 1 : 0);

        const nextRaw = {
          ...(targetDoc.rawSource ?? {
            rowIndex: 0,
            docNumber: targetDoc.docNumber,
            docDate: targetDoc.docDate,
            profile: targetDoc.profile,
            gisTarget: targetDoc.gisId,
            entityType: targetDoc.entityType,
            cultureOrProduct: targetDoc.cultureOrProduct,
            weightKg: targetDoc.weightKg,
            moistureOrTemp: targetDoc.moistureOrTemp,
            vehiclePlate: targetDoc.vehiclePlate,
            fieldOrSite: targetDoc.fieldOrSite,
            receiverInn: targetDoc.receiverInn,
            tareExpiry: targetDoc.tareExpiry,
            quarantineUntil: targetDoc.quarantineUntil,
          }),
          ...(patch.vehiclePlate !== undefined ? { vehiclePlate: patch.vehiclePlate } : {}),
          ...(patch.moistureOrTemp !== undefined ? { moistureOrTemp: patch.moistureOrTemp } : {}),
          ...(patch.cultureOrProduct !== undefined ? { cultureOrProduct: patch.cultureOrProduct } : {}),
          ...(patch.fieldOrSite !== undefined ? { fieldOrSite: patch.fieldOrSite } : {}),
          ...(patch.weightKg !== undefined ? { weightKg: patch.weightKg } : {}),
          ...(patch.receiverInn !== undefined ? { receiverInn: patch.receiverInn } : {}),
          ...(patch.docDate !== undefined ? { docDate: patch.docDate } : {}),
          ...(patch.tareExpiry !== undefined ? { tareExpiry: patch.tareExpiry } : {}),
          ...(patch.quarantineUntil !== undefined ? { quarantineUntil: patch.quarantineUntil } : {}),
        };

        const patchedDocs = snap.docs.map((d) =>
          d.id === docId ? { ...d, ...patch, rawSource: nextRaw } : d
        );
        const res = applyLiveRecompute({ docs: patchedDocs });
        const updatedDoc = res.docs.find((d) => d.id === docId);
        const nextCount =
          updatedDoc?.flkViolations?.length ?? (updatedDoc?.flkError ? 1 : 0);

        if (updatedDoc?.status === "error") {
          if (prevCount > nextCount && nextCount > 0) {
            pushEvent({
              tag: "ФЛК",
              gisId: targetDoc.gisId,
              message: `${targetDoc.docNumber}: исправлено ${prevCount - nextCount} из ${prevCount} ошибок ФЛК, осталось ${nextCount} (${updatedDoc.flkError?.code ?? "ФЛК"}).`,
            });
            pushToast(
              "info",
              `Часть ошибок исправлена (осталось ${nextCount})`,
              `Следующая: ${updatedDoc.flkError?.code ?? "ФЛК"} — ${updatedDoc.flkError?.message ?? ""}`
            );
          } else {
            pushEvent({
              tag: "ФЛК",
              gisId: targetDoc.gisId,
              message: `${targetDoc.docNumber}: повторная проверка ФЛК выявила ошибку ${updatedDoc.flkError?.code ?? "ФЛК"} — документ остался в карантине.`,
            });
            pushToast(
              "error",
              `Ошибка ФЛК не устранена (${updatedDoc.flkError?.code ?? "ФЛК"})`,
              updatedDoc.flkError?.message ?? "Проверьте введённое значение"
            );
          }
        } else {
          pushEvent({
            tag: "КВИТАНЦИЯ",
            gisId: targetDoc.gisId,
            count: 1,
            message: `${targetDoc.docNumber}: исправлен, прошёл все проверки ФЛК и готов к выгрузке пакета.`,
          });
          pushToast(
            "success",
            `${targetDoc.docNumber} прошёл ФЛК`,
            "Документ переведён в валидные и готов к экспорту XML/JSON и Write-Back"
          );
        }
        return;
      }

      const time = nowTimeStr();
      const gisNode = snap.gisNodes.find((g) => g.id === targetDoc.gisId);
      const isDown = gisNode?.health === "down";
      const wasQueued = targetDoc.status === "queued";
      const wasError = targetDoc.status === "error";
      const receipt = isDown
        ? undefined
        : `${targetDoc.gisId.toUpperCase()}-2026-${Math.floor(100000 + Math.random() * 899999)}`;

      setDocs((prev) =>
        prev.map((d) => {
          if (d.id !== docId) return d;
          const nextPlate = patch.vehiclePlate !== undefined ? normalizePlate(patch.vehiclePlate) : d.vehiclePlate;
          const nextWeight = patch.weightKg !== undefined ? patch.weightKg : d.weightKg;
          return {
            ...d,
            ...patch,
            vehiclePlate: nextPlate,
            weightKg: nextWeight,
            weightDisplay: d.entityType === "Поле" ? d.weightDisplay : `${(nextWeight / 1000).toFixed(2)} т`,
            status: isDown ? "queued" : "delivered",
            flkError: undefined,
            flkViolations: [],
            receiptUuid: receipt,
            signedAt: isDown ? undefined : time,
          };
        })
      );

      setGisNodes((prev) =>
        prev.map((g) =>
          g.id === targetDoc.gisId
            ? {
                ...g,
                deliveredCount: isDown ? g.deliveredCount : g.deliveredCount + 1,
                queuedCount: isDown
                  ? wasQueued
                    ? g.queuedCount
                    : g.queuedCount + 1
                  : wasQueued
                    ? Math.max(0, g.queuedCount - 1)
                    : g.queuedCount,
                errorCount: wasError ? Math.max(0, g.errorCount - 1) : g.errorCount,
              }
            : g
        )
      );

      setEndpoints((prev) =>
        prev.map((ep) =>
          ep.gisId === targetDoc.gisId
            ? {
                ...ep,
                docsToday: isDown ? ep.docsToday : ep.docsToday + 1,
                queuedCount: isDown
                  ? wasQueued
                    ? ep.queuedCount
                    : ep.queuedCount + 1
                  : wasQueued
                    ? Math.max(0, ep.queuedCount - 1)
                    : ep.queuedCount,
              }
            : ep
        )
      );

      const relTransfer = snap.transfers.find((t) => t.targetGis.includes(targetDoc.gisId));
      if (relTransfer) {
        setTransfers((prev) =>
          prev.map((t) =>
            t.id === relTransfer.id
              ? {
                  ...t,
                  totalTransferred: isDown ? t.totalTransferred : t.totalTransferred + 1,
                  flkPassPct: Math.min(99.9, Number((t.flkPassPct + 0.1).toFixed(1))),
                  lastSyncAt: "Только что",
                  logs: [
                    {
                      time,
                      level: "ИНФО",
                      message: isDown
                        ? `Исправленный ${targetDoc.docNumber} помещён в буфер ожидания (${gisNode?.fullName}).`
                        : `Исправленный ${targetDoc.docNumber} подписан УКЭП и доставлен в ${gisNode?.fullName} (квитанция ${receipt}).`,
                    },
                    ...t.logs.slice(0, 11),
                  ],
                }
              : t
          )
        );
      }

      if (!isDown) {
        setHourlyData((prevH) => {
          if (prevH.length === 0) return prevH;
          const next = [...prevH];
          const last = { ...next[next.length - 1] };
          last[targetDoc.gisId] += 1;
          next[next.length - 1] = last;
          return next;
        });
      }

      pushEvent({
        tag: isDown ? "БУФЕР" : "КВИТАНЦИЯ",
        transferId: relTransfer?.id,
        transferCode: relTransfer?.code,
        gisId: targetDoc.gisId,
        count: 1,
        message: isDown
          ? `${targetDoc.docNumber} исправлен и поставлен в буфер ожидания (${gisNode?.fullName}).`
          : `${targetDoc.docNumber} подписан УКЭП и доставлен в ${gisNode?.fullName} · квитанция записана в 1С.`,
      });
      pushToast(
        "success",
        isDown ? "Исправлено и поставлено в буфер" : "Подписано УКЭП и доставлено в ФГИС",
        isDown ? "Документ уйдёт автоматически после восстановления шлюза" : "Квитанция записана в регистр 1С"
      );
    },
    [applyLiveRecompute, pushEvent, pushToast]
  );

  const applyDocSafeAutofixes = useCallback(
    (docId: string): number => {
      const snap = stateRef.current;
      const targetDoc = snap.docs.find((d) => d.id === docId);
      if (!targetDoc) return 0;
      const violations = targetDoc.flkViolations ?? (targetDoc.flkError ? [targetDoc.flkError] : []);
      const safeList = violations.filter(
        (v) =>
          (v.fixKind === "safe_auto" || v.autoFixable === true) &&
          v.suggestedFixValue !== undefined
      );
      if (safeList.length === 0) {
        pushToast(
          "info",
          "Нет безопасных автоисправлений",
          "Ошибки этого документа требуют ввода реальных данных или привязки НСИ"
        );
        return 0;
      }
      const patch: DocFieldPatch = {};
      for (const v of safeList) {
        if (v.field === "vehiclePlate") patch.vehiclePlate = String(v.suggestedFixValue);
        if (v.field === "receiverInn") patch.receiverInn = String(v.suggestedFixValue);
        if (v.field === "moistureOrTemp") patch.moistureOrTemp = Number(v.suggestedFixValue);
        if (v.field === "weightKg") patch.weightKg = Number(v.suggestedFixValue);
        if (v.field === "fieldOrSite") patch.fieldOrSite = String(v.suggestedFixValue);
        if (v.field === "cultureOrProduct") patch.cultureOrProduct = String(v.suggestedFixValue);
      }
      updateDocFieldAndSend(docId, patch);
      return safeList.length;
    },
    [pushToast, updateDocFieldAndSend]
  );

  const bulkAutofixAndSend = useCallback(
    (docIds?: string[]): BulkAutofixReport => {
      const snap = stateRef.current;
      const targetDocs = docIds
        ? snap.docs.filter((d) => docIds.includes(d.id) && d.status === "error")
        : snap.docs.filter((d) => d.status === "error");

      if (targetDocs.length === 0) {
        return { totalChecked: 0, healedCount: 0, partialCount: 0, manualOnlyCount: 0 };
      }

      const idSet = new Set(targetDocs.map((d) => d.id));

      // В рабочем режиме применяем ТОЛЬКО безопасные детерминированные автоисправления (safe_auto) — без выдумывания номеров и цифр!
      if (snap.dataMode === "live") {
        let manualOnlyCount = 0;
        const prevCounts = new Map<string, number>();

        const patchedDocs = snap.docs.map((d) => {
          if (!idSet.has(d.id) || d.status !== "error") return d;
          const violations = d.flkViolations ?? (d.flkError ? [d.flkError] : []);
          prevCounts.set(d.id, violations.length);
          const safeList = violations.filter(
            (v) =>
              (v.fixKind === "safe_auto" || v.autoFixable === true) &&
              v.suggestedFixValue !== undefined
          );
          if (safeList.length === 0) {
            manualOnlyCount += 1;
            return d;
          }
          const nextRaw = {
            ...(d.rawSource ?? {
              rowIndex: 0,
              docNumber: d.docNumber,
              docDate: d.docDate,
              profile: d.profile,
              gisTarget: d.gisId,
              entityType: d.entityType,
              cultureOrProduct: d.cultureOrProduct,
              weightKg: d.weightKg,
              moistureOrTemp: d.moistureOrTemp,
              vehiclePlate: d.vehiclePlate,
              fieldOrSite: d.fieldOrSite,
              receiverInn: d.receiverInn,
              tareExpiry: d.tareExpiry,
              quarantineUntil: d.quarantineUntil,
            }),
          };
          for (const v of safeList) {
            if (v.field === "vehiclePlate") nextRaw.vehiclePlate = String(v.suggestedFixValue);
            if (v.field === "receiverInn") nextRaw.receiverInn = String(v.suggestedFixValue);
            if (v.field === "moistureOrTemp") nextRaw.moistureOrTemp = Number(v.suggestedFixValue);
            if (v.field === "cultureOrProduct") nextRaw.cultureOrProduct = String(v.suggestedFixValue);
            if (v.field === "fieldOrSite") nextRaw.fieldOrSite = String(v.suggestedFixValue);
            if (v.field === "weightKg") nextRaw.weightKg = Number(v.suggestedFixValue);
          }
          return { ...d, rawSource: nextRaw };
        });

        if (manualOnlyCount === targetDocs.length) {
          pushToast(
            "info",
            "Автофикс не применялся: нужен ручной разбор",
            `Все ${targetDocs.length} док. содержат нарушения (НСИ, ИНН, госномер, влажность/температура), которые нельзя подменять автоматически`
          );
          return {
            totalChecked: targetDocs.length,
            healedCount: 0,
            partialCount: 0,
            manualOnlyCount,
          };
        }

        const res = applyLiveRecompute({ docs: patchedDocs });
        let healedCount = 0;
        let partialCount = 0;
        for (const d of res.docs) {
          if (!idSet.has(d.id)) continue;
          const prevCnt = prevCounts.get(d.id) ?? 1;
          const nextCnt = d.flkViolations?.length ?? (d.flkError ? 1 : 0);
          if (d.status !== "error") {
            healedCount += 1;
          } else if (nextCnt < prevCnt) {
            partialCount += 1;
          }
        }

        const stillInQuarantine = targetDocs.length - healedCount;
        pushEvent({
          tag: "ФЛК",
          count: healedCount,
          message: `Безопасный пакетный автофикс (${targetDocs.length} док.): вышли из карантина ${healedCount}, частично исправлено ${partialCount}, требуют ручного разбора ${stillInQuarantine}.`,
        });
        pushToast(
          healedCount > 0 ? "success" : "info",
          `Безопасный автофикс: +${healedCount} валидных`,
          stillInQuarantine > 0
            ? `${partialCount > 0 ? `Частично: ${partialCount} · ` : ""}На ручной разбор осталось ${stillInQuarantine} док. (НСИ, замеры, ИНН)`
            : "Все выбранные документы прошли ФЛК без искажения данных"
        );
        return {
          totalChecked: targetDocs.length,
          healedCount,
          partialCount,
          manualOnlyCount,
        };
      }

      // Демо-режим: считаем дельты ВНЕ updater-а setDocs (без гонки React 19 StrictMode!)
      const time = nowTimeStr();
      const deliveredByGis: Record<GisId, number> = { zerno: 0, semena: 0, zemlya: 0, vetis: 0 };
      const queuedByGis: Record<GisId, number> = { zerno: 0, semena: 0, zemlya: 0, vetis: 0 };
      const fixedByGis: Record<GisId, number> = { zerno: 0, semena: 0, zemlya: 0, vetis: 0 };

      for (const d of targetDocs) {
        const g = snap.gisNodes.find((x) => x.id === d.gisId);
        const isDown = g?.health === "down";
        fixedByGis[d.gisId] += 1;
        if (isDown) queuedByGis[d.gisId] += 1;
        else deliveredByGis[d.gisId] += 1;
      }

      const nextDocs = snap.docs.map((d) => {
        if (!idSet.has(d.id) || d.status !== "error") return d;
        const g = snap.gisNodes.find((x) => x.id === d.gisId);
        const isDown = g?.health === "down";
        const patch: Partial<DocRecord> = {};
        if (d.flkError && d.flkError.suggestedFixValue !== undefined) {
          const f = d.flkError.field;
          if (f === "vehiclePlate") patch.vehiclePlate = String(d.flkError.suggestedFixValue);
          if (f === "moistureOrTemp") patch.moistureOrTemp = Number(d.flkError.suggestedFixValue);
          if (f === "cultureOrProduct") patch.cultureOrProduct = String(d.flkError.suggestedFixValue);
          if (f === "fieldOrSite") patch.fieldOrSite = String(d.flkError.suggestedFixValue);
          if (f === "weightKg") patch.weightKg = Number(d.flkError.suggestedFixValue);
        }
        return {
          ...d,
          ...patch,
          status: (isDown ? "queued" : "delivered") as DocStatus,
          flkError: undefined,
          flkViolations: [],
          receiptUuid: isDown
            ? undefined
            : `УКЭП-${d.gisId.toUpperCase()}-${Math.floor(100000 + Math.random() * 899999)}`,
          signedAt: isDown ? undefined : time,
        };
      });

      setDocs(nextDocs);

      setGisNodes((prev) =>
        prev.map((g) => ({
          ...g,
          deliveredCount: g.deliveredCount + deliveredByGis[g.id],
          queuedCount: g.queuedCount + queuedByGis[g.id],
          errorCount: Math.max(0, g.errorCount - fixedByGis[g.id]),
        }))
      );
      setEndpoints((prev) =>
        prev.map((ep) =>
          ep.gisId
            ? {
                ...ep,
                docsToday: ep.docsToday + deliveredByGis[ep.gisId],
                queuedCount: ep.queuedCount + queuedByGis[ep.gisId],
              }
            : ep
        )
      );
      setTransfers((prev) =>
        prev.map((t) => {
          const add = t.targetGis.reduce((acc, gid) => acc + deliveredByGis[gid], 0);
          if (add === 0) return t;
          return {
            ...t,
            totalTransferred: t.totalTransferred + add,
            flkPassPct: Math.min(99.9, Number((t.flkPassPct + 0.2).toFixed(1))),
            lastSyncAt: "Только что",
            logs: [
              {
                time,
                level: "ИНФО",
                message: `Пакетно исправлено и подписано УКЭП (МЧД 003): +${add} док. из Карантина.`,
              },
              ...t.logs.slice(0, 11),
            ],
          };
        })
      );

      setHourlyData((prevH) => {
        if (prevH.length === 0) return prevH;
        const next = [...prevH];
        const last = { ...next[next.length - 1] };
        last.zerno += deliveredByGis.zerno;
        last.semena += deliveredByGis.semena;
        last.zemlya += deliveredByGis.zemlya;
        last.vetis += deliveredByGis.vetis;
        next[next.length - 1] = last;
        return next;
      });

      const fixedCount = targetDocs.length;
      pushEvent({
        tag: "ПОДПИСЬ",
        count: fixedCount,
        message: `Пакетно исправлено и подписано УКЭП (КриптоПро DSS): ${fixedCount} док. из Карантина.`,
      });
      pushToast(
        "success",
        `Пакетно подписано и отправлено: ${fixedCount}`,
        "КриптоПро DSS (МЧД 003) · квитанции возвращены в 1С"
      );
      return {
        totalChecked: fixedCount,
        healedCount: fixedCount,
        partialCount: 0,
        manualOnlyCount: 0,
      };
    },
    [applyLiveRecompute, pushEvent, pushToast]
  );

  const navigateToRegistryFiltered = useCallback(
    (opts: { status?: DocStatus | "all"; gis?: GisId | "all"; runId?: string | null }) => {
      setRegistryTab("docs");
      setDocFilterStatus(opts.status ?? "all");
      setDocFilterGis(opts.gis ?? "all");
      setDocFilterRunId(opts.runId ?? null);
      setDocSearch("");
      setScreen("registry");
    },
    []
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const triggerNotificationAction = useCallback((notif: BellNotification) => {
    setNotifications((prev) => prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n)));
    if (!notif.action) return;
    if (notif.action.targetScreen === "registry") {
      setRegistryTab("docs");
      setDocFilterStatus(notif.action.filterStatus ?? "all");
      setDocFilterGis(notif.action.filterGis ?? "all");
      setDocFilterRunId(null);
      setDocSearch("");
    }
    setScreen(notif.action.targetScreen);
  }, []);

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);
  const topProgressBusy = useMemo(
    () =>
      pingingEndpointId !== null ||
      syncingODataEndpointId !== null ||
      runStatus === "running" ||
      transfers.some((t) => t.status === "syncing"),
    [pingingEndpointId, syncingODataEndpointId, runStatus, transfers]
  );

  const value: AgroContextValue = {
    dataMode,
    setDataMode,
    resetLiveWorkspace,
    liveOrgProfile,
    updateLiveOrgProfile,
    importRealFile,
    loadSample1CFile,
    exportPackage,
    downloadAgroRentgenReport,
    importBusConfig,
    flkThresholds,
    updateFlkThresholds,
    resetFlkThresholds,
    odataPollIntervalSec,
    setOdataPollIntervalSec,
    odataAutoWriteBack,
    setOdataAutoWriteBack,
    odataLastPollAt,
    theme,
    toggleTheme,
    screen,
    setScreen,
    profile,
    setProfile,
    commandOpen,
    setCommandOpen,
    diagnosticsOpen,
    setDiagnosticsOpen,
    createTransferOpen,
    setCreateTransferOpen,
    mchdModalOpen,
    setMchdModalOpen,
    shortcutsOpen,
    setShortcutsOpen,
    topProgressBusy,
    engineLive,
    setEngineLive,
    toggleEngineLive,
    liveTailOpen,
    setLiveTailOpen,
    liveTailPaused,
    setLiveTailPaused,
    liveTailEvents: eventLogs,
    eventLogs,
    clearLiveTail,
    transfers,
    selectedTransferId,
    setSelectedTransferId,
    activeTransferId: selectedTransferId,
    setActiveTransferId: setSelectedTransferId,
    syncTransferNow,
    toggleTransferPause,
    replayOutboxForGis,
    deleteTransfer,
    addTransfer,
    endpoints,
    pingingEndpointId,
    syncingODataEndpointId,
    pingEndpoint,
    testEndpoint: pingEndpoint,
    pullFromODataEndpoint,
    pushWriteBackTo1C,
    addEndpoint,
    updateEndpoint,
    deleteEndpoint,
    sources,
    gisNodes,
    toggleSourceEnabled,
    toggleGisEnabled,
    setGisHealth,
    toggleGisOutage,
    activeGisCount,
    healthyGisCount,
    volumePreset,
    setVolumePreset,
    runMode,
    setRunMode,
    runStatus,
    processedRows,
    liveSpeedPerSec,
    startOrResumeRun,
    pauseRun,
    resetRun,
    hourlyData,
    throughputSeries,
    templateId,
    setTemplateId,
    sandboxInput,
    setSandboxField,
    applySandboxPreset,
    mappingRules,
    toggleMappingRule,
    enableMappingRule,
    livePayloads,
    nsiConflicts,
    updateConflictSelection,
    resolveNsiConflict,
    mapNsiForDoc,
    goldenDict,
    addGoldenDictEntry,
    deleteGoldenDictEntry,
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
    updateDocFieldAndSend,
    fixAndResendDoc: updateDocFieldAndSend,
    applyDocSafeAutofixes,
    bulkAutofixAndSend,
    fixAllErrors: bulkAutofixAndSend,
    navigateToRegistryFiltered,
    notifications,
    unreadCount,
    bellShakeKey,
    markAllNotificationsRead,
    triggerNotificationAction,
    toasts,
    dismissToast,
  };

  return <AgroContext.Provider value={value}>{children}</AgroContext.Provider>;
}

export function useAgro() {
  const ctx = useContext(AgroContext);
  if (!ctx) throw new Error("useAgro must be used inside AgroProvider");
  return ctx;
}
