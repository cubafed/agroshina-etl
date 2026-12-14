import type {
  DocRecord,
  EndpointConfig,
  GoldenDictEntry,
  MappingRule,
  TransferPipeline,
} from "../types/etl";

export interface BusConfigExport {
  schemaVersion: 1;
  exportedAt: string;
  app: "agroshina-etl";
  mappingRules: MappingRule[];
  goldenDict: GoldenDictEntry[];
  endpoints: EndpointConfig[];
  customTransfers: TransferPipeline[];
}

export function escapeXml(value: string | number | undefined | null): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function fnv1aHex(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).toUpperCase().padStart(8, "0");
}

function dateStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

export function generateZernoSdizJson(docs: DocRecord[]): {
  content: string;
  count: number;
  fileName: string;
} {
  const valid = docs.filter((d) => d.gisId === "zerno" && d.status !== "error");
  const payload = {
    schema: "urn:mcx:fgis:zerno:sdiz:v2",
    generatedAt: new Date().toISOString(),
    count: valid.length,
    documents: valid.map((d) => {
      const massTons = Number((d.weightKg / 1000).toFixed(3));
      const base = {
        docNumber: d.docNumber,
        docDate: d.docDate ?? dateStamp(),
        entityType: d.entityType,
        okpd2Code: d.canonicalCode ?? "01.11.11.111",
        cultureName: d.canonicalLabel ?? d.cultureOrProduct,
        raw1cName: d.cultureOrProduct,
        massKg: d.weightKg,
        massTons,
        moisturePct: d.moistureOrTemp,
        vehiclePlateGost: d.vehiclePlate,
        originField: d.fieldOrSite,
        consigneeInn: d.receiverInn ?? null,
      };
      return {
        ...base,
        checksumFnv1a: fnv1aHex(JSON.stringify(base)),
      };
    }),
  };

  return {
    content: JSON.stringify(payload, null, 2),
    count: valid.length,
    fileName: `fgis_zerno_sdiz_${dateStamp()}.json`,
  };
}

export function generateZernoSdizXml(docs: DocRecord[]): {
  content: string;
  count: number;
  fileName: string;
} {
  const valid = docs.filter((d) => d.gisId === "zerno" && d.status !== "error");
  const now = new Date().toISOString();
  const items = valid
    .map((d) => {
      const massTons = (d.weightKg / 1000).toFixed(3);
      return `  <zerno:SdizDocument id="${escapeXml(d.docNumber)}">
    <zerno:DocDate>${escapeXml(d.docDate ?? dateStamp())}</zerno:DocDate>
    <zerno:EntityType>${escapeXml(d.entityType)}</zerno:EntityType>
    <zerno:Okpd2Code>${escapeXml(d.canonicalCode ?? "01.11.11.111")}</zerno:Okpd2Code>
    <zerno:CultureName>${escapeXml(d.canonicalLabel ?? d.cultureOrProduct)}</zerno:CultureName>
    <zerno:MassTons>${escapeXml(massTons)}</zerno:MassTons>
    <zerno:MoisturePct>${escapeXml(d.moistureOrTemp)}</zerno:MoisturePct>
    <zerno:VehiclePlate>${escapeXml(d.vehiclePlate)}</zerno:VehiclePlate>
    <zerno:OriginLocation>${escapeXml(d.fieldOrSite)}</zerno:OriginLocation>${
      d.receiverInn
        ? `\n    <zerno:ConsigneeInn>${escapeXml(d.receiverInn)}</zerno:ConsigneeInn>`
        : ""
    }
  </zerno:SdizDocument>`;
    })
    .join("\n");

  const content = `<?xml version="1.0" encoding="UTF-8"?>
<zerno:SdizBatch xmlns:zerno="urn:mcx:fgis:zerno:sdiz:v2" generatedAt="${escapeXml(now)}" count="${valid.length}">
${items}
</zerno:SdizBatch>
`;

  return {
    content,
    count: valid.length,
    fileName: `fgis_zerno_sdiz_${dateStamp()}.xml`,
  };
}

