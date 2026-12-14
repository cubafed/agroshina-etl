import type {
  DocEntityType,
  DocFlkViolation,
  DocRecord,
  EndpointConfig,
  FarmProfile,
  FlkThresholds,
  GisId,
  GisNodeState,
  GoldenDictEntry,
  HourlyPoint,
  MappingRule,
  NsiConflictItem,
  NsiOption,
  Raw1CRow,
  RunHistoryItem,
  SourceId,
  ThroughputPoint,
  TransferPipeline,
} from "../types/etl";

export interface ParsedFileResult {
  fileName: string;
  format: "csv" | "tsv" | "json";
  encoding: "utf-8" | "windows-1251";
  delimiter?: ";" | "," | "\t";
  detectedColumns: string[];
  rows: Raw1CRow[];
  skippedRows: number;
  parseTimeMs: number;
}

export interface FlkConfig extends FlkThresholds {
  hardMaxMoisturePct: number;
}

export const DEFAULT_FLK_THRESHOLDS: FlkThresholds = {
  maxGrainMoisturePct: 14.5,
  minGrainMoisturePct: 6.0,
  maxMilkTempC: 6.0,
  maxSdizWeightTons: 500,
  maxRetroDays: 30,
  strictInnCheck: true,
};

export const DEFAULT_FLK_CONFIG: FlkConfig = {
  ...DEFAULT_FLK_THRESHOLDS,
  hardMaxMoisturePct: 28.0,
};

export interface RecomputeResult {
  docs: DocRecord[];
  nsiConflicts: NsiConflictItem[];
  goldenDict: GoldenDictEntry[];
  gisNodes: GisNodeState[];
  transfers: TransferPipeline[];
  endpoints: EndpointConfig[];
  hourlyData: HourlyPoint[];
  throughputSeries: ThroughputPoint[];
  runsHistory: RunHistoryItem[];
  stats: { total: number; valid: number; quarantine: number; queued: number };
}

export interface LiveWorkspacePersist {
  schemaVersion: 1;
  savedAt: string;
  orgName: string;
  mchdNumber: string;
  mchdInn: string;
  mchdHolder: string;
  mchdValidUntil: string;
  flkThresholds?: FlkThresholds;
  docs: DocRecord[];
  runsHistory: RunHistoryItem[];
  mappingRules: MappingRule[];
  goldenDict: GoldenDictEntry[];
  endpoints: EndpointConfig[];
  customTransfers: TransferPipeline[];
  eventLogs: import("../types/etl").EngineEventLog[];
}

export const LIVE_STORAGE_KEY = "agroshina-live-workspace-v1";
export const DATA_MODE_STORAGE_KEY = "agroshina-data-mode";

/* ============================================================================
   1. ОФИЦИАЛЬНЫЕ БАЗОВЫЕ КЛАССИФИКАТОРЫ НСИ (ОКПД2, СЕМЕНА, ВетИС)
   ============================================================================ */

interface CatalogEntry extends NsiOption {
  keywords: string[];
  dictGroup: "okpd2" | "seeds" | "vetis_breeds";
  gisId: GisId;
}

const OFFICIAL_CATALOG: CatalogEntry[] = [
  {
    code: "01.11.11.111",
    label: "Пшеница мягкая озимая 3 кл. (ГОСТ 9353-2016)",
    keywords: ["пшеница", "пшен", "озим", "3 кл", "3кл"],
    dictGroup: "okpd2",
    gisId: "zerno",
  },
  {
    code: "01.11.11.112",
    label: "Пшеница мягкая 4 кл. (продовольственная)",
    keywords: ["пшеница", "4 кл", "4кл"],
    dictGroup: "okpd2",
    gisId: "zerno",
  },
  {
    code: "01.11.31.110",
    label: "Ячмень кормовой (фуражный)",
    keywords: ["ячмень", "корм", "фураж"],
    dictGroup: "okpd2",
    gisId: "zerno",
  },
  {
    code: "01.11.95.110",
    label: "Семена подсолнечника масличного",
    keywords: ["подсолнечник", "маслич"],
    dictGroup: "okpd2",
    gisId: "zerno",
  },
  {
    code: "01.11.20.110",
    label: "Кукуруза фуражная (зерно)",
    keywords: ["кукуруз"],
    dictGroup: "okpd2",
    gisId: "zerno",
  },
  {
    code: "01.11.83.110",
    label: "Соя продовольственная (бобы)",
    keywords: ["соя", "соев"],
    dictGroup: "okpd2",
    gisId: "zerno",
  },
  {
    code: "01.11.93.110",
    label: "Рапс яровой (масличный)",
    keywords: ["рапс"],
    dictGroup: "okpd2",
    gisId: "zerno",
  },
  {
    code: "SEED-GR-8841",
    label: "Ячмень яровой «Вакула» (Элита, Госреестр)",
    keywords: ["вакула"],
    dictGroup: "seeds",
    gisId: "semena",
  },
  {
    code: "SEED-GR-5109",
    label: "Пшеница озимая «Таня» (РС-1)",
    keywords: ["таня"],
    dictGroup: "seeds",
    gisId: "semena",
  },
  {
    code: "SEED-GR-7420",
    label: "Пшеница озимая «Гром» (Элита, Госреестр)",
    keywords: ["гром"],
    dictGroup: "seeds",
    gisId: "semena",
  },
  {
    code: "VET-MILK-0401",
    label: "Молоко сырое коровье (Приказ МСХ № 646)",
    keywords: ["молоко", "сырое"],
    dictGroup: "vetis_breeds",
    gisId: "vetis",
  },
  {
    code: "VET-CATTLE-01",
    label: "КРС молочного направления (Голштинская, Хорриот)",
    keywords: ["голштин", "крс", "коров", "быч", "тел"],
    dictGroup: "vetis_breeds",
    gisId: "vetis",
  },
  {
    code: "VET-CATTLE-02",
    label: "КРС мясного направления (Абердин-ангусская)",
    keywords: ["ангус", "мясн"],
    dictGroup: "vetis_breeds",
    gisId: "vetis",
  },
  {
    code: "VET-FEED-0901",
    label: "Комбикорм / фуражное зерно для КРС (ВетИС)",
    keywords: ["ячмень", "фураж", "кормоцех", "комбикорм"],
    dictGroup: "vetis_breeds",
    gisId: "vetis",
  },
];

const AMBIGUOUS_NSI_MARKERS = [
  "неизв",
  "собств. склад",
  "пшен. мягк.",
  "без сорт",
  "?",
  "прочее",
  "не указан",
];

