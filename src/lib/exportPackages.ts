import type {
  DocRecord,
  EndpointConfig,
  FlkThresholds,
  GisId,
  GoldenDictEntry,
  MappingRule,
  NsiConflictItem,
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
  flkThresholds?: FlkThresholds;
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

export function generateZernoSdizXml(
  docs: DocRecord[],
  includeErrors = false
): {
  content: string;
  count: number;
  fileName: string;
} {
  const valid = docs.filter(
    (d) => d.gisId === "zerno" && (includeErrors || d.status !== "error")
  );
  const now = new Date().toISOString();
  const items = valid
    .map((d) => {
      const massTons = (d.weightKg / 1000).toFixed(3);
      const flkComment =
        d.status === "error"
          ? `\n    <!-- КАРАНТИН ФЛК: ${escapeXml(
              (d.flkViolations ?? (d.flkError ? [d.flkError] : []))
                .map((v) => `${v.code}: ${v.message}`)
                .join(" | ")
            )} -->`
          : "";
      return `  <zerno:SdizDocument id="${escapeXml(d.docNumber)}" status="${
        d.status === "error" ? "QUARANTINE_DRAFT" : "READY"
      }">${flkComment}
    <zerno:DocDate>${escapeXml(d.docDate ?? dateStamp())}</zerno:DocDate>
    <zerno:EntityType>${escapeXml(d.entityType)}</zerno:EntityType>
    <zerno:Okpd2Code>${escapeXml(d.canonicalCode ?? "UNMAPPED")}</zerno:Okpd2Code>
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

export function generateVetisSoapXml(
  docs: DocRecord[],
  includeErrors = false
): {
  content: string;
  count: number;
  fileName: string;
} {
  const valid = docs.filter(
    (d) => d.gisId === "vetis" && (includeErrors || d.status !== "error")
  );
  const now = new Date().toISOString();
  const entries = valid
    .map((d) => {
      const cerberMatch = d.fieldOrSite.match(/RU-\d{2}-\d{6,8}/i);
      const cerberGuid = cerberMatch ? cerberMatch[0].toUpperCase() : "UNMAPPED_CERBER";
      const flkComment =
        d.status === "error"
          ? `\n        <!-- КАРАНТИН ФЛК: ${escapeXml(
              (d.flkViolations ?? (d.flkError ? [d.flkError] : []))
                .map((v) => `${v.code}: ${v.message}`)
                .join(" | ")
            )} -->`
          : "";
      return `      <merc:consignment status="${
        d.status === "error" ? "QUARANTINE_DRAFT" : "READY"
      }">${flkComment}
        <merc:localTransactionId>${escapeXml(d.docNumber)}</merc:localTransactionId>
        <merc:issueDate>${escapeXml(d.docDate ?? dateStamp())}</merc:issueDate>
        <merc:productGuid>${escapeXml(d.canonicalCode ?? "UNMAPPED")}</merc:productGuid>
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
    const res = generateVetisSoapXml([doc], true);
    return { format: "xml", content: res.content, fileName: `${doc.docNumber}_vetis.xml` };
  }
  if (doc.gisId === "zerno") {
    const res = generateZernoSdizXml([doc], true);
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
    "receipt_uuid",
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
      d.receiptUuid ?? "",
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

const GIS_REPORT_LABELS: Record<GisId, string> = {
  zerno: "ФГИС «Зерно»",
  semena: "ФГИС «Семеноводство»",
  zemlya: "ЕФИС ЗСН (Земля)",
  vetis: "ВетИС («Меркурий» / «Хорриот»)",
};

const FIX_KIND_LABELS: Record<string, string> = {
  safe_auto: "Безопасный автофикс",
  enable_rule: "Включение правила",
  nsi_map: "Привязка НСИ",
  manual_input: "Ручная правка оператора",
};

export function generateAgroRentgenReportHtml(input: {
  orgName: string;
  orgInn: string;
  docs: DocRecord[];
  nsiConflicts: NsiConflictItem[];
  flkThresholds: FlkThresholds;
  dataMode: "demo" | "live";
}): {
  content: string;
  fileName: string;
} {
  const { orgName, orgInn, docs, nsiConflicts, flkThresholds, dataMode } = input;
  const total = docs.length;
  const validDocs = docs.filter((d) => d.status !== "error");
  const errorDocs = docs.filter((d) => d.status === "error");
  const writtenBackDocs = docs.filter((d) => Boolean(d.receiptUuid));
  const readinessPct = total > 0 ? Number(((validDocs.length / total) * 100).toFixed(1)) : 0;

  // Оценка сэкономленных ручных минут (3.5 мин на ручной перенос одного валидного документа)
  const savedHours = ((validDocs.length * 3.5) / 60).toFixed(1);

  const byGis = (["zerno", "semena", "zemlya", "vetis"] as GisId[]).map((gid) => {
    const subset = docs.filter((d) => d.gisId === gid);
    const ok = subset.filter((d) => d.status !== "error").length;
    const err = subset.length - ok;
    const pct = subset.length > 0 ? Math.round((ok / subset.length) * 100) : 100;
    return { gid, label: GIS_REPORT_LABELS[gid], total: subset.length, ok, err, pct };
  });

  const codeStats = new Map<
    string,
    { code: string; count: number; fixKind: string; sampleMessage: string }
  >();
  let safeAutoDocCount = 0;
  let manualOnlyDocCount = 0;

  for (const d of errorDocs) {
    const vList = d.flkViolations && d.flkViolations.length > 0
      ? d.flkViolations
      : d.flkError
      ? [d.flkError]
      : [];
    const hasAuto = vList.some((v) => v.fixKind === "safe_auto" || v.autoFixable);
    if (hasAuto && vList.every((v) => v.fixKind === "safe_auto" || v.autoFixable)) {
      safeAutoDocCount++;
    } else {
      manualOnlyDocCount++;
    }
    for (const v of vList) {
      const prev = codeStats.get(v.code);
      if (prev) {
        prev.count += 1;
      } else {
        codeStats.set(v.code, {
          code: v.code,
          count: 1,
          fixKind: FIX_KIND_LABELS[v.fixKind ?? "manual_input"] ?? "Ручная правка",
          sampleMessage: v.message,
        });
      }
    }
  }

  const sortedCodes = Array.from(codeStats.values()).sort((a, b) => b.count - a.count);
  const generatedAt = new Date().toLocaleString("ru-RU");

  const gisRowsHtml = byGis
    .map(
      (g) => `
      <tr>
        <td><strong>${escapeXml(g.label)}</strong></td>
        <td class="num">${g.total}</td>
        <td class="num ok">${g.ok}</td>
        <td class="num ${g.err > 0 ? "err" : ""}">${g.err}</td>
        <td class="num">${g.total > 0 ? `${g.pct}%` : "—"}</td>
      </tr>`
    )
    .join("");

  const codeRowsHtml =
    sortedCodes.length > 0
      ? sortedCodes
          .map(
            (c) => `
        <tr>
          <td class="mono"><strong>${escapeXml(c.code)}</strong></td>
          <td class="num">${c.count}</td>
          <td>${escapeXml(c.fixKind)}</td>
          <td>${escapeXml(c.sampleMessage)}</td>
        </tr>`
          )
          .join("")
      : `<tr><td colspan="4" class="muted">Нарушений ФЛК не обнаружено — 100% документов готовы к отправке.</td></tr>`;

  const nsiRowsHtml =
    nsiConflicts.length > 0
      ? nsiConflicts
          .map(
            (n) => `
        <tr>
          <td class="mono">${escapeXml(n.raw1cValue)}</td>
          <td>${escapeXml(GIS_REPORT_LABELS[n.gisId])}</td>
          <td class="num">${n.affectedDocs}</td>
          <td>${escapeXml(n.suggestedCode)} · ${escapeXml(n.suggestedLabel)} (${n.confidence}%)</td>
        </tr>`
          )
          .join("")
      : `<tr><td colspan="4" class="muted">Несопоставленных позиций НСИ нет.</td></tr>`;

  const quarantineRowsHtml =
    errorDocs.length > 0
      ? errorDocs
          .slice(0, 120)
          .map((d) => {
            const vList =
              d.flkViolations && d.flkViolations.length > 0
                ? d.flkViolations
                : d.flkError
                ? [d.flkError]
                : [];
            const codes = vList.map((v) => v.code).join(", ");
            const details = vList.map((v) => v.message).join(" | ");
            return `
          <tr>
            <td class="mono"><strong>${escapeXml(d.docNumber)}</strong></td>
            <td>${escapeXml(GIS_REPORT_LABELS[d.gisId])}</td>
            <td>${escapeXml(d.cultureOrProduct)}</td>
            <td class="mono">${escapeXml(d.vehiclePlate)}</td>
            <td class="mono err">${escapeXml(codes)}</td>
            <td>${escapeXml(details)}</td>
          </tr>`;
          })
          .join("")
      : `<tr><td colspan="6" class="muted">Карантин пуст — все загруженные документы прошли проверку ФЛК.</td></tr>`;

  const content = `<!doctype html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <title>АгроРентген — Отчёт по качеству данных (${escapeXml(orgName)})</title>
  <style>
    :root { --ink:#141A17; --muted:#5D6B63; --line:#DCE3DE; --bg:#F7F8F7; --accent:#0D7A32; --err:#C62828; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 32px; background: var(--bg); color: var(--ink); font: 13px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    .sheet { max-width: 1020px; margin: 0 auto; background: #fff; border: 1px solid var(--line); border-radius: 14px; padding: 32px 36px; }
    .top { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 1px solid var(--line); padding-bottom: 18px; margin-bottom: 22px; }
    .brand { font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--accent); font-weight: 700; }
    h1 { margin: 4px 0 4px; font-size: 22px; letter-spacing: -0.02em; }
    .meta { font-size: 12px; color: var(--muted); }
    .print-btn { border: 1px solid #0D7A32; background: #0D7A32; color: #fff; border-radius: 999px; padding: 8px 16px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
    .kpi { border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px; }
    .kpi-lbl { font-size: 11px; color: var(--muted); }
    .kpi-val { font-size: 24px; font-weight: 700; margin-top: 4px; font-variant-numeric: tabular-nums; }
    .kpi-sub { font-size: 11px; color: var(--muted); margin-top: 2px; }
    h2 { font-size: 14px; margin: 24px 0 10px; letter-spacing: -0.01em; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--line); vertical-align: top; }
    th { font-size: 11px; color: var(--muted); font-weight: 600; background: #FAFBF9; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; }
    .ok { color: var(--accent); font-weight: 600; }
    .err { color: var(--err); font-weight: 600; }
    .muted { color: var(--muted); }
    .thresholds { display: flex; flex-wrap: wrap; gap: 10px; padding: 10px 14px; background: #F7FAF8; border: 1px solid var(--line); border-radius: 10px; font-size: 12px; }
    .foot { margin-top: 28px; padding-top: 14px; border-top: 1px solid var(--line); display: flex; justify-content: space-between; font-size: 11px; color: var(--muted); }
    @media print {
      body { background: #fff; padding: 0; }
      .sheet { border: none; border-radius: 0; padding: 0; max-width: none; }
      .print-btn { display: none; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top">
      <div>
        <div class="brand">АгроШина · АгроРентген</div>
        <h1>Аудит качества учётных данных 1С → ФГИС</h1>
        <div class="meta">Организация: <strong>${escapeXml(orgName)}</strong> · ИНН: <span class="mono">${escapeXml(orgInn || "не указан")}</span> · Режим: ${dataMode === "live" ? "Реальные данные" : "Демо-данные"} · Сформирован: ${escapeXml(generatedAt)}</div>
      </div>
      <button class="print-btn" onclick="window.print()">Сохранить PDF / Печать</button>
    </div>

    <div class="kpi-grid">
      <div class="kpi">
        <div class="kpi-lbl">Готовность к отправке</div>
        <div class="kpi-val ok">${readinessPct}%</div>
        <div class="kpi-sub">${validDocs.length} из ${total} документов валидны</div>
      </div>
      <div class="kpi">
        <div class="kpi-lbl">Карантин ФЛК</div>
        <div class="kpi-val ${errorDocs.length > 0 ? "err" : "ok"}">${errorDocs.length}</div>
        <div class="kpi-sub">Автоисправимо: ${safeAutoDocCount} · Вручную: ${manualOnlyDocCount}</div>
      </div>
      <div class="kpi">
        <div class="kpi-lbl">Квитанции Write-Back</div>
        <div class="kpi-val">${writtenBackDocs.length}</div>
        <div class="kpi-sub">Возвращено номеров в 1С</div>
      </div>
      <div class="kpi">
        <div class="kpi-lbl">Оценка экономии труда</div>
        <div class="kpi-val">${savedHours} ч</div>
        <div class="kpi-sub">Отмена двойного ввода по ${validDocs.length} док.</div>
      </div>
    </div>

    <h2>1. Сводка готовности по контурам ФГИС</h2>
    <table>
      <thead>
        <tr>
          <th>Контур ФГИС</th>
          <th class="num">Всего</th>
          <th class="num">Валидны</th>
          <th class="num">Карантин ФЛК</th>
          <th class="num">Готовность</th>
        </tr>
      </thead>
      <tbody>${gisRowsHtml}</tbody>
    </table>

    <h2>2. Структура нарушений ФЛК (автофикс против ручного разбора)</h2>
    <table>
      <thead>
        <tr>
          <th>Код ФЛК</th>
          <th class="num">Случаев</th>
          <th>Тип исправления</th>
          <th>Пример нарушения</th>
        </tr>
      </thead>
      <tbody>${codeRowsHtml}</tbody>
    </table>

    <h2>3. Несопоставленные позиции НСИ (${nsiConflicts.length})</h2>
    <table>
      <thead>
        <tr>
          <th>Наименование в 1С</th>
          <th>Контур</th>
          <th class="num">Документов</th>
          <th>Предложенный эталон НСИ</th>
        </tr>
      </thead>
      <tbody>${nsiRowsHtml}</tbody>
    </table>

    <h2>4. Активные пороги ФЛК на момент проверки</h2>
    <div class="thresholds">
      <span>Влажность зерна: <strong>${flkThresholds.minGrainMoisturePct}–${flkThresholds.maxGrainMoisturePct}%</strong></span>
      <span>Макс. температура молока: <strong>${flkThresholds.maxMilkTempC} °C</strong></span>
      <span>Лимит массы СДИЗ: <strong>${flkThresholds.maxSdizWeightTons} т</strong></span>
      <span>Окно ретро-даты: <strong>${flkThresholds.maxRetroDays} дн.</strong></span>
      <span>Контрольная сумма ИНН: <strong>${flkThresholds.strictInnCheck ? "Включена" : "Отключена"}</strong></span>
    </div>

    <h2>5. Реестр документов в карантине (${errorDocs.length})</h2>
    <table>
      <thead>
        <tr>
          <th>№ документа</th>
          <th>ГИС</th>
          <th>Номенклатура (1С)</th>
          <th>ТС</th>
          <th>Коды ФЛК</th>
          <th>Причина блокировки</th>
        </tr>
      </thead>
      <tbody>${quarantineRowsHtml}</tbody>
    </table>

    <div class="foot">
      <span>Сформировано локальным детерминированным движком «АгроШина» без передачи сырых данных наружу.</span>
      <span>Контроль ФЛК: ГОСТ Р 50577 · ОКПД2 · ТР ТС 033/2013 · ФНС ИНН</span>
    </div>
  </div>
</body>
</html>`;

  return {
    content,
    fileName: `agrorentgen_audit_${dateStamp()}.html`,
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
    flkThresholds: parsed.flkThresholds,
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