export function generateVetisSoapXml(docs: DocRecord[]): {
  content: string;
  count: number;
  fileName: string;
} {
  const valid = docs.filter((d) => d.gisId === "vetis" && d.status !== "error");
  const now = new Date().toISOString();
  const entries = valid
    .map((d) => {
      const cerberMatch = d.fieldOrSite.match(/RU-\d{2}-\d{6,8}/i);
      const cerberGuid = cerberMatch ? cerberMatch[0].toUpperCase() : "RU-61-0048192";
      return `      <merc:consignment>
        <merc:localTransactionId>${escapeXml(d.docNumber)}</merc:localTransactionId>
        <merc:issueDate>${escapeXml(d.docDate ?? dateStamp())}</merc:issueDate>
        <merc:productGuid>${escapeXml(d.canonicalCode ?? "VET-MILK-0401")}</merc:productGuid>
        <merc:productName>${escapeXml(d.canonicalLabel ?? d.cultureOrProduct)}</merc:productName>
        <merc:volumeKg>${escapeXml(d.weightKg)}</merc:volumeKg>
        <merc:storageTempC>${escapeXml(d.moistureOrTemp)}</merc:storageTempC>
        <merc:transportNumber>${escapeXml(d.vehiclePlate)}</merc:transportNumber>
        <merc:enterpriseCerberId>${escapeXml(cerberGuid)}</merc:enterpriseCerberId>
      </merc:consignment>`;
    })
    .join("\n");

  const content = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"
  xmlns:ws="http://api.vetrf.ru/schema/cdm/application/ws-definitions"
  xmlns:merc="http://api.vetrf.ru/schema/cdm/mercury/g2b/applications/v2">
  <soapenv:Header/>
  <soapenv:Body>
    <ws:submitApplicationRequest generatedAt="${escapeXml(now)}" count="${valid.length}">
${entries}
    </ws:submitApplicationRequest>
  </soapenv:Body>
</soapenv:Envelope>
`;

  return {
    content,
    count: valid.length,
    fileName: `vetis_mercury_soap_${dateStamp()}.xml`,
  };
}

export function generateSingleDocPackage(doc: DocRecord): {
  format: "xml" | "json";
  content: string;
  fileName: string;
} {
  if (doc.gisId === "vetis") {
    const res = generateVetisSoapXml([doc]);
    return { format: "xml", content: res.content, fileName: `${doc.docNumber}_vetis.xml` };
  }
  if (doc.gisId === "zerno") {
    const res = generateZernoSdizXml([doc]);
    return { format: "xml", content: res.content, fileName: `${doc.docNumber}_zerno.xml` };
  }
  return {
    format: "json",
    fileName: `${doc.docNumber}_${doc.gisId}.json`,
    content: JSON.stringify(
      {
        schema: `urn:mcx:fgis:${doc.gisId}:v2`,
        docNumber: doc.docNumber,
        docDate: doc.docDate ?? dateStamp(),
        entityType: doc.entityType,
        canonicalCode: doc.canonicalCode ?? null,
        canonicalLabel: doc.canonicalLabel ?? doc.cultureOrProduct,
        weightKg: doc.weightKg,
        moistureOrTemp: doc.moistureOrTemp,
        vehiclePlate: doc.vehiclePlate,
        fieldOrSite: doc.fieldOrSite,
        receiverInn: doc.receiverInn ?? null,
        flkStatus: doc.status === "error" ? "QUARANTINE" : "VALID",
        flkViolations: doc.flkViolations ?? (doc.flkError ? [doc.flkError] : []),
      },
      null,
      2
    ),
  };
}

export function generateCleanCsv(docs: DocRecord[]): {
  content: string;
  count: number;
  fileName: string;
} {
  const esc = (v: string | number | undefined | null) => {
    const s = String(v ?? "");
    return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = [
    "doc_number",
    "doc_date",
    "gis_target",
    "entity_type",
    "culture_canonical",
    "canonical_code",
    "weight_kg",
    "weight_tons",
    "moisture_or_temp",
    "vehicle_plate_gost",
    "field_or_site",
    "receiver_inn",
    "flk_status",
    "flk_codes",
  ].join(";");

  const rows = docs.map((d) =>
    [
      d.docNumber,
      d.docDate ?? "",
      d.gisId,
      d.entityType,
      d.canonicalLabel ?? d.cultureOrProduct,
      d.canonicalCode ?? "",
      d.weightKg,
      (d.weightKg / 1000).toFixed(3),
      d.moistureOrTemp,
      d.vehiclePlate,
      d.fieldOrSite,
      d.receiverInn ?? "",
      d.status === "error" ? "QUARANTINE" : "VALID",
      (d.flkViolations?.map((v) => v.code) ?? (d.flkError ? [d.flkError.code] : [])).join(","),
    ]
      .map(esc)
      .join(";")
  );

  return {
    content: "\uFEFF" + [header, ...rows].join("\n"),
    count: docs.length,
    fileName: `agroshina_clean_${dateStamp()}.csv`,
  };
}

export function serializeBusConfig(
  cfg: Omit<BusConfigExport, "schemaVersion" | "exportedAt" | "app">
): string {
  const payload: BusConfigExport = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    app: "agroshina-etl",
    ...cfg,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBusConfig(jsonText: string): BusConfigExport {
  const parsed = JSON.parse(jsonText) as Partial<BusConfigExport>;
  if (
    !parsed ||
    parsed.app !== "agroshina-etl" ||
    parsed.schemaVersion !== 1 ||
    !Array.isArray(parsed.mappingRules) ||
    !Array.isArray(parsed.goldenDict) ||
    !Array.isArray(parsed.endpoints)
  ) {
    throw new Error("Некорректный формат файла конфигурации АгроШины (JSON)");
  }
  return {
    schemaVersion: 1,
    exportedAt: parsed.exportedAt ?? new Date().toISOString(),
    app: "agroshina-etl",
    mappingRules: parsed.mappingRules,
    goldenDict: parsed.goldenDict,
    endpoints: parsed.endpoints,
    customTransfers: Array.isArray(parsed.customTransfers) ? parsed.customTransfers : [],
  };
}

export function downloadTextFile(fileName: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
