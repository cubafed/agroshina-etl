import type { DocEntityType, DocRecord, GisId, Raw1CRow } from "@/types/etl";

export interface ODataPullResult {
  rows: Raw1CRow[];
  rawCount: number;
  elapsedMs: number;
  endpointUrl: string;
  serviceLabel: string;
}

export interface ODataWriteBackResult {
  written: number;
  elapsedMs: number;
  registerUrl: string;
  receiptMap: Record<string, string>;
}

function normalizeODataBase(rawHost: string): string {
  const trimmed = rawHost.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("127.0.0.1") || trimmed.startsWith("localhost")) {
    return `http://${trimmed}`;
  }
  return `https://${trimmed}`;
}

function resolveCollectionUrl(rawHost: string): string {
  const base = normalizeODataBase(rawHost);
  if (!base) throw new Error("Не указан адрес подключения 1С OData.");
  const u = new URL(base);
  const pathClean = u.pathname.replace(/\/+$/, "");
  if (!/\/(Document_|Catalog_|InformationRegister_)/i.test(pathClean) && !pathClean.endsWith(".json")) {
    u.pathname = `${pathClean}/Document_AgroShipment`;
  }
  if (!u.searchParams.has("$format")) {
    u.searchParams.set("$format", "json");
  }
  return u.toString();
}

function resolveReceiptsUrl(rawHost: string): string {
  const base = normalizeODataBase(rawHost);
  if (!base) throw new Error("Не указан адрес подключения 1С OData.");
  const u = new URL(base);
  const pathClean = u.pathname.replace(/\/+$/, "");
  if (/\/InformationRegister_/i.test(pathClean)) {
    u.search = "";
    return u.toString();
  }
  const rootPath = pathClean.replace(/\/(Document_|Catalog_)[^/]*$/i, "");
  u.pathname = `${rootPath}/InformationRegister_AgroshinaReceipts`;
  u.search = "";
  return u.toString();
}

function normalizeGisId(val: unknown): GisId | undefined {
  const low = String(val ?? "").toLowerCase().trim();
  if (low === "zerno" || low.includes("зерн")) return "zerno";
  if (low === "semena" || low.includes("семен")) return "semena";
  if (low === "zemlya" || low.includes("земл") || low.includes("ефис")) return "zemlya";
  if (low === "vetis" || low.includes("вет") || low.includes("меркур")) return "vetis";
  return undefined;
}

function normalizeEntityType(val: unknown): DocEntityType | undefined {
  const s = String(val ?? "").trim();
  if (s === "СДИЗ" || s === "Партия" || s === "ВСД" || s === "Поле" || s === "Семена") {
    return s;
  }
  return undefined;
}

function pickString(obj: Record<string, unknown>, keys: string[], fallback = ""): string {
  for (const k of keys) {
    const v = obj[k];
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      return String(v).trim();
    }
  }
  return fallback;
}

function pickNumber(obj: Record<string, unknown>, keys: string[], fallback = 0): number {
  for (const k of keys) {
    const v = obj[k];
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      const n = Number(String(v).replace(/\s/g, "").replace(",", "."));
      if (Number.isFinite(n)) return n;
    }
  }
  return fallback;
}

export function mapODataItemToRaw1CRow(item: Record<string, unknown>, idx: number): Raw1CRow {
  const docNumber = pickString(
    item,
    ["Number", "doc_number", "docNumber", "Номер", "Ref_Key"],
    `1С-ODATA-${idx + 1}`
  );
  const cultureOrProduct = pickString(
    item,
    ["Номенклатура", "product", "cultureOrProduct", "Культура", "Продукция", "Description"],
    "Без наименования"
  );
  const weightKg = pickNumber(
    item,
    ["МассаНеттоКг", "weight_kg", "weightKg", "МассаКг", "Количество"],
    0
  );
  const moistureOrTemp = pickNumber(
    item,
    ["ВлажностьПроц", "moisture_or_temp", "moistureOrTemp", "Температура", "Влажность"],
    12.5
  );
  const vehiclePlate = pickString(
    item,
    ["ГосномерТС", "vehicle_plate", "vehiclePlate", "Транспорт"],
    "—"
  );
  const fieldOrSite = pickString(
    item,
    ["ПолеКадастр", "field_or_site", "fieldOrSite", "Поле", "Площадка"],
    "—"
  );
  const receiverInn = pickString(
    item,
    ["ИННПолучателя", "receiver_inn", "receiverInn", "ИНН"],
    ""
  );
  const gisTarget = normalizeGisId(
    item["ЦелеваяГИС"] ?? item["gis"] ?? item["gisTarget"] ?? item["gisId"]
  );
  const entityType = normalizeEntityType(
    item["ТипДокумента"] ?? item["entity_type"] ?? item["entityType"]
  );
  const profileRaw = String(item["Направление"] ?? item["profile"] ?? "").toLowerCase();
  const profile: "crop" | "livestock" | undefined =
    profileRaw === "livestock" || gisTarget === "vetis"
      ? "livestock"
      : profileRaw === "crop"
      ? "crop"
      : undefined;

  const rawDate = pickString(item, ["Date", "doc_date", "Дата"], "");

  return {
    rowIndex: idx + 1,
    docNumber,
    docDate: rawDate || undefined,
    profile,
    gisTarget,
    entityType,
    cultureOrProduct,
    weightKg,
    moistureOrTemp,
    vehiclePlate,
    fieldOrSite,
    receiverInn: receiverInn || undefined,
    tareExpiry: pickString(item, ["СрокГодностиТары", "tare_expiry"], "") || undefined,
    quarantineUntil: pickString(item, ["СрокКаренцииДо", "quarantine_until"], "") || undefined,
  };
}