export const BASE_LIVE_GOLDEN_DICT: GoldenDictEntry[] = [
  {
    id: "gd-live-1",
    raw1cValue: "Пшеница озимая 3 кл (мягк.)",
    canonicalCode: "01.11.11.111",
    canonicalLabel: "Пшеница озимая 3 кл (ОКПД2)",
    gisId: "zerno",
    usageCount: 0,
    learnedAt: "Базовый справочник",
    source: "auto",
  },
  {
    id: "gd-live-2",
    raw1cValue: "Пшеница озимая 4 кл",
    canonicalCode: "01.11.11.112",
    canonicalLabel: "Пшеница озимая 4 кл (ОКПД2)",
    gisId: "zerno",
    usageCount: 0,
    learnedAt: "Базовый справочник",
    source: "auto",
  },
  {
    id: "gd-live-3",
    raw1cValue: "Ячмень кормовой (фуражный)",
    canonicalCode: "01.11.31.110",
    canonicalLabel: "Ячмень кормовой фуражный (ОКПД2)",
    gisId: "zerno",
    usageCount: 0,
    learnedAt: "Базовый справочник",
    source: "auto",
  },
  {
    id: "gd-live-4",
    raw1cValue: "Молоко сырое коровье в/с",
    canonicalCode: "VET-MILK-0401",
    canonicalLabel: "Молоко сырое коровье (ВетИС GUID)",
    gisId: "vetis",
    usageCount: 0,
    learnedAt: "Базовый справочник",
    source: "auto",
  },
];

export const BASE_LIVE_ENDPOINTS: EndpointConfig[] = [
  {
    id: "ep-live-1c",
    kind: "source",
    name: "1С:Агрокомплекс 8.3 (Песочница OData)",
    protocol: "Standard OData v3 / JSON",
    host: "http://127.0.0.1:8091/agro/odata/standard.odata",
    profile: "all",
    sourceId: "1c_erp",
    authType: "OData v3 / CORS + Write-Back",
    status: "connected",
    latencyMs: 0,
    lastCheckedAt: "Не проверялся",
    docsToday: 0,
    queuedCount: 0,
    version: "1С 8.3 · standard.odata",
    probeStatus: "unchecked",
    probeNote: "Нажмите «Забрать по OData» или «Проверить связь»",
  },
  {
    id: "ep-live-zerno",
    kind: "target",
    name: "ФГИС «Зерно» (API шлюз)",
    protocol: "REST JSON / XML",
    host: "https://specagro.ru",
    profile: "crop",
    gisId: "zerno",
    authType: "УКЭП + МЧД 003 (63-ФЗ)",
    status: "connected",
    latencyMs: 0,
    lastCheckedAt: "Не проверялся",
    docsToday: 0,
    queuedCount: 0,
    version: "v2.4",
    probeStatus: "unchecked",
    probeNote: "Нажмите «Проверить связь» для реального HTTP-зонда",
  },
  {
    id: "ep-live-semena",
    kind: "target",
    name: "ФГИС «Семеноводство»",
    protocol: "REST JSON",
    host: "https://semena.mcx.ru",
    profile: "crop",
    gisId: "semena",
    authType: "УКЭП + МЧД 003",
    status: "connected",
    latencyMs: 0,
    lastCheckedAt: "Не проверялся",
    docsToday: 0,
    queuedCount: 0,
    version: "v1.8",
    probeStatus: "unchecked",
    probeNote: "Нажмите «Проверить связь» для реального HTTP-зонда",
  },
  {
    id: "ep-live-zemlya",
    kind: "target",
    name: "ЕФИС ЗСН (Контуры полей)",
    protocol: "GeoJSON / REST",
    host: "https://efis.mcx.ru",
    profile: "crop",
    gisId: "zemlya",
    authType: "ЕСИА / УКЭП",
    status: "connected",
    latencyMs: 0,
    lastCheckedAt: "Не проверялся",
    docsToday: 0,
    queuedCount: 0,
    version: "v2.1",
    probeStatus: "unchecked",
    probeNote: "Нажмите «Проверить связь» для реального HTTP-зонда",
  },
  {
    id: "ep-live-vetis",
    kind: "target",
    name: "ВетИС.API («Меркурий» и «Хорриот»)",
    protocol: "SOAP XML v2.1",
    host: "https://vetrf.ru",
    profile: "livestock",
    gisId: "vetis",
    authType: "API-ключ (Приказ № 646)",
    status: "connected",
    latencyMs: 0,
    lastCheckedAt: "Не проверялся",
    docsToday: 0,
    queuedCount: 0,
    version: "v2.1",
    probeStatus: "unchecked",
    probeNote: "Нажмите «Проверить связь» для реального HTTP-зонда",
  },
];

/* ============================================================================
   2. ДЕКОДИРОВАНИЕ И ПАРСИНГ ФАЙЛОВ 1С (UTF-8 / CP1251, CSV / TSV / JSON)
   ============================================================================ */

export function decode1CBuffer(buffer: ArrayBuffer): {
  text: string;
  encoding: "utf-8" | "windows-1251";
} {
  const bytes = new Uint8Array(buffer);
  const hasUtf8Bom =
    bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  if (hasUtf8Bom) {
    return {
      text: new TextDecoder("utf-8").decode(bytes.subarray(3)),
      encoding: "utf-8",
    };
  }
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return { text, encoding: "utf-8" };
  } catch {
    const text = new TextDecoder("windows-1251").decode(bytes);
    return { text, encoding: "windows-1251" };
  }
}

