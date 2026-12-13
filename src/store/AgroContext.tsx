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
  SANDBOX_PRESETS,
} from "@/data/seedData";
import { INITIAL_ENDPOINTS, INITIAL_TRANSFERS } from "@/data/transferSeed";
import { normalizePlate, runTransformPipeline, type TargetPayload } from "@/engine/transformEngine";
import type {
  BellNotification,
  DocRecord,
  DocStatus,
  EndpointConfig,
  FarmProfile,
  GisHealth,
  GisId,
  GisNodeState,
  GoldenDictEntry,
  HourlyPoint,
  MappingRule,
  NsiConflictItem,
  RunHistoryItem,
  RunMode,
  RunStatus,
  SandboxInputRow,
  ScreenId,
  SourceId,
  SourceNodeState,
  TemplateId,
  TransferPipeline,
  VolumePreset,
} from "@/types/etl";

export interface ToastItem {
  id: string;
  tone: "success" | "warning" | "error" | "info";
  title: string;
  subtitle?: string;
}

export type LiveTailTag = "CDC" | "FLK" | "DSS" | "WRITE-BACK" | "OUTBOX";

export interface LiveTailEvent {
  id: string;
  time: string;
  tag: LiveTailTag;
  message: string;
  gisId?: GisId;
}

interface AgroContextValue {
  // Navigation, Profile & Global Modals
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

  // Live Tail Console
  liveTailOpen: boolean;
  setLiveTailOpen: (v: boolean) => void;
  liveTailPaused: boolean;
  setLiveTailPaused: (v: boolean) => void;
  liveTailEvents: LiveTailEvent[];
  clearLiveTail: () => void;

  // Transfers & Endpoints (Yandex Data Transfer Model)
  transfers: TransferPipeline[];
  activeTransferId: string | null;
  setActiveTransferId: (id: string | null) => void;
  syncTransferNow: (transferId: string) => void;
  toggleTransferPause: (transferId: string) => void;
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
  pingEndpoint: (endpointId: string) => void;
  addEndpoint: (ep: Omit<EndpointConfig, "id" | "lastCheckedAt" | "docsToday" | "queuedCount" | "status" | "latencyMs">) => void;

  // Sources, GIS Gateways & Diagnostics Load/Failover Engine
  sources: SourceNodeState[];
  gisNodes: GisNodeState[];
  toggleSourceEnabled: (id: SourceId) => void;
  toggleGisEnabled: (id: GisId) => void;
  setGisHealth: (id: GisId, health: GisHealth) => void;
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

  // Schemas & NSI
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
  goldenDict: GoldenDictEntry[];

  // Registry & Quarantine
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
  updateDocFieldAndSend: (
    docId: string,
    patch: Partial<Pick<DocRecord, "vehiclePlate" | "moistureOrTemp" | "cultureOrProduct" | "fieldOrSite" | "weightKg">>
  ) => void;
  bulkAutofixAndSend: (docIds: string[]) => number;
  navigateToRegistryFiltered: (opts: {
    status?: DocStatus | "all";
    gis?: GisId | "all";
    runId?: string | null;
  }) => void;

  // Notifications (@keyline/bell) & Toasts
  notifications: BellNotification[];
  unreadCount: number;
  bellShakeKey: number;
  markAllNotificationsRead: () => void;
  triggerNotificationAction: (notif: BellNotification) => void;
  toasts: ToastItem[];
  dismissToast: (id: string) => void;
}

const INITIAL_LIVE_TAIL: LiveTailEvent[] = [
  { id: "lt-1", time: "14:22:18", tag: "WRITE-BACK", gisId: "zerno", message: "СДИЗ-RU-23-99481204 записан в регистр 1С:Агрокомплекс (9 ms)" },
  { id: "lt-2", time: "14:22:14", tag: "DSS", gisId: "zerno", message: "КриптоПро DSS: пакетная подпись УКЭП + МЧД 003 (14 док., 68 ms)" },
  { id: "lt-3", time: "14:22:09", tag: "CDC", gisId: "vetis", message: "TRF-02 Saga: -40.0 т Зерно → +40.0 т ВетИС МТФ-2 (STK-9921) OK" },
  { id: "lt-4", time: "14:21:58", tag: "FLK", gisId: "zerno", message: "ФЛК-309 перехват: влажность 16.8% > 14.5% (СДИЗ-2026-04178 → Карантин)" },
  { id: "lt-5", time: "14:21:42", tag: "CDC", gisId: "zemlya", message: "ЕФИС ЗСН: синхронизирован контур Поле №14 (КН 23:15:0401001:48, 84 ms)" },
];

