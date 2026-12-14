export type ScreenId = "transfers" | "endpoints" | "schemas" | "registry";
export type FarmProfile = "all" | "crop" | "livestock";
export type GisId = "zerno" | "semena" | "zemlya" | "vetis";
export type SourceId = "1c_erp" | "scales" | "scouting" | "rfid_farm";
export type GisHealth = "healthy" | "throttled" | "down";
export type RunMode = "stream" | "batch";
export type VolumePreset = 5000 | 25000 | 100000;
export type RunStatus = "idle" | "running" | "paused" | "completed";
export type DocEntityType = "СДИЗ" | "Партия" | "ВСД" | "Поле" | "Семена";
export type DocStatus = "delivered" | "queued" | "error";
export type TemplateId = "grain_shipment" | "field_sowing" | "livestock_vsd";

export type DataMode = "demo" | "live";

export type TransferStatus = "active" | "paused" | "buffering" | "syncing" | "error";
export type TransferMode = "cdc" | "snapshot_cdc" | "batch";

export interface Raw1CRow {
  rowIndex: number;
  docNumber: string;
  docDate?: string;
  profile?: "crop" | "livestock";
  gisTarget?: GisId;
  entityType?: DocEntityType;
  cultureOrProduct: string;
  weightKg: number;
  moistureOrTemp: number;
  vehiclePlate: string;
  fieldOrSite: string;
  receiverInn?: string;
  tareExpiry?: string;
  quarantineUntil?: string;
  extraFields?: Record<string, string>;
}

export type FlkEditableField =
  | "weightKg"
  | "vehiclePlate"
  | "moistureOrTemp"
  | "cultureOrProduct"
  | "fieldOrSite"
  | "receiverInn"
  | "docDate"
  | "tareExpiry"
  | "quarantineUntil";

export type FlkFixKind = "safe_auto" | "enable_rule" | "nsi_map" | "manual_input";

export interface FlkThresholds {
  maxGrainMoisturePct: number;
  minGrainMoisturePct: number;
  maxMilkTempC: number;
  maxSdizWeightTons: number;
  maxRetroDays: number;
  strictInnCheck: boolean;
}

export type ODataPollIntervalSec = 0 | 5 | 15 | 30;

export interface DocFlkViolation {
  code: string;
  ruleId?: string;
  field: FlkEditableField;
  message: string;
  fixKind?: FlkFixKind;
  autoFixable?: boolean;
  suggestedFixValue?: string | number;
  suggestedFixLabel?: string;
  manualHint?: string;
  nsiSuggestion?: {
    raw1cValue: string;
    gisId: GisId;
    dictionaryGroup: "okpd2" | "seeds" | "vetis_breeds";
    code: string;
    label: string;
    confidence: number;
  };
}

export interface BulkAutofixReport {
  totalChecked: number;
  healedCount: number;
  partialCount: number;
  manualOnlyCount: number;
}

export type EndpointProbeStatus =
  | "unchecked"
  | "http_ok"
  | "http_auth_required"
  | "http_error"
  | "cors_opaque"
  | "timeout"
  | "network_error";

export type EventTag = "ПОТОК" | "ФЛК" | "ПОДПИСЬ" | "КВИТАНЦИЯ" | "БУФЕР";

export interface EngineEventLog {
  id: string;
  time: string;
  tag: EventTag;
  transferId?: string;
  transferCode?: string;
  gisId?: GisId;
  count?: number;
  latencyMs?: number;
  message: string;
}

export interface ThroughputPoint {
  time: string;
  zerno: number;
  semena: number;
  zemlya: number;
  vetis: number;
  buffered: number;
  total: number;
}

export interface SourceNodeState {
  id: SourceId;
  name: string;
  subtitle: string;
  profiles: FarmProfile[];
  enabled: boolean;
  ratePerSec: number;
}

export interface GisNodeState {
  id: GisId;
  shortName: string;
  fullName: string;
  color: string;
  entities: DocEntityType[];
  profiles: FarmProfile[];
  enabled: boolean;
  health: GisHealth;
  latencyMs: number;
  baseLatencyMs?: number;
  queuedCount: number;
  deliveredCount: number;
  errorCount: number;
  draining?: boolean;
}

export interface TransferLogEntry {
  time: string;
  level: "ИНФО" | "ВНИМАНИЕ" | "ОШИБКА";
  message: string;
}