export async function fetch1CODataDocuments(rawHost: string, timeoutMs = 6000): Promise<ODataPullResult> {
  const endpointUrl = resolveCollectionUrl(rawHost);
  const started = performance.now();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch(endpointUrl, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    const elapsedMs = Math.max(1, Math.round(performance.now() - started));

    if (!resp.ok) {
      throw new Error(`1С OData вернул HTTP ${resp.status} ${resp.statusText}`);
    }

    const rawText = await resp.text();
    if (!rawText.trim()) {
      throw new Error(
        `Узел ${endpointUrl} вернул пустой ответ вместо OData JSON. Укажите адрес 1С OData (например http://127.0.0.1:8091/agro/odata/standard.odata).`
      );
    }

    let json: Record<string, unknown> | unknown[];
    try {
      json = JSON.parse(rawText) as Record<string, unknown> | unknown[];
    } catch {
      throw new Error(
        `Ответ от ${endpointUrl} не является OData JSON. Проверьте адрес подключения в разделе «Подключения».`
      );
    }
    const list: Record<string, unknown>[] = Array.isArray(json)
      ? (json as Record<string, unknown>[])
      : Array.isArray(json.value)
      ? (json.value as Record<string, unknown>[])
      : Array.isArray((json.d as Record<string, unknown> | undefined)?.results)
      ? (((json.d as Record<string, unknown>).results) as Record<string, unknown>[])
      : [];

    const rows = list.map((item, idx) => mapODataItemToRaw1CRow(item, idx));
    return {
      rows,
      rawCount: list.length,
      elapsedMs,
      endpointUrl,
      serviceLabel: "1С:Агрокомплекс OData v3",
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error(`Таймаут подключения к 1С OData (${timeoutMs} мс): ${endpointUrl}`);
    }
    throw err instanceof Error ? err : new Error(String(err));
  } finally {
    window.clearTimeout(timer);
  }
}

export async function pushWriteBackTo1COData(
  rawHost: string,
  validDocs: DocRecord[],
  orgInn = "",
  timeoutMs = 6000
): Promise<ODataWriteBackResult> {
  const registerUrl = resolveReceiptsUrl(rawHost);
  const started = performance.now();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  const records = validDocs.map((doc) => ({
    DocNumber: doc.docNumber,
    GisId: doc.gisId,
    CanonicalCode: doc.canonicalCode ?? "",
    Status: "VALIDATED_BY_AGROSHINA",
    QrPayload: [
      "AGROSHINA",
      doc.docNumber,
      doc.gisId.toUpperCase(),
      doc.canonicalCode ?? "NO_CODE",
      doc.weightDisplay,
      doc.vehiclePlate,
      doc.receiverInn ?? orgInn,
    ].join("|"),
  }));

  try {
    const resp = await fetch(registerUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ records }),
      signal: controller.signal,
    });
    const elapsedMs = Math.max(1, Math.round(performance.now() - started));

    if (!resp.ok) {
      throw new Error(`Регистр 1С вернул HTTP ${resp.status} ${resp.statusText}`);
    }

    const rawText = await resp.text();
    let json: {
      written?: number;
      records?: { DocNumber: string; ReceiptUuid: string }[];
    } = {};
    if (rawText.trim()) {
      try {
        json = JSON.parse(rawText) as {
          written?: number;
          records?: { DocNumber: string; ReceiptUuid: string }[];
        };
      } catch {
        throw new Error(`Регистр 1С вернул некорректный JSON (${registerUrl}).`);
      }
    }

    const receiptMap: Record<string, string> = {};
    (json.records ?? []).forEach((r) => {
      if (r.DocNumber && r.ReceiptUuid) {
        receiptMap[r.DocNumber] = r.ReceiptUuid;
      }
    });

    return {
      written: json.written ?? Object.keys(receiptMap).length,
      elapsedMs,
      registerUrl,
      receiptMap,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error(`Таймаут Write-Back в 1С (${timeoutMs} мс)`);
    }
    throw err instanceof Error ? err : new Error(String(err));
  } finally {
    window.clearTimeout(timer);
  }
}