const AgroContext = createContext<AgroContextValue | null>(null);

export function AgroProvider({ children }: { children: React.ReactNode }) {
  const [screen, setScreen] = useState<ScreenId>("transfers");
  const [profile, setProfileState] = useState<FarmProfile>("all");
  const [commandOpen, setCommandOpen] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [createTransferOpen, setCreateTransferOpen] = useState(false);
  const [mchdModalOpen, setMchdModalOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [liveTailOpen, setLiveTailOpen] = useState(false);
  const [liveTailPaused, setLiveTailPaused] = useState(false);
  const [liveTailEvents, setLiveTailEvents] = useState<LiveTailEvent[]>(INITIAL_LIVE_TAIL);

  // Transfers & Endpoints
  const [transfers, setTransfers] = useState<TransferPipeline[]>(INITIAL_TRANSFERS);
  const [activeTransferId, setActiveTransferId] = useState<string | null>(null);
  const [endpoints, setEndpoints] = useState<EndpointConfig[]>(INITIAL_ENDPOINTS);
  const [pingingEndpointId, setPingingEndpointId] = useState<string | null>(null);

  // Sources, GIS & Load Engine
  const [sources, setSources] = useState<SourceNodeState[]>(INITIAL_SOURCES);
  const [gisNodes, setGisNodes] = useState<GisNodeState[]>(INITIAL_GIS);
  const [volumePreset, setVolumePreset] = useState<VolumePreset>(25000);
  const [runMode, setRunMode] = useState<RunMode>("batch");
  const [runStatus, setRunStatus] = useState<RunStatus>("idle");
  const [processedRows, setProcessedRows] = useState<number>(0);
  const [hourlyData, setHourlyData] = useState<HourlyPoint[]>(INITIAL_HOURLY);

  // Schemas & NSI
  const [templateId, setTemplateIdState] = useState<TemplateId>("grain_shipment");
  const [sandboxInput, setSandboxInput] = useState<SandboxInputRow>(SANDBOX_PRESETS.grain_shipment.clean);
  const [mappingRules, setMappingRules] = useState<MappingRule[]>(INITIAL_MAPPING_RULES);
  const [nsiConflicts, setNsiConflicts] = useState<NsiConflictItem[]>(INITIAL_NSI_CONFLICTS);
  const [goldenDict, setGoldenDict] = useState<GoldenDictEntry[]>(INITIAL_GOLDEN_DICT);

  // Registry & Quarantine
  const [registryTab, setRegistryTab] = useState<"docs" | "runs">("docs");
  const [docs, setDocs] = useState<DocRecord[]>(INITIAL_DOCS);
  const [runsHistory, setRunsHistory] = useState<RunHistoryItem[]>(INITIAL_RUNS);
  const [docFilterStatus, setDocFilterStatus] = useState<DocStatus | "all">("all");
  const [docFilterGis, setDocFilterGis] = useState<GisId | "all">("all");
  const [docFilterRunId, setDocFilterRunId] = useState<string | null>(null);
  const [docSearch, setDocSearch] = useState<string>("");
  const [activeDrawerDocId, setActiveDrawerDocId] = useState<string | null>(null);

  // Notifications & Toasts
  const [notifications, setNotifications] = useState<BellNotification[]>(INITIAL_NOTIFICATIONS);
  const [bellShakeKey, setBellShakeKey] = useState<number>(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const runAccRef = useRef({
    delivered: 0,
    queued: 0,
    errors: 0,
    byGis: { zerno: 0, semena: 0, zemlya: 0, vetis: 0 } as Record<GisId, number>,
    startedMs: 0,
    runId: "",
    finalized: false,
  });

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

  const pushLiveTail = useCallback((tag: LiveTailTag, message: string, gisId?: GisId) => {
    const time = new Date().toTimeString().slice(0, 8);
    const id = `lt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setLiveTailEvents((prev) => [{ id, time, tag, message, gisId }, ...prev].slice(0, 40));
  }, []);

  const clearLiveTail = useCallback(() => {
    setLiveTailEvents([]);
  }, []);

  // Live Tail subtle background CDC stream when open & not paused
  useEffect(() => {
    if (!liveTailOpen || liveTailPaused) return;
    const SAMPLES: { tag: LiveTailTag; message: string; gisId: GisId }[] = [
      { tag: "CDC", gisId: "zerno", message: "1С OData delta: партия ячменя 38.4 т (КПП-1) → ФГИС «Зерно» (340 ms)" },
      { tag: "DSS", gisId: "zerno", message: "КриптоПро DSS: подписано 12 СДИЗ по МЧД 003 · реестр ФНС OK (64 ms)" },
      { tag: "WRITE-BACK", gisId: "vetis", message: "эВСД-МТФ2-884102 (молоко 12.8 т, 4.1°C) → регистр 1С обновлён (11 ms)" },
      { tag: "CDC", gisId: "zemlya", message: "ЕФИС ЗСН: подтверждён полигон Поле №14-Юг · 120.4 га (88 ms)" },
      { tag: "CDC", gisId: "semena", message: "ФГИС «Семеноводство»: списание 6.4 т элиты сорт «Вакула» OK (95 ms)" },
    ];
    let idx = 0;
    const t = window.setInterval(() => {
      const s = SAMPLES[idx % SAMPLES.length];
      idx += 1;
      pushLiveTail(s.tag, s.message, s.gisId);
    }, 4200);
    return () => window.clearInterval(t);
  }, [liveTailOpen, liveTailPaused, pushLiveTail]);

  // Global Keyboard-First shortcuts (Linear / Raycast style)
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
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target as HTMLElement | null)?.isContentEditable) {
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

  // Transfer actions
  const syncTransferNow = useCallback(
    (transferId: string) => {
      const target = transfers.find((t) => t.id === transferId);
      if (!target) return;
      setTransfers((prev) =>
        prev.map((t) => (t.id === transferId ? { ...t, status: "syncing" } : t))
      );
      pushToast("info", `Запущена синхронизация ${target.code}`, target.name);
      pushLiveTail("CDC", `Старт ручной синхронизации ${target.code} (${target.sourceLabels[0]})`, target.targetGis[0]);

      window.setTimeout(() => {
        const added = Math.floor(180 + Math.random() * 440);
        const nowTime = new Date().toTimeString().slice(0, 8);
        setTransfers((prev) =>
          prev.map((t) =>
            t.id === transferId
              ? {
                  ...t,
                  status: "active",
                  totalTransferred: t.totalTransferred + added,
                  lastSyncAt: "Только что",
                  lagMs: Math.max(180, Math.round(280 + Math.random() * 260)),
                  logs: [
                    {
                      time: nowTime,
                      level: "INFO",
                      message: `Ручная синхронизация: перенесено ${added} записей, Write-Back UUID подтверждён.`,
                    },
                    ...t.logs.slice(0, 7),
                  ],
                }
              : t
          )
        );
        setHourlyData((prevH) => {
          const next = [...prevH];
          const last = { ...next[next.length - 1] };
          target.targetGis.forEach((gid) => {
            last[gid] += Math.round(added / target.targetGis.length);
          });
          next[next.length - 1] = last;
          return next;
        });
        pushLiveTail("WRITE-BACK", `${target.code} завершён: +${added} записей, квитанции записаны в 1С`, target.targetGis[0]);
        pushToast("success", `${target.code} синхронизирован`, `Доставлено +${added} записей без двойного ввода`);
      }, 950);
    },
    [transfers, pushToast, pushLiveTail]
  );

  const toggleTransferPause = useCallback((transferId: string) => {
    setTransfers((prev) =>
      prev.map((t) =>
        t.id === transferId
          ? { ...t, status: t.status === "paused" ? "active" : "paused" }
          : t
      )
    );
  }, []);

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
      const codeNum = String(transfers.length + 1).padStart(2, "0");
      const code = `TRF-${codeNum}`;
      const nowTime = new Date().toTimeString().slice(0, 8);
      const created: TransferPipeline = {
        id: `trf-custom-${Date.now()}`,
        code,
        name: input.name,
        description: `Автоматическая репликация ${input.sourceLabel} → ${input.targetGis.length} ФГИС (${input.modeLabel})`,
        profile: input.profile,
        sourceLabels: [input.sourceLabel],
        targetGis: input.targetGis,
        mode: input.mode,
        modeLabel: input.modeLabel,
        status: "active",
        lagMs: input.mode === "batch" ? 740 : 310,
        rowsPerHour: input.mode === "batch" ? 4200 : 1850,
        totalTransferred: 1240,
        flkPassPct: input.strictFlk ? 99.6 : 97.4,
        lastSyncAt: "Только что",
        schedule: input.schedule,
        logs: [
          {
            time: nowTime,
            level: "INFO",
            message: `Пайплайн ${code} создан и активирован (${input.modeLabel}${input.strictFlk ? " · Pre-Flight ФЛК ON" : ""}).`,
          },
          {
            time: nowTime,
            level: "INFO",
            message: `Первичная репликация ${input.sourceLabel} → ${input.targetGis.length} ФГИС: 1 240 записей OK.`,
          },
        ],
      };
      setTransfers((prev) => [created, ...prev]);
      pushLiveTail("CDC", `Активирован новый трансфер ${code}: ${input.name}`, input.targetGis[0]);
      pushNotification({
        type: "success",
        title: `Создан пайплайн ${code}`,
        description: `${input.name} (${input.modeLabel})`,
        action: { label: "Открыть Трансферы →", targetScreen: "transfers" },
      });
      pushToast("success", `Пайплайн ${code} запущен`, `${input.sourceLabel} → ${input.targetGis.length} ФГИС`);
    },
    [transfers.length, pushLiveTail, pushNotification, pushToast]
  );

  // Endpoint actions
  const pingEndpoint = useCallback(
    (endpointId: string) => {
      const ep = endpoints.find((e) => e.id === endpointId);
      if (!ep) return;
      setPingingEndpointId(endpointId);
      window.setTimeout(() => {
        const ms = ep.status === "offline" ? 0 : Math.round((ep.kind === "source" ? 16 : 75) + Math.random() * 48);
        setEndpoints((prev) =>
          prev.map((e) =>
            e.id === endpointId
              ? { ...e, latencyMs: ms, lastCheckedAt: "Только что" }
              : e
          )
        );
        setPingingEndpointId(null);
        pushToast(
          ep.status === "offline" ? "error" : "success",
          ep.status === "offline" ? `${ep.name}: 503 нет ответа` : `${ep.name}: соединение OK`,
          ep.status === "offline" ? "Включён буфер Outbox" : `Handshake ${ms} мс · ${ep.authType}`
        );
      }, 520);
    },
    [endpoints, pushToast]
  );

  const addEndpoint = useCallback(
    (ep: Omit<EndpointConfig, "id" | "lastCheckedAt" | "docsToday" | "queuedCount" | "status" | "latencyMs">) => {
      const created: EndpointConfig = {
        ...ep,
        id: `ep-custom-${Date.now()}`,
        status: "connected",
        latencyMs: ep.kind === "source" ? 22 : 98,
        lastCheckedAt: "Только что",
        docsToday: 0,
        queuedCount: 0,
      };
      setEndpoints((prev) => [created, ...prev]);
      pushNotification({
        type: "success",
        title: `Подключён новый эндпоинт: ${ep.name}`,
        description: `${ep.protocol} · ${ep.host} (${ep.authType})`,
        action: { label: "Открыть Эндпоинты →", targetScreen: "endpoints" },
      });
      pushToast("success", "Эндпоинт создан и проверен", `${ep.name} (${ep.protocol})`);
    },
    [pushNotification, pushToast]
  );

  // Source & GIS Health
  const toggleSourceEnabled = useCallback((id: SourceId) => {
    setSources((prev) => prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)));
  }, []);

  const toggleGisEnabled = useCallback((id: GisId) => {
    setGisNodes((prev) => prev.map((g) => (g.id === id ? { ...g, enabled: !g.enabled } : g)));
  }, []);

  const setGisHealth = useCallback(
    (id: GisId, health: GisHealth) => {
      let drainedCount = 0;
      let gisName = "";

      setGisNodes((prev) =>
        prev.map((g) => {
          if (g.id !== id) return g;
          gisName = g.fullName;
          const nextLatency = health === "healthy" ? 105 : health === "throttled" ? 890 : 0;
          if (health === "healthy" && g.queuedCount > 0) {
            drainedCount = g.queuedCount;
            return {
              ...g,
              health,
              latencyMs: nextLatency,
              deliveredCount: g.deliveredCount + g.queuedCount,
              queuedCount: 0,
            };
          }
          return { ...g, health, latencyMs: nextLatency };
        })
      );

      // Sync target endpoint status & transfer status
      setEndpoints((prev) =>
        prev.map((e) =>
          e.gisId === id
            ? {
                ...e,
                status: health === "healthy" ? "connected" : health === "throttled" ? "throttled" : "offline",
                latencyMs: health === "healthy" ? 105 : health === "throttled" ? 890 : 0,
                queuedCount: health === "healthy" ? 0 : e.queuedCount + (health === "down" ? 185 : 42),
                lastCheckedAt: "Только что",
              }
            : e
        )
      );

      setTransfers((prev) =>
        prev.map((t) => {
          if (!t.targetGis.includes(id)) return t;
          const nowTime = new Date().toTimeString().slice(0, 8);
          return {
            ...t,
            status: health === "down" ? "degraded" : "active",
            logs: [
              {
                time: nowTime,
                level: health === "down" ? "ERROR" : health === "throttled" ? "WARN" : "INFO",
                message:
                  health === "down"
                    ? `Шлюз ${gisName} вернул 503 — включён Circuit Breaker + Outbox буфер.`
                    : health === "throttled"
                    ? `Rate Limit на ${gisName} — скорость адаптирована до 30%.`
                    : `Канал ${gisName} восстановлен — буфер Outbox выгружен без потерь.`,
              },
              ...t.logs.slice(0, 7),
            ],
          };
        })
      );

      if (health === "down") {
        pushNotification({
          type: "warning",
          title: `Шлюз ${gisName}: 503 (режим Outbox)`,
          description: "Включён Circuit Breaker: документы сохраняются в локальном буфере без потерь.",
          action: { label: "Проверить Эндпоинты →", targetScreen: "endpoints" },
        });
        pushToast("warning", `${gisName}: сбой 503`, "Включён Circuit Breaker и буфер Outbox");
      } else if (health === "throttled") {
        pushToast("warning", `${gisName}: троттлинг API`, "Rate Limiter снизил темп отправки до 30%");
      } else if (drainedCount > 0) {
        setDocs((prev) =>
          prev.map((d) =>
            d.gisId === id && d.status === "queued"
              ? {
                  ...d,
                  status: "delivered",
                  receiptUuid: `${id.toUpperCase()}-DRAIN-${Math.floor(100000 + Math.random() * 899999)}`,
                  signedAt: new Date().toTimeString().slice(0, 8),
                }
              : d
          )
        );
        pushToast("success", `Канал ${gisName} восстановлен`, `Выгружено из Outbox: ${drainedCount.toLocaleString("ru-RU")} док.`);
      } else {
        pushToast("success", `${gisName}: штатный режим`, "Канал активен, задержка в норме");
      }
    },
    [pushNotification, pushToast]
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
    const nextRunId = `RUN-2026-${String(843 + runsHistory.length).padStart(4, "0")}`;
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

  const gisNodesRef = useRef(gisNodes);
  gisNodesRef.current = gisNodes;
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const runModeRef = useRef(runMode);
  runModeRef.current = runMode;
  const volumeRef = useRef(volumePreset);
  volumeRef.current = volumePreset;
  const mappingRulesRef = useRef(mappingRules);
  mappingRulesRef.current = mappingRules;

  useEffect(() => {
    if (runStatus !== "running") return;
    const timer = window.setInterval(() => {
      const targetVol = volumeRef.current;
      const stepRows = Math.max(250, Math.round(targetVol / 20));

      setProcessedRows((prev) => {
        const remaining = targetVol - prev;
        const delta = Math.min(remaining, stepRows);
        if (delta <= 0) return prev;

        const currentGis = gisNodesRef.current.filter(
          (g) => g.profiles.includes(profileRef.current) && g.enabled
        );
        const perGisDelta = Math.max(1, Math.round(delta / Math.max(1, currentGis.length)));
        const byGisAdd: Record<GisId, number> = { zerno: 0, semena: 0, zemlya: 0, vetis: 0 };

        setGisNodes((prevNodes) =>
          prevNodes.map((g) => {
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
          })
        );

        (["zerno", "semena", "zemlya", "vetis"] as GisId[]).forEach((gid) => {
          runAccRef.current.byGis[gid] += byGisAdd[gid];
        });

        setHourlyData((prevH) => {
          const next = [...prevH];
          const last = { ...next[next.length - 1] };
          last.zerno += Math.round(byGisAdd.zerno * 0.25);
          last.semena += Math.round(byGisAdd.semena * 0.25);
          last.zemlya += Math.round(byGisAdd.zemlya * 0.25);
          last.vetis += Math.round(byGisAdd.vetis * 0.25);
          next[next.length - 1] = last;
          return next;
        });

        const nextTotal = prev + delta;
        if (nextTotal >= targetVol && !runAccRef.current.finalized) {
          runAccRef.current.finalized = true;
          window.setTimeout(() => {
            const acc = runAccRef.current;
            const durSec = Math.max(2, Math.round((Date.now() - acc.startedMs) / 1000));
            setRunsHistory((prevR) => [
              {
                id: acc.runId,
                label: `Нагрузочный прогон ${(targetVol / 1000).toFixed(0)}k (${runModeRef.current === "batch" ? "Батч" : "CDC"})`,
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
            const sampleDocs = generateDemoCsvDocs(16, profileRef.current, acc.runId, mappingRulesRef.current);
            setDocs((prevD) => [...sampleDocs, ...prevD]);
            setRunStatus("completed");
            pushToast("success", `Прогон ${acc.runId} завершён`, `${targetVol.toLocaleString("ru-RU")} записей за ${durSec} сек`);
          }, 0);
        }
        return nextTotal;
      });
    }, 220);
    return () => window.clearInterval(timer);
  }, [runStatus, pushToast]);

  // Schemas & NSI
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
        kind === "clean" ? "Загружен эталон 1С" : "Загружена проблемная строка 1С",
        kind === "dirty" ? "Смотрите сработавшие проверки ФЛК справа" : "Все правила ФЛК пройдены"
      );
    },
    [templateId, pushToast]
  );

  const toggleMappingRule = useCallback((ruleId: string) => {
    setMappingRules((prev) => prev.map((r) => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r)));
  }, []);

  const enableMappingRule = useCallback((ruleId: string) => {
    setMappingRules((prev) => prev.map((r) => (r.id === ruleId ? { ...r, enabled: true } : r)));
  }, []);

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
      const target = nsiConflicts.find((c) => c.id === conflictId);
      if (!target) return;

      setNsiConflicts((prev) => prev.filter((c) => c.id !== conflictId));
      setGoldenDict((prev) => [
        {
          id: `gd-${Date.now()}`,
          raw1cValue: target.raw1cValue,
          canonicalCode: target.selectedCode,
          canonicalLabel: target.selectedLabel,
          gisId: target.gisId,
          usageCount: target.affectedDocs,
          learnedAt: "Только что",
          source: "operator",
        },
        ...prev,
      ]);

      setDocs((prev) =>
        prev.map((d) =>
          d.status === "error" && d.flkError?.code === "ФЛК-219" && d.gisId === target.gisId
            ? {
                ...d,
                cultureOrProduct: target.selectedLabel,
                status: "delivered",
                flkError: undefined,
                receiptUuid: `NSI-${target.gisId.toUpperCase()}-${Math.floor(100000 + Math.random() * 899999)}`,
                signedAt: new Date().toTimeString().slice(0, 8),
              }
            : d
        )
      );

      pushToast("success", "Сопоставление сохранено в Золотой словарь", `${target.raw1cValue} → ${target.selectedCode}`);
    },
    [nsiConflicts, pushToast]
  );

  // Registry & CSV
  const loadDemoCsv500 = useCallback(() => {
    const runId = `BATCH-1C-${String(runsHistory.length + 1).padStart(3, "0")}`;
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
    pushToast("success", `Импортировано 500 записей (${runId})`, `В ГИС: ${deliv} · Карантин ФЛК: ${errs}`);
  }, [profile, mappingRules, runsHistory.length, pushToast]);

  const importCsvFile = useCallback(
    (fileName: string, text: string) => {
      const runId = `CSV-${String(runsHistory.length + 1).padStart(3, "0")}`;
      const parsed = parseUploadedCsv(text, runId, mappingRules);
      if (parsed.length === 0) {
        pushToast("error", "Файл CSV пуст", "Проверьте формат или скачайте шаблон");
        return;
      }
      const deliv = parsed.filter((d) => d.status === "delivered").length;
      const errs = parsed.filter((d) => d.status === "error").length;
      const byGis: Record<GisId, number> = { zerno: 0, semena: 0, zemlya: 0, vetis: 0 };
      parsed.forEach((d) => {
        byGis[d.gisId] += 1;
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
          queued: 0,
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
      pushToast("success", `Файл ${fileName} загружен`, `Строк: ${parsed.length} · ФЛК: ${errs}`);
    },
    [mappingRules, profile, runsHistory.length, pushToast]
  );

  const updateDocFieldAndSend = useCallback(
    (
      docId: string,
      patch: Partial<Pick<DocRecord, "vehiclePlate" | "moistureOrTemp" | "cultureOrProduct" | "fieldOrSite" | "weightKg">>
    ) => {
      const nowStr = new Date().toTimeString().slice(0, 8);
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
            status: "delivered",
            flkError: undefined,
            receiptUuid: `${d.gisId.toUpperCase()}-2026-${Math.floor(100000 + Math.random() * 899999)}`,
            signedAt: nowStr,
          };
        })
      );
      pushToast("success", "Подписано УКЭП и доставлено в ГИС", "Квитанция Write-Back записана в 1С");
    },
    [pushToast]
  );

  const bulkAutofixAndSend = useCallback(
    (docIds: string[]) => {
      const idSet = new Set(docIds);
      const nowStr = new Date().toTimeString().slice(0, 8);
      let fixedCount = 0;

      setDocs((prev) =>
        prev.map((d) => {
          if (!idSet.has(d.id) || d.status === "delivered") return d;
          fixedCount += 1;
          const patch: Partial<DocRecord> = {};
          if (d.flkError) {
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
            status: "delivered",
            flkError: undefined,
            receiptUuid: `DSS-${d.gisId.toUpperCase()}-${Math.floor(100000 + Math.random() * 899999)}`,
            signedAt: nowStr,
          };
        })
      );

      if (fixedCount > 0) {
        pushToast("success", `Пакетно подписано и отправлено: ${fixedCount}`, "КриптоПро DSS (МЧД 003) · Write-Back выполнен");
      }
      return fixedCount;
    },
    [pushToast]
  );

  const navigateToRegistryFiltered = useCallback(
    (opts: { status?: DocStatus | "all"; gis?: GisId | "all"; runId?: string | null }) => {
      setRegistryTab("docs");
      if (opts.status !== undefined) setDocFilterStatus(opts.status);
      if (opts.gis !== undefined) setDocFilterGis(opts.gis);
      if (opts.runId !== undefined) setDocFilterRunId(opts.runId);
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
      if (notif.action.filterStatus) setDocFilterStatus(notif.action.filterStatus);
      if (notif.action.filterGis) setDocFilterGis(notif.action.filterGis);
    }
    setScreen(notif.action.targetScreen);
  }, []);

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);
  const topProgressBusy = useMemo(
    () =>
      pingingEndpointId !== null ||
      runStatus === "running" ||
      transfers.some((t) => t.status === "syncing"),
    [pingingEndpointId, runStatus, transfers]
  );

  const value: AgroContextValue = {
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
    liveTailOpen,
    setLiveTailOpen,
    liveTailPaused,
    setLiveTailPaused,
    liveTailEvents,
    clearLiveTail,
    transfers,
    activeTransferId,
    setActiveTransferId,
    syncTransferNow,
    toggleTransferPause,
    addTransfer,
    endpoints,
    pingingEndpointId,
    pingEndpoint,
    addEndpoint,
    sources,
    gisNodes,
    toggleSourceEnabled,
    toggleGisEnabled,
    setGisHealth,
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
    goldenDict,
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
    bulkAutofixAndSend,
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