export interface TransferPipeline {
  id: string;
  code: string;
  name: string;
  description: string;
  mode: TransferMode;
  modeLabel: string;
  profile: FarmProfile;
  sourceIds: SourceId[];
  sourceLabels: string[];
  targetGis: GisId[];
  status: TransferStatus;
  userPaused: boolean;
  statusReason?: string;
  isCustom?: boolean;
  baseLagMs: number;
  lagMs: number;
  rowsPerHour: number;
  effectiveRowsPerHour: number;
  totalTransferred: number;
  queuedInOutbox: number;
  flkPassPct: number;
  schedule: string;
  lastSyncAt: string;
  logs: TransferLogEntry[];
}

export interface EndpointConfig {
  id: string;
  kind: "source" | "target";
  name: string;
  protocol: string;
  host: string;
  profile: FarmProfile;
  gisId?: GisId;
  sourceId?: SourceId;
  authType: string;
  status: "connected" | "throttled" | "offline";
  latencyMs: number;
  lastPingMs?: number;
  lastCheckedAt: string;
  docsToday: number;
  queuedCount: number;
  version: string;
  probeStatus?: EndpointProbeStatus;
  httpStatus?: number;
  probeNote?: string;
  isCustom?: boolean;
}

export interface MappingRule {
  id: string;
  templateId: TemplateId;
  sourceField: string;
  targetGis: GisId[];
  targetPath: string;
  title: string;
  formula: string;
  enabled: boolean;
  flkCode: string;
  flkErrorIfDisabled: string;
}

export interface SandboxInputRow {
  templateId: TemplateId;
  cultureOrProduct: string;
  weightKg: number;
  moistureOrTemp: number;
  vehiclePlate: string;
  fieldOrSite: string;
  receiverInn: string;
}

export interface NsiOption {
  code: string;
  label: string;
}

export interface NsiConflictItem {
  id: string;
  raw1cValue: string;
  gisId: GisId;
  affectedDocs: number;
  confidence: number;
  suggestedCode: string;
  suggestedLabel: string;
  selectedCode: string;
  selectedLabel: string;
  dictionaryGroup: "okpd2" | "seeds" | "vetis_breeds";
  flkCodes?: string[];
}

export interface GoldenDictEntry {
  id: string;
  raw1cValue: string;
  canonicalCode: string;
  canonicalLabel: string;
  gisId: GisId;
  usageCount: number;
  learnedAt: string;
  source: "auto" | "operator";
}

export interface DocRecord {
  id: string;
  docNumber: string;
  runId: string;
  entityType: DocEntityType;
  profile: "crop" | "livestock";
  gisId: GisId;
  sourceId: SourceId;
  cultureOrProduct: string;
  weightKg: number;
  weightDisplay: string;
  moistureOrTemp: number;
  vehiclePlate: string;
  fieldOrSite: string;
  status: DocStatus;
  flkError?: DocFlkViolation;
  rawSource?: Raw1CRow;
  docDate?: string;
  receiverInn?: string;
  canonicalCode?: string;
  canonicalLabel?: string;
  tareExpiry?: string;
  quarantineUntil?: string;
  flkViolations?: DocFlkViolation[];
  receiptUuid?: string;
  signedAt?: string;
  createdAt: string;
}

export type DocFieldPatch = Partial<
  Pick<
    DocRecord,
    | "weightKg"
    | "vehiclePlate"
    | "moistureOrTemp"
    | "cultureOrProduct"
    | "fieldOrSite"
    | "receiverInn"
    | "docDate"
    | "tareExpiry"
    | "quarantineUntil"
  >
>;

export interface RunHistoryItem {
  id: string;
  label: string;
  origin: "simulation" | "csv_demo" | "csv_upload" | "real_import";
  profile: FarmProfile;
  mode: RunMode;
  totalRows: number;
  delivered: number;
  queued: number;
  errors: number;
  speedPerSec: number;
  durationSec: number;
  byGis: Record<GisId, number>;
  startedAt: string;
}

export interface BellNotification {
  id: string;
  type: "info" | "success" | "warning" | "error";
  title: string;
  description: string;
  timestamp: string;
  read: boolean;
  action?: {
    label: string;
    targetScreen: ScreenId;
    filterStatus?: DocStatus | "all";
    filterGis?: GisId | "all";
  };
}

export interface HourlyPoint {
  hour: string;
  zerno: number;
  semena: number;
  zemlya: number;
  vetis: number;
  anomaly?: string;
}