function detectDelimiter(headerLine: string): ";" | "," | "\t" {
  const candidates: Array<";" | "," | "\t"> = [";", "\t", ","];
  let best: ";" | "," | "\t" = ";";
  let bestCount = -1;
  for (const delim of candidates) {
    let inQuotes = false;
    let count = 0;
    for (let i = 0; i < headerLine.length; i++) {
      const ch = headerLine[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (!inQuotes && ch === delim) count++;
    }
    if (count > bestCount) {
      bestCount = count;
      best = delim;
    }
  }
  return best;
}

function parseDelimitedText(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field.trim());
        field = "";
      } else if (ch === "\r") {
        // skip CR
      } else if (ch === "\n") {
        row.push(field.trim());
        if (row.some((c) => c.length > 0)) rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
  }
  row.push(field.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function parseNumberRu(raw: unknown): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
  const cleaned = String(raw ?? "")
    .replace(/\u00A0/g, "")
    .replace(/\s+/g, "")
    .replace(",", ".")
    .replace(/[^0-9.-]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function normalizeHeaderKey(h: string): string {
  return h
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
}

function inferGisFromRow(rawGis: string, entity: string, culture: string): GisId {
  const g = rawGis.toLowerCase();
  if (g === "zerno" || g.includes("зерн")) return "zerno";
  if (g === "semena" || g.includes("семен")) return "semena";
  if (g === "zemlya" || g.includes("земл") || g.includes("ефис")) return "zemlya";
  if (g === "vetis" || g.includes("ветис") || g.includes("меркур") || g.includes("хорриот")) return "vetis";

  const e = entity.toLowerCase();
  if (e.includes("всд")) return "vetis";
  if (e.includes("семен")) return "semena";
  if (e.includes("поле")) return "zemlya";

  const c = culture.toLowerCase();
  if (c.includes("молок") || c.includes("крс") || c.includes("коров")) return "vetis";
  if (c.includes("сорт") || c.includes("элита") || c.includes("рс-1")) return "semena";
  if (c.includes("контур") || c.includes("участок")) return "zemlya";
  return "zerno";
}

function inferEntityType(rawEntity: string, gisId: GisId): DocEntityType {
  const e = rawEntity.toLowerCase();
  if (e.includes("парт")) return "Партия";
  if (e.includes("сдиз")) return "СДИЗ";
  if (e.includes("всд")) return "ВСД";
  if (e.includes("поле")) return "Поле";
  if (e.includes("семен")) return "Семена";
  if (gisId === "vetis") return "ВСД";
  if (gisId === "semena") return "Семена";
  if (gisId === "zemlya") return "Поле";
  return "СДИЗ";
}

function mapObjectToRaw1CRow(obj: Record<string, unknown>, rowIndex: number): Raw1CRow {
  const map: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    map[normalizeHeaderKey(k)] = v;
  }

  const pick = (...keys: string[]): string => {
    for (const k of keys) {
      if (map[k] !== undefined && map[k] !== null && String(map[k]).trim() !== "") {
        return String(map[k]).trim();
      }
    }
    return "";
  };

  const rawCulture = pick("culture_or_product", "культура", "продукция", "номенклатура", "товар", "product", "culture");
  const rawGis = pick("gis_target", "gis", "фгис", "система");
  const rawEntity = pick("entity_type", "тип", "вид_документа", "entity");
  const gisTarget = inferGisFromRow(rawGis, rawEntity, rawCulture);
  const entityType = inferEntityType(rawEntity, gisTarget);
  const rawProfile = pick("profile", "направление", "профиль").toLowerCase();
  const profile: "crop" | "livestock" =
    rawProfile === "livestock" || rawProfile.includes("живот") || gisTarget === "vetis"
      ? "livestock"
      : "crop";

  let weightKg = parseNumberRu(pick("weight_kg", "масса_кг", "масса", "масса_нетто", "вес", "weight", "net_weight"));
  if (!weightKg && map["weight_t"] !== undefined) {
    weightKg = parseNumberRu(map["weight_t"]) * 1000;
  }
  if (!weightKg && map["масса_т"] !== undefined) {
    weightKg = parseNumberRu(map["масса_т"]) * 1000;
  }

  const docNumber =
    pick("doc_number", "номер", "номер_документа", "doc_id", "document", "id") ||
    `ДОК-1С-${String(rowIndex).padStart(4, "0")}`;

  return {
    rowIndex,
    docNumber,
    docDate: pick("date", "дата", "doc_date", "дата_документа") || undefined,
    profile,
    gisTarget,
    entityType,
    cultureOrProduct: rawCulture,
    weightKg,
    moistureOrTemp: parseNumberRu(
      pick("moisture_or_temp", "влажность", "температура", "moisture", "temp")
    ),
    vehiclePlate: pick("vehicle_plate", "госномер", "номер_тс", "тс", "автомобиль", "plate") || "—",
    fieldOrSite: pick("field_or_site", "поле", "склад", "площадка", "кадастр", "участок", "site", "field"),
    receiverInn: pick("receiver_inn", "inn", "инн", "инн_получателя", "контрагент_инн") || undefined,
    tareExpiry: pick("tare_expiry", "срок_тары", "годен_до", "тара_до") || undefined,
    quarantineUntil: pick("quarantine_until", "каренция", "каренция_до", "срок_ожидания") || undefined,
  };
}

export function parse1CFileBuffer(fileName: string, buffer: ArrayBuffer): ParsedFileResult {
  const t0 = performance.now();
  const { text, encoding } = decode1CBuffer(buffer);
  const trimmed = text.trim();

  if (
    fileName.toLowerCase().endsWith(".json") ||
    trimmed.startsWith("[") ||
    trimmed.startsWith("{")
  ) {
    const parsed = JSON.parse(trimmed) as unknown;
    let items: unknown[] = [];
    if (Array.isArray(parsed)) {
      items = parsed;
    } else if (parsed && typeof parsed === "object") {
      const rec = parsed as Record<string, unknown>;
      const arr = rec.docs ?? rec.rows ?? rec.items ?? rec.data;
      if (Array.isArray(arr)) items = arr;
    }
    const rows: Raw1CRow[] = [];
    let skipped = 0;
    const cols = new Set<string>();
    items.forEach((item, idx) => {
      if (item && typeof item === "object" && !Array.isArray(item)) {
        const obj = item as Record<string, unknown>;
        Object.keys(obj).forEach((k) => cols.add(k));
        rows.push(mapObjectToRaw1CRow(obj, idx + 1));
      } else {
        skipped++;
      }
    });
    return {
      fileName,
      format: "json",
      encoding,
      detectedColumns: Array.from(cols),
      rows,
      skippedRows: skipped,
      parseTimeMs: Math.max(1, Math.round(performance.now() - t0)),
    };
  }

  const firstNewline = trimmed.indexOf("\n");
  const firstLine = firstNewline === -1 ? trimmed : trimmed.slice(0, firstNewline);
  const delimiter = detectDelimiter(firstLine);
  const matrix = parseDelimitedText(trimmed, delimiter);
  if (matrix.length === 0) {
    return {
      fileName,
      format: delimiter === "\t" ? "tsv" : "csv",
      encoding,
      delimiter,
      detectedColumns: [],
      rows: [],
      skippedRows: 0,
      parseTimeMs: Math.max(1, Math.round(performance.now() - t0)),
    };
  }

  const firstRowNorm = matrix[0].map(normalizeHeaderKey);
  const looksLikeHeader = firstRowNorm.some((k) =>
    [
      "doc_number",
      "номер",
      "culture_or_product",
      "культура",
      "продукция",
      "weight_kg",
      "масса",
      "vehicle_plate",
      "госномер",
      "gis_target",
    ].includes(k)
  );

  const defaultHeaders = [
    "doc_number",
    "date",
    "profile",
    "gis_target",
    "entity_type",
    "culture_or_product",
    "weight_kg",
    "moisture_or_temp",
    "vehicle_plate",
    "field_or_site",
    "receiver_inn",
    "tare_expiry",
    "quarantine_until",
  ];

  const headers = looksLikeHeader ? firstRowNorm : defaultHeaders;
  const dataRows = looksLikeHeader ? matrix.slice(1) : matrix;

  const rows: Raw1CRow[] = [];
  let skippedRows = 0;
  dataRows.forEach((cols, idx) => {
    if (cols.every((c) => !c.trim())) {
      skippedRows++;
      return;
    }
    const obj: Record<string, string> = {};
    headers.forEach((h, colIdx) => {
      if (colIdx < cols.length) obj[h] = cols[colIdx];
    });
    rows.push(mapObjectToRaw1CRow(obj, idx + 1));
  });

  return {
    fileName,
    format: delimiter === "\t" ? "tsv" : "csv",
    encoding,
    delimiter,
    detectedColumns: headers,
    rows,
    skippedRows,
    parseTimeMs: Math.max(1, Math.round(performance.now() - t0)),
  };
}

/* ============================================================================
   3. ДЕТЕРМИНИРОВАННЫЕ ВАЛИДАТОРЫ (ИНН ФНС, ГОСТ ГОСНОМЕР, НСИ, ФЛК)
   ============================================================================ */

export function validateInnRF(rawInn: string): {
  valid: boolean;
  kind: "ul10" | "ip12" | "invalid";
  normalized: string;
  reason?: string;
} {
  const digits = rawInn.replace(/\D/g, "");
  if (digits.length === 10) {
    const w = [2, 4, 10, 3, 5, 9, 4, 6, 8];
    const sum = w.reduce((acc, coeff, i) => acc + coeff * Number(digits[i]), 0);
    const check = (sum % 11) % 10;
    return check === Number(digits[9])
      ? { valid: true, kind: "ul10", normalized: digits }
      : { valid: false, kind: "invalid", normalized: digits, reason: "Неверная контрольная цифра ИНН юрлица (10 знаков)" };
  }
  if (digits.length === 12) {
    const w1 = [7, 2, 4, 10, 3, 5, 9, 4, 6, 8];
    const w2 = [3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8];
    const c11 = (w1.reduce((acc, coeff, i) => acc + coeff * Number(digits[i]), 0) % 11) % 10;
    const c12 = (w2.reduce((acc, coeff, i) => acc + coeff * Number(digits[i]), 0) % 11) % 10;
    return c11 === Number(digits[10]) && c12 === Number(digits[11])
      ? { valid: true, kind: "ip12", normalized: digits }
      : { valid: false, kind: "invalid", normalized: digits, reason: "Неверные контрольные цифры ИНН ИП/ФЛ (12 знаков)" };
  }
  return {
    valid: false,
    kind: "invalid",
    normalized: digits,
    reason: `ИНН должен содержать 10 или 12 цифр (сейчас ${digits.length})`,
  };
}

const LATIN_TO_CYR: Record<string, string> = {
  A: "А",
  B: "В",
  E: "Е",
  K: "К",
  M: "М",
  H: "Н",
  O: "О",
  P: "Р",
  C: "С",
  T: "Т",
  Y: "У",
  X: "Х",
};

const GOST_PLATE_RE = /^[АВЕКМНОРСТУХ]\d{3}[АВЕКМНОРСТУХ]{2}\d{2,3}$/;
const GOST_TRAILER_RE = /^[АВЕКМНОРСТУХ]{2}\d{4}\d{2,3}$/;

export function normalizeRfPlate(raw: string): {
  normalized: string;
  valid: boolean;
  wasTransliterated: boolean;
} {
  let wasTransliterated = false;
  const upper = raw.toUpperCase().replace(/[\s-]+/g, "");
  let normalized = "";
  for (const ch of upper) {
    if (LATIN_TO_CYR[ch]) {
      normalized += LATIN_TO_CYR[ch];
      wasTransliterated = true;
    } else {
      normalized += ch;
    }
  }
  const valid = GOST_PLATE_RE.test(normalized) || GOST_TRAILER_RE.test(normalized);
  return { normalized, valid, wasTransliterated };
}

function normStr(s: string): string {
  return s.trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
}

export function resolveNsiItem(
  rawValue: string,
  gisId: GisId,
  goldenDict: GoldenDictEntry[]
): {
  matched: boolean;
  code?: string;
  label?: string;
  confidence: number;
  suggested?: NsiOption;
  dictGroup: "okpd2" | "seeds" | "vetis_breeds";
  matchedDictId?: string;
} {
  const dictGroup: "okpd2" | "seeds" | "vetis_breeds" =
    gisId === "semena" ? "seeds" : gisId === "vetis" ? "vetis_breeds" : "okpd2";
  const targetNorm = normStr(rawValue);

  // Шаг 1: точное совпадение в Золотом словаре (приоритет операторским правилам)
  const dictMatch = goldenDict.find(
    (entry) => entry.gisId === gisId && normStr(entry.raw1cValue) === targetNorm
  );
  if (dictMatch) {
    return {
      matched: true,
      code: dictMatch.canonicalCode,
      label: dictMatch.canonicalLabel,
      confidence: 100,
      dictGroup,
      matchedDictId: dictMatch.id,
    };
  }

  const isAmbiguous =
    !targetNorm ||
    AMBIGUOUS_NSI_MARKERS.some((marker) => targetNorm.includes(marker));

  const groupCatalog = OFFICIAL_CATALOG.filter((c) => c.gisId === gisId);
  let bestEntry: CatalogEntry | undefined;
  let bestScore = 0;

  for (const entry of groupCatalog) {
    let hits = 0;
    for (const kw of entry.keywords) {
      if (targetNorm.includes(kw)) hits++;
    }
    const score = hits > 0 ? Math.min(96, Math.round(62 + (hits / entry.keywords.length) * 34)) : 0;
    if (score > bestScore) {
      bestScore = score;
      bestEntry = entry;
    }
  }

  const fallbackSuggested: NsiOption | undefined = bestEntry
    ? { code: bestEntry.code, label: bestEntry.label }
    : undefined;

  if (isAmbiguous) {
    return {
      matched: false,
      confidence: bestScore > 0 ? Math.max(64, Math.min(82, bestScore)) : 0,
      suggested: fallbackSuggested,
      dictGroup,
    };
  }

  if (bestEntry && bestScore >= 78) {
    return {
      matched: true,
      code: bestEntry.code,
      label: bestEntry.label,
      confidence: bestScore,
      dictGroup,
    };
  }

  return {
    matched: false,
    confidence: bestScore,
    suggested: fallbackSuggested,
    dictGroup,
  };
}

function parseIsoDate(raw?: string): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const d = new Date(trimmed.slice(0, 10) + "T00:00:00");
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const m = trimmed.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (m) {
    const d = new Date(`${m[3]}-${m[2]}-${m[1]}T00:00:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function formatWeightDisplay(weightKg: number, entityType: DocEntityType): string {
  if (entityType === "Поле") {
    return `${(weightKg / 1000).toFixed(1)} га`;
  }
  if (weightKg >= 1000) {
    return `${(weightKg / 1000).toFixed(2)} т`;
  }
  return `${Math.round(weightKg)} кг`;
}

export function evaluateDocRecord(
  raw: Raw1CRow,
  meta: { id: string; runId: string; createdAt: string; batchRefDate?: Date | null },
  rules: MappingRule[],
  goldenDict: GoldenDictEntry[],
  cfg: Partial<FlkConfig> = {}
): {
  doc: DocRecord;
  nsiCandidate?: Omit<NsiConflictItem, "id" | "affectedDocs">;
  matchedDictId?: string;
} {
  const conf: FlkConfig = { ...DEFAULT_FLK_CONFIG, ...cfg };
  const gisId: GisId = raw.gisTarget ?? inferGisFromRow("", raw.entityType ?? "", raw.cultureOrProduct);
  const entityType: DocEntityType = raw.entityType ?? inferEntityType("", gisId);
  const profile: "crop" | "livestock" = raw.profile ?? (gisId === "vetis" ? "livestock" : "crop");

  const isRuleEnabled = (id: string) => {
    const found = rules.find((r) => r.id === id);
    return found ? found.enabled : true;
  };

  const violations: DocFlkViolation[] = [];
  let nsiCandidate: Omit<NsiConflictItem, "id" | "affectedDocs"> | undefined;
  let canonicalCode: string | undefined;
  let canonicalLabel: string | undefined;
  let matchedDictId: string | undefined;

  // 1. Масса нетто
  const weightKg = Number.isFinite(raw.weightKg) ? raw.weightKg : 0;
  if (weightKg <= 0) {
    violations.push({
      code: "ФЛК-402",
      ruleId: gisId === "semena" ? "r_s_weight" : "r_g_weight",
      field: "weightKg",
      fixKind: "manual_input",
      autoFixable: false,
      message: "Масса нетто отсутствует или меньше нуля (требуется положительное значение в кг).",
      manualHint: "Укажите фактическую массу нетто по весовой накладной (> 0 кг).",
    });
  } else if (
    (gisId === "zerno" && !isRuleEnabled("r_g_weight")) ||
    (gisId === "semena" && !isRuleEnabled("r_s_weight"))
  ) {
    const ruleId = gisId === "semena" ? "r_s_weight" : "r_g_weight";
    violations.push({
      code: "ФЛК-402",
      ruleId,
      field: "weightKg",
      fixKind: "enable_rule",
      autoFixable: false,
      message: "Отключено правило пересчёта кг в тонны: ФГИС отклоняет непереведённую массу.",
      suggestedFixLabel: "Включить правило пересчёта массы",
      manualHint: "Включите правило маппинга, чтобы шина автоматически переводила кг в тонны.",
    });
  } else if (entityType === "СДИЗ" && weightKg > conf.maxSdizWeightTons * 1000) {
    violations.push({
      code: "ФЛК-402",
      ruleId: "r_g_weight",
      field: "weightKg",
      fixKind: "manual_input",
      autoFixable: false,
      message: `Масса СДИЗ (${(weightKg / 1000).toFixed(1)} т) превышает лимит рейса ${conf.maxSdizWeightTons} т.`,
      manualHint: `Уточните массу по весовой накладной (≤ ${conf.maxSdizWeightTons} т) или разделите партию на два СДИЗ.`,
    });
  }

  // 2. Госномер ТС (кроме Полей и Партий на хранении)
  const plateRuleId = gisId === "vetis" ? "r_v_plate" : "r_g_plate";
  const plateNormalizationOn = isRuleEnabled(plateRuleId);
  let displayPlate = raw.vehiclePlate || "—";

  if (entityType !== "Поле" && entityType !== "Партия") {
    const rawTrimmed = (raw.vehiclePlate || "").trim();
    if (plateNormalizationOn) {
      const res = normalizeRfPlate(rawTrimmed);
      if (res.valid) {
        displayPlate = res.normalized;
      } else {
        displayPlate = rawTrimmed || "—";
        violations.push({
          code: "ФЛК-118",
          ruleId: plateRuleId,
          field: "vehiclePlate",
          fixKind: "manual_input",
          autoFixable: false,
          message: `Госномер «${displayPlate}» не соответствует ГОСТ Р 50577 (требуется формат А123ВС23).`,
          manualHint: "Введите реальный госномер ТС из путевого листа по ГОСТ Р 50577 (например, А774МР23).",
        });
      }
    } else {
      const strictRawValid = GOST_PLATE_RE.test(rawTrimmed) || GOST_TRAILER_RE.test(rawTrimmed);
      displayPlate = rawTrimmed || "—";
      if (!strictRawValid) {
        const canNormalize = normalizeRfPlate(rawTrimmed);
        if (canNormalize.valid) {
          violations.push({
            code: "ФЛК-118",
            ruleId: plateRuleId,
            field: "vehiclePlate",
            fixKind: "safe_auto",
            autoFixable: true,
            message: `Нормализация госномеров отключена: строка «${displayPlate}» содержит пробелы, регистр или латиницу.`,
            suggestedFixValue: canNormalize.normalized,
            suggestedFixLabel: `Нормализовать в ${canNormalize.normalized}`,
            manualHint: "Безопасное детерминированное приведение латиницы и пробелов к ГОСТ Р 50577.",
          });
        } else {
          violations.push({
            code: "ФЛК-118",
            ruleId: plateRuleId,
            field: "vehiclePlate",
            fixKind: "manual_input",
            autoFixable: false,
            message: `Госномер «${displayPlate}» не соответствует ГОСТ Р 50577 и не поддаётся автоматической нормализации.`,
            manualHint: "Введите корректный госномер ТС из путевого листа (формат А123ВС23).",
          });
        }
      }
    }
  }

  // 3. Влажность (Зерно) / Температура (ВетИС молоко)
  const moist = Number.isFinite(raw.moistureOrTemp) ? raw.moistureOrTemp : 0;
  if (gisId === "zerno") {
    if (entityType === "СДИЗ" && moist <= 0) {
      violations.push({
        code: "ФЛК-308",
        ruleId: "r_g_moist",
        field: "moistureOrTemp",
        fixKind: "manual_input",
        autoFixable: false,
        message: `Не заполнена влажность зерна в СДИЗ (требуется лабораторный замер ${conf.minGrainMoisturePct}–${conf.maxGrainMoisturePct}%).`,
        manualHint: "Введите фактическую влажность из лабораторного протокола элеватора.",
      });
    } else if (moist > 0 && (moist < conf.minGrainMoisturePct || moist > conf.hardMaxMoisturePct)) {
      violations.push({
        code: "ФЛК-308",
        ruleId: "r_g_moist",
        field: "moistureOrTemp",
        fixKind: "manual_input",
        autoFixable: false,
        message: `Влажность зерна ${moist}% вне физического диапазона (${conf.minGrainMoisturePct}–${conf.hardMaxMoisturePct}%).`,
        manualHint: `Проверьте протокол анализа и укажите реальную влажность (${conf.minGrainMoisturePct}–${conf.maxGrainMoisturePct}%).`,
      });
    } else if (isRuleEnabled("r_g_moist") && moist > conf.maxGrainMoisturePct) {
      violations.push({
        code: "ФЛК-309",
        ruleId: "r_g_moist",
        field: "moistureOrTemp",
        fixKind: "manual_input",
        autoFixable: false,
        message: `Влажность ${moist}% превышает базис ФЛК (${conf.maxGrainMoisturePct}%): требуется акт сушки или корректировка порога.`,
        manualHint: `Укажите влажность после подработки (≤ ${conf.maxGrainMoisturePct}%) либо скорректируйте порог ФЛК в «Схемы и НСИ».`,
      });
    }
  } else if (gisId === "vetis" && normStr(raw.cultureOrProduct).includes("молок")) {
    if (isRuleEnabled("r_v_temp") && moist > conf.maxMilkTempC) {
      violations.push({
        code: "ФЛК-614",
        ruleId: "r_v_temp",
        field: "moistureOrTemp",
        fixKind: "manual_input",
        autoFixable: false,
        message: `Температура сырого молока ${moist} °C превышает предел ${conf.maxMilkTempC} °C (ТР ТС 033/2013).`,
        manualHint: `Охладите партию до ≤ ${conf.maxMilkTempC} °C и внесите подтверждённый замер из журнала приёмки.`,
      });
    }
  }

  // 4. Кадастровый номер / Площадка Цербер
  const cadastralRe = /\d{2}:\d{2}:\d{6,7}:\d+/;
  const cerberRe = /RU-\d{2}-\d{6,8}/i;
  if (gisId === "zemlya") {
    if (!cadastralRe.test(raw.fieldOrSite || "")) {
      violations.push({
        code: "ФЛК-512",
        ruleId: "r_s_cadastral",
        field: "fieldOrSite",
        fixKind: "manual_input",
        autoFixable: false,
        message: "Не указан кадастровый номер участка ЕФИС ЗСН (формат XX:XX:XXXXXXX:XX).",
        manualHint: "Допишите реальный кадастровый номер участка из ЕГРН / ЕФИС ЗСН (например, 23:15:0401001:48).",
      });
    }
  } else if (gisId === "vetis") {
    if (isRuleEnabled("r_v_site") && !cerberRe.test(raw.fieldOrSite || "")) {
      violations.push({
        code: "ФЛК-630",
        ruleId: "r_v_site",
        field: "fieldOrSite",
        fixKind: "manual_input",
        autoFixable: false,
        message: "Отсутствует GUID площадки в ФГИС «Цербер» (формат RU-XX-XXXXXXX).",
        manualHint: "Укажите подтверждённый идентификатор площадки в ФГИС «Цербер» (например, RU-23-884120).",
      });
    }
  }

  // 5. НСИ (ОКПД2 / УИН семян / ВетИС GUID)
  if (gisId !== "zemlya") {
    const nsiRuleId =
      gisId === "zerno" ? "r_g_okpd" : gisId === "semena" ? "r_s_uin" : "r_v_guid";
    const nsiCode =
      gisId === "zerno" ? "ФЛК-205" : gisId === "semena" ? "ФЛК-219" : "ФЛК-601";
    const nsiRes = resolveNsiItem(raw.cultureOrProduct, gisId, goldenDict);

    if (!isRuleEnabled(nsiRuleId)) {
      violations.push({
        code: nsiCode,
        ruleId: nsiRuleId,
        field: "cultureOrProduct",
        fixKind: "enable_rule",
        autoFixable: false,
        message: `Правило сопоставления НСИ (${nsiRuleId}) отключено — код справочника не заполнен.`,
        suggestedFixLabel: "Включить правило сопоставления НСИ",
        manualHint: "Включите правило маппинга, чтобы автоматически подставлять коды из Единого словаря НСИ.",
      });
    } else if (!nsiRes.matched) {
      const rawName = raw.cultureOrProduct.trim();
      violations.push({
        code: nsiCode,
        ruleId: nsiRuleId,
        field: "cultureOrProduct",
        fixKind: "nsi_map",
        autoFixable: false,
        message: `Наименование «${rawName || "пусто"}» не найдено в Едином словаре НСИ.`,
        suggestedFixValue: nsiRes.suggested?.label,
        suggestedFixLabel: nsiRes.suggested
          ? `${nsiRes.suggested.code} · ${nsiRes.suggested.label}`
          : "Выбрать эталон из справочника НСИ",
        manualHint: "Привяжите наименование 1С к официальному коду НСИ прямо здесь — правило запомнится для всех похожих документов.",
        nsiSuggestion: rawName
          ? {
              raw1cValue: rawName,
              gisId,
              code: nsiRes.suggested?.code ?? "",
              label: nsiRes.suggested?.label ?? "",
              dictionaryGroup: nsiRes.dictGroup,
              confidence: nsiRes.confidence,
            }
          : undefined,
      });
      if (rawName) {
        const fallbackCode =
          gisId === "zerno"
            ? "01.11.11.111"
            : gisId === "semena"
            ? "SEED-GR-8841"
            : "VET-MILK-0401";
        const fallbackLabel =
          gisId === "zerno"
            ? "Пшеница озимая 3 кл (ОКПД2)"
            : gisId === "semena"
            ? "Ячмень яровой сорт «Вакула» (элита)"
            : "Молоко сырое коровье (ТР ТС 033)";
        nsiCandidate = {
          raw1cValue: rawName,
          gisId,
          confidence: nsiRes.confidence,
          suggestedCode: nsiRes.suggested?.code ?? fallbackCode,
          suggestedLabel: nsiRes.suggested?.label ?? fallbackLabel,
          selectedCode: nsiRes.suggested?.code ?? fallbackCode,
          selectedLabel: nsiRes.suggested?.label ?? fallbackLabel,
          dictionaryGroup: nsiRes.dictGroup,
          flkCodes: [nsiCode],
        };
      }
    } else {
      canonicalCode = nsiRes.code;
      canonicalLabel = nsiRes.label;
      matchedDictId = nsiRes.matchedDictId;
    }
  } else {
    canonicalCode = (raw.fieldOrSite.match(cadastralRe) ?? [""])[0] || undefined;
    canonicalLabel = raw.fieldOrSite;
  }

  // 6. Контрольная сумма ИНН получателя (если проверка включена и колонка есть в выгрузке)
  if (conf.strictInnCheck && raw.receiverInn && raw.receiverInn.trim()) {
    const trimmedInn = raw.receiverInn.trim();
    const digitsOnly = trimmedInn.replace(/\D/g, "");
    const rawInnCheck = validateInnRF(trimmedInn);
    if (trimmedInn !== digitsOnly && validateInnRF(digitsOnly).valid) {
      violations.push({
        code: "ФЛК-104",
        field: "receiverInn",
        fixKind: "safe_auto",
        autoFixable: true,
        message: `ИНН контрагента «${trimmedInn}» содержит лишние пробелы или разделители.`,
        suggestedFixValue: digitsOnly,
        suggestedFixLabel: `Очистить до ${digitsOnly}`,
        manualHint: "Безопасное удаление пробелов и дефисов при валидной контрольной сумме ФНС.",
      });
    } else if (!rawInnCheck.valid) {
      violations.push({
        code: "ФЛК-104",
        field: "receiverInn",
        fixKind: "manual_input",
        autoFixable: false,
        message: `ИНН контрагента «${trimmedInn}»: ${rawInnCheck.reason}`,
        manualHint: "Введите действительный 10- или 12-значный ИНН получателя с корректной контрольной суммой ФНС.",
      });
    }
  }

  // 7. Каренция (ВетИС) и просроченная тара
  const docDateObj = parseIsoDate(raw.docDate);
  const quarantineObj = parseIsoDate(raw.quarantineUntil);
  if (docDateObj && quarantineObj && docDateObj.getTime() < quarantineObj.getTime()) {
    violations.push({
      code: "ФЛК-712",
      field: "quarantineUntil",
      fixKind: "manual_input",
      autoFixable: false,
      message: `Блокировка по каренции: отгрузка ${raw.docDate} раньше окончания срока ожидания (${raw.quarantineUntil}).`,
      manualHint: `Уточните дату снятия каренции по ветжурналу или перенесите дату документа не раньше ${raw.quarantineUntil}.`,
    });
  }
  const tareObj = parseIsoDate(raw.tareExpiry);
  if (docDateObj && tareObj && docDateObj.getTime() > tareObj.getTime()) {
    violations.push({
      code: "ФЛК-715",
      field: "tareExpiry",
      fixKind: "manual_input",
      autoFixable: false,
      message: `Просроченная тара/декларация (срок истёк ${raw.tareExpiry}, дата документа ${raw.docDate}).`,
      manualHint: `Укажите дату нового акта поверки тары/декларации (не раньше ${raw.docDate}).`,
    });
  }

  // 8. Ретро-дата (> conf.maxRetroDays дней от максимальной даты пакета)
  if (docDateObj && meta.batchRefDate) {
    const diffDays = Math.floor(
      (meta.batchRefDate.getTime() - docDateObj.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (diffDays > conf.maxRetroDays) {
      violations.push({
        code: "ФЛК-109",
        field: "docDate",
        fixKind: "manual_input",
        autoFixable: false,
        message: `Ретроспективная дата документа (${raw.docDate}, старше ${conf.maxRetroDays} дней) — требуется акт сторно или правка даты.`,
        manualHint: `Проверьте дату документа (допустимое окно: ${conf.maxRetroDays} дн.) или измените порог ретро-дат в «Схемы и НСИ».`,
      });
    }
  }

  const firstViolation = violations[0];
  const status = violations.length > 0 ? "error" : "delivered";

  const sourceId: SourceId = gisId === "vetis" ? "rfid_farm" : gisId === "zemlya" ? "scouting" : "1c_erp";

  const doc: DocRecord = {
    id: meta.id,
    docNumber: raw.docNumber,
    runId: meta.runId,
    entityType,
    profile,
    gisId,
    sourceId,
    cultureOrProduct: raw.cultureOrProduct || "Не заполнено",
    weightKg,
    weightDisplay: formatWeightDisplay(weightKg, entityType),
    moistureOrTemp: moist,
    vehiclePlate: displayPlate,
    fieldOrSite: raw.fieldOrSite || "Не заполнено",
    status,
    flkError: firstViolation ? { ...firstViolation } : undefined,
    flkViolations: violations,
    rawSource: raw,
    docDate: raw.docDate,
    receiverInn: raw.receiverInn,
    canonicalCode,
    canonicalLabel,
    tareExpiry: raw.tareExpiry,
    quarantineUntil: raw.quarantineUntil,
    createdAt: meta.createdAt,
  };

  return { doc, nsiCandidate, matchedDictId };
}

/* ============================================================================
   4. РЕАКТИВНЫЙ ПЕРЕСЧЁТ ВСЕГО РАБОЧЕГО КОНТУРА (0% МОКОВ)
   ============================================================================ */

const GIS_META: Record<
  GisId,
  { code: string; name: string; desc: string; profile: FarmProfile; sourceIds: SourceId[]; sourceLabels: string[] }
> = {
  zerno: {
    code: "РП-01",
    name: "1С → ФГИС «Зерно» (реальный импорт)",
    desc: "Партии зерна и СДИЗ из загруженных выгрузок 1С",
    profile: "crop",
    sourceIds: ["1c_erp"],
    sourceLabels: ["1С / Выгрузка CSV"],
  },
  semena: {
    code: "РП-02",
    name: "1С → ФГИС «Семеноводство»",
    desc: "Партии семян, сорта и УИН из реальных файлов",
    profile: "crop",
    sourceIds: ["1c_erp"],
    sourceLabels: ["1С / Выгрузка CSV"],
  },
  zemlya: {
    code: "РП-03",
    name: "1С → ЕФИС ЗСН (Контуры полей)",
    desc: "Сверка кадастровых номеров и площадей участков",
    profile: "crop",
    sourceIds: ["scouting"],
    sourceLabels: ["Учёт полей / CSV"],
  },
  vetis: {
    code: "РП-04",
    name: "1С / Стадо → ВетИС («Меркурий» и «Хорриот»)",
    desc: "Сырое молоко, фуражные перетоки и КРС",
    profile: "livestock",
    sourceIds: ["rfid_farm"],
    sourceLabels: ["Учёт стада / CSV"],
  },
};

export function recomputeLiveWorkspace(input: {
  docs: DocRecord[];
  runsHistory: RunHistoryItem[];
  rules: MappingRule[];
  goldenDict: GoldenDictEntry[];
  endpoints: EndpointConfig[];
  customTransfers: TransferPipeline[];
  baseGisNodes: GisNodeState[];
  flkThresholds?: Partial<FlkConfig>;
}): RecomputeResult {
  // Находим максимальную дату среди загруженных документов для честной проверки ретро-даты
  let maxDate: Date | null = null;
  for (const d of input.docs) {
    const dt = parseIsoDate(d.rawSource?.docDate ?? d.docDate);
    if (dt && (!maxDate || dt.getTime() > maxDate.getTime())) {
      maxDate = dt;
    }
  }

  const dictUsage = new Map<string, number>();
  const conflictMap = new Map<string, NsiConflictItem>();
  const recomputedDocs: DocRecord[] = [];

  for (const existing of input.docs) {
    const raw: Raw1CRow = existing.rawSource ?? {
      rowIndex: 0,
      docNumber: existing.docNumber,
      docDate: existing.docDate,
      profile: existing.profile,
      gisTarget: existing.gisId,
      entityType: existing.entityType,
      cultureOrProduct: existing.cultureOrProduct,
      weightKg: existing.weightKg,
      moistureOrTemp: existing.moistureOrTemp,
      vehiclePlate: existing.vehiclePlate,
      fieldOrSite: existing.fieldOrSite,
      receiverInn: existing.receiverInn,
      tareExpiry: existing.tareExpiry,
      quarantineUntil: existing.quarantineUntil,
    };

    const res = evaluateDocRecord(
      raw,
      {
        id: existing.id,
        runId: existing.runId,
        createdAt: existing.createdAt,
        batchRefDate: maxDate,
      },
      input.rules,
      input.goldenDict,
      input.flkThresholds
    );

    if (res.doc.status !== "error" && existing.receiptUuid) {
      res.doc.receiptUuid = existing.receiptUuid;
      res.doc.signedAt = existing.signedAt;
    }

    recomputedDocs.push(res.doc);

    if (res.matchedDictId) {
      dictUsage.set(res.matchedDictId, (dictUsage.get(res.matchedDictId) ?? 0) + 1);
    }

    if (res.nsiCandidate) {
      const key = `${res.nsiCandidate.gisId}::${normStr(res.nsiCandidate.raw1cValue)}`;
      const prev = conflictMap.get(key);
      if (prev) {
        prev.affectedDocs += 1;
      } else {
        conflictMap.set(key, {
          ...res.nsiCandidate,
          id: `nsi-live-${conflictMap.size + 1}`,
          affectedDocs: 1,
        });
      }
    }
  }

  const updatedGoldenDict = input.goldenDict.map((g) => ({
    ...g,
    usageCount: dictUsage.get(g.id) ?? 0,
  }));

  const validByGis: Record<GisId, number> = { zerno: 0, semena: 0, zemlya: 0, vetis: 0 };
  const errByGis: Record<GisId, number> = { zerno: 0, semena: 0, zemlya: 0, vetis: 0 };
  const totalByGis: Record<GisId, number> = { zerno: 0, semena: 0, zemlya: 0, vetis: 0 };

  for (const d of recomputedDocs) {
    totalByGis[d.gisId]++;
    if (d.status === "error") errByGis[d.gisId]++;
    else validByGis[d.gisId]++;
  }

  const endpointByGis = new Map<GisId, EndpointConfig>();
  for (const ep of input.endpoints) {
    if (ep.kind === "target" && ep.gisId) endpointByGis.set(ep.gisId, ep);
  }

  const gisNodes: GisNodeState[] = input.baseGisNodes.map((g) => {
    const ep = endpointByGis.get(g.id);
    return {
      ...g,
      health: ep?.status === "offline" ? "down" : ep?.status === "throttled" ? "throttled" : "healthy",
      latencyMs: ep?.latencyMs ?? 0,
      deliveredCount: validByGis[g.id],
      errorCount: errByGis[g.id],
      queuedCount: 0,
      draining: false,
    };
  });

  const endpoints: EndpointConfig[] = input.endpoints.map((ep) => {
    if (ep.kind === "source") {
      return { ...ep, docsToday: recomputedDocs.length, queuedCount: 0 };
    }
    if (ep.gisId) {
      return { ...ep, docsToday: validByGis[ep.gisId], queuedCount: 0 };
    }
    return ep;
  });

  const autoTransfers: TransferPipeline[] = (["zerno", "semena", "zemlya", "vetis"] as GisId[])
    .filter((gid) => totalByGis[gid] > 0)
    .map((gid) => {
      const m = GIS_META[gid];
      const total = totalByGis[gid];
      const valid = validByGis[gid];
      const errors = errByGis[gid];
      const ep = endpointByGis.get(gid);
      const passPct = total > 0 ? Number(((valid / total) * 100).toFixed(1)) : 100;

      return {
        id: `tr-live-${gid}`,
        code: m.code,
        name: m.name,
        description: m.desc,
        mode: "batch",
        modeLabel: "Локальный ETL",
        profile: m.profile,
        sourceIds: m.sourceIds,
        sourceLabels: m.sourceLabels,
        targetGis: [gid],
        status: errors > 0 && valid === 0 ? "error" : "active",
        userPaused: false,
        statusReason:
          errors > 0
            ? `${errors} строк в карантине ФЛК (требуют правки или правила НСИ)`
            : "Все строки прошли ФЛК и готовы к экспорту пакета",
        baseLagMs: ep?.latencyMs ?? 0,
        lagMs: ep?.latencyMs ?? 0,
        rowsPerHour: total,
        effectiveRowsPerHour: valid,
        totalTransferred: valid,
        queuedInOutbox: 0,
        flkPassPct: passPct,
        schedule: "По импорту файла",
        lastSyncAt: recomputedDocs.find((d) => d.gisId === gid)?.createdAt ?? "—",
        logs: [
          {
            time: recomputedDocs.find((d) => d.gisId === gid)?.createdAt ?? "—",
            level: errors > 0 ? "ВНИМАНИЕ" : "ИНФО",
            message: `Обработано ${total} строк: валидно ${valid}, в карантине ФЛК ${errors} (${passPct}%).`,
          },
        ],
      };
    });

  const customWithRealCounts = input.customTransfers.map((ct) => {
    const valid = ct.targetGis.reduce((acc, g) => acc + validByGis[g], 0);
    const total = ct.targetGis.reduce((acc, g) => acc + totalByGis[g], 0);
    const passPct = total > 0 ? Number(((valid / total) * 100).toFixed(1)) : 100;
    return {
      ...ct,
      totalTransferred: valid,
      queuedInOutbox: 0,
      flkPassPct: passPct,
      status: ct.userPaused ? ("paused" as const) : ("active" as const),
    };
  });

  const runsHistory: RunHistoryItem[] = input.runsHistory.map((run) => {
    const runDocs = recomputedDocs.filter((d) => d.runId === run.id);
    if (runDocs.length === 0) return run;
    const byGis: Record<GisId, number> = { zerno: 0, semena: 0, zemlya: 0, vetis: 0 };
    let delivered = 0;
    let errors = 0;
    for (const d of runDocs) {
      byGis[d.gisId]++;
      if (d.status === "error") errors++;
      else delivered++;
    }
    return {
      ...run,
      totalRows: runDocs.length,
      delivered,
      queued: 0,
      errors,
      byGis,
    };
  });

  const hourlyData: HourlyPoint[] = runsHistory
    .slice(0, 12)
    .reverse()
    .map((r) => ({
      hour: r.startedAt.slice(0, 5) || r.label.slice(0, 8),
      zerno: r.byGis.zerno,
      semena: r.byGis.semena,
      zemlya: r.byGis.zemlya,
      vetis: r.byGis.vetis,
      anomaly: r.errors > 0 ? `${r.errors} ошибок ФЛК в пакете` : undefined,
    }));

  const throughputSeries: ThroughputPoint[] = hourlyData.map((h) => ({
    time: h.hour,
    zerno: h.zerno,
    semena: h.semena,
    zemlya: h.zemlya,
    vetis: h.vetis,
    buffered: 0,
    total: h.zerno + h.semena + h.zemlya + h.vetis,
  }));

  const validTotal = recomputedDocs.filter((d) => d.status !== "error").length;
  const quarantineTotal = recomputedDocs.length - validTotal;

  return {
    docs: recomputedDocs,
    nsiConflicts: Array.from(conflictMap.values()),
    goldenDict: updatedGoldenDict,
    gisNodes,
    transfers: [...autoTransfers, ...customWithRealCounts],
    endpoints,
    hourlyData,
    throughputSeries,
    runsHistory,
    stats: {
      total: recomputedDocs.length,
      valid: validTotal,
      quarantine: quarantineTotal,
      queued: 0,
    },
  };
}

/* ============================================================================
   5. LOCALSTORAGE PERSISTENCE ДЛЯ РАБОЧЕГО РЕЖИМА
   ============================================================================ */

export function loadLiveWorkspaceFromStorage(): LiveWorkspacePersist | null {
  try {
    const raw = window.localStorage.getItem(LIVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LiveWorkspacePersist;
    if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.docs)) {
      return null;
    }
    if (Array.isArray(parsed.endpoints)) {
      parsed.endpoints = parsed.endpoints.map((ep) => {
        if (
          ep.id === "ep-live-1c" &&
          (ep.host.includes("httpbin.org") || ep.host.includes("127.0.0.1:8081"))
        ) {
          return {
            ...ep,
            name: "1С:Агрокомплекс 8.3 (Песочница OData)",
            protocol: "Standard OData v3 / JSON",
            host: "http://127.0.0.1:8091/agro/odata/standard.odata",
            authType: "OData v3 / CORS + Write-Back",
            version: "1С 8.3 · standard.odata",
            probeNote: "Нажмите «Забрать OData» или «Пинг»",
          };
        }
        if (ep.name.includes("ЕФГИС ЗСН")) {
          return { ...ep, name: ep.name.replace("ЕФГИС ЗСН", "ЕФИС ЗСН") };
        }
        return ep;
      });
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveLiveWorkspaceToStorage(payload: LiveWorkspacePersist): boolean {
  try {
    window.localStorage.setItem(LIVE_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    try {
      const compact: LiveWorkspacePersist = {
        ...payload,
        eventLogs: payload.eventLogs.slice(0, 20),
      };
      window.localStorage.setItem(LIVE_STORAGE_KEY, JSON.stringify(compact));
      return true;
    } catch {
      return false;
    }
  }
}

export function clearLiveWorkspaceStorage(): void {
  try {
    window.localStorage.removeItem(LIVE_STORAGE_KEY);
  } catch {
    // ignore
  }
}
