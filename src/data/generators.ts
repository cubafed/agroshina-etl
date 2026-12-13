import { isValidGostPlate, normalizePlate } from "@/engine/transformEngine";
import type { DocRecord, FarmProfile, GisId, MappingRule } from "@/types/etl";

export function downloadCsvTemplate() {
  const header = "doc_number;date;profile;gis_target;entity_type;culture_or_product;weight_kg;moisture_or_temp;vehicle_plate;field_or_site";
  const rows = [
    "СДИЗ-2026-90001;2026-12-13;crop;zerno;СДИЗ;Пшеница озимая 3 кл;38500;13.2;а 774 мр 23;Поле №14 (23:15:0401001:48)",
    "СДИЗ-2026-90002;2026-12-13;crop;zerno;Партия;Ячмень кормовой;41200;15.9;в 120 ок 23;Ток-1 (23:15:0401001:51)",
    "СЕМ-2026-90003;2026-12-13;crop;semena;Семена;Ячмень яровой «Вакула» (элита);22000;12.0;к 301 ав 31;Поле №14 (31:05:0102003:45)",
    "ВСД-2026-90004;2026-12-13;livestock;vetis;ВСД;Молоко сырое коровье в/с;16400;4.1;м 445 тт 61;МТФ-2 (RU-61-0048192)",
  ];
  const csv = "\uFEFF" + [header, ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "agroshina_template.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export function generateDemoCsvDocs(
  count: number,
  profile: FarmProfile,
  runId: string,
  rules: MappingRule[]
): DocRecord[] {
  const plateRuleOn = rules.find((r) => r.id === "r_g_plate")?.enabled ?? true;
  const moistRuleOn = rules.find((r) => r.id === "r_g_moist")?.enabled ?? true;

  const cropItems = [
    { gis: "zerno" as GisId, ent: "СДИЗ" as const, prod: "Пшеница озимая 3 кл", src: "scales" as const },
    { gis: "zerno" as GisId, ent: "Партия" as const, prod: "Ячмень фуражный", src: "1c_erp" as const },
    { gis: "semena" as GisId, ent: "Семена" as const, prod: "Ячмень яровой «Вакула» (элита)", src: "1c_erp" as const },
    { gis: "zemlya" as GisId, ent: "Поле" as const, prod: "Контур поля (ЕФИС ЗСН)", src: "scouting" as const },
  ];
  const liveItems = [
    { gis: "vetis" as GisId, ent: "ВСД" as const, prod: "Молоко сырое коровье в/с", src: "rfid_farm" as const },
    { gis: "vetis" as GisId, ent: "ВСД" as const, prod: "КРС голштинская (группа 24 гол.)", src: "1c_erp" as const },
  ];

  const pool = profile === "crop" ? cropItems : profile === "livestock" ? liveItems : [...cropItems, ...liveItems];
  const letters = ["А", "В", "Е", "К", "М", "Н", "О", "Р", "С", "Т"];
  const nowStr = new Date().toTimeString().slice(0, 8);
  const docs: DocRecord[] = [];

  for (let i = 0; i < count; i++) {
    const item = pool[i % pool.length];
    const isLiv = item.gis === "vetis";
    const weightKg = 14000 + ((i * 733) % 34000);
    const l1 = letters[i % letters.length];
    const l2 = letters[(i + 3) % letters.length];
    const l3 = letters[(i + 7) % letters.length];
    const num = String(100 + ((i * 17) % 899));
    const cleanPlate = `${l1}${num}${l2}${l3}${isLiv ? "61" : "23"}`;
    const dirtyPlate = `${l1.toLowerCase()} ${num} ${l2.toLowerCase()}${l3.toLowerCase()} ${isLiv ? "61" : "23"}`;

    const hasPlateIssue = i % 17 === 0 || (!plateRuleOn && i % 4 === 0);
    const hasMoistIssue = !hasPlateIssue && i % 23 === 0;
    const rawPlate = hasPlateIssue ? dirtyPlate : cleanPlate;
    const finalPlate = plateRuleOn && !hasPlateIssue ? normalizePlate(rawPlate) : rawPlate;

    const moistOrTemp = isLiv
      ? hasMoistIssue ? 7.4 : Number((3.8 + (i % 15) * 0.1).toFixed(1))
      : hasMoistIssue ? 16.2 : Number((12.4 + (i % 16) * 0.1).toFixed(1));

    let status: DocRecord["status"] = "delivered";
    let flkError: DocRecord["flkError"] | undefined;

    if (!isValidGostPlate(finalPlate) && item.ent !== "Поле") {
      status = "error";
      flkError = {
        code: "ФЛК-118",
        field: "vehiclePlate",
        message: plateRuleOn
          ? "Некорректный формат госномера ТС в исходном CSV."
          : "Правило «Нормализация ТС» отключено на Экране 2 — сырой номер не прошёл ФЛК!",
        suggestedFixValue: cleanPlate,
        suggestedFixLabel: `Привести к ГОСТ: ${cleanPlate}`,
      };
    } else if (hasMoistIssue && (moistRuleOn || isLiv)) {
      status = "error";
      flkError = isLiv
        ? {
            code: "ФЛК-614",
            field: "moistureOrTemp",
            message: `Температура ${moistOrTemp} °C превышает порог холодовой цепи 6.0 °C.`,
            suggestedFixValue: 4.1,
            suggestedFixLabel: "Уточнить по датчику танка (4.1 °C)",
          }
        : {
            code: "ФЛК-309",
            field: "moistureOrTemp",
            message: `Влажность ${moistOrTemp}% превышает норму ГОСТ 14.5%.`,
            suggestedFixValue: 13.5,
            suggestedFixLabel: "Подставить зачётную 13.5% (СП-12)",
          };
    } else if (i % 19 === 0) {
      status = "queued";
    }

    docs.push({
      id: `${runId}-${i}`,
      docNumber: `${item.ent}-2026-${String(50000 + i)}`,
      runId,
      entityType: item.ent,
      profile: isLiv ? "livestock" : "crop",
      gisId: item.gis,
      sourceId: item.src,
      cultureOrProduct: item.prod,
      weightKg,
      weightDisplay: item.ent === "Поле" ? `${(80 + (i % 90)).toFixed(1)} га` : `${(weightKg / 1000).toFixed(2)} т`,
      moistureOrTemp: moistOrTemp,
      vehiclePlate: item.ent === "Поле" ? "—" : finalPlate,
      fieldOrSite: isLiv ? `МТФ-${(i % 3) + 1} · RU-61-004819${i % 9}` : `Поле №${(i % 24) + 1} · 23:15:0401001:${(i % 80) + 10}`,
      status,
      flkError,
      receiptUuid: status === "delivered" ? `${item.gis.toUpperCase()}-2026-${String(800000 + i)}` : undefined,
      signedAt: status === "delivered" ? nowStr : undefined,
      createdAt: nowStr,
    });
  }
  return docs;
}

export function parseUploadedCsv(text: string, runId: string, rules: MappingRule[]): DocRecord[] {
  const plateRuleOn = rules.find((r) => r.id === "r_g_plate")?.enabled ?? true;
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return [];
  const sep = lines[0].includes(";") ? ";" : ",";
  const dataLines = lines.length > 1 && lines[0].toLowerCase().includes("doc") ? lines.slice(1) : lines;
  const nowStr = new Date().toTimeString().slice(0, 8);

  return dataLines.slice(0, 500).map((line, idx) => {
    const cols = line.split(sep).map((c) => c.trim());
    const docNumber = cols[0] || `CSV-2026-${1000 + idx}`;
    const prof: "crop" | "livestock" = cols[2] === "livestock" ? "livestock" : "crop";
    const gisId: GisId = (["zerno", "semena", "zemlya", "vetis"].includes(cols[3]) ? cols[3] : prof === "livestock" ? "vetis" : "zerno") as GisId;
    const entityType = (["СДИЗ", "Партия", "ВСД", "Поле", "Семена"].includes(cols[4]) ? cols[4] : gisId === "vetis" ? "ВСД" : "СДИЗ") as DocRecord["entityType"];
    const prod = cols[5] || "Пшеница озимая 3 кл";
    const weightKg = Number(cols[6]) || 28000;
    const moist = Number(String(cols[7] || "13.2").replace(",", ".")) || 13.2;
    const rawPlate = cols[8] || "А774МР23";
    const finalPlate = plateRuleOn ? normalizePlate(rawPlate) : rawPlate;
    const site = cols[9] || "Ток-1 · 23:15:0401001:48";

    let status: DocRecord["status"] = "delivered";
    let flkError: DocRecord["flkError"] | undefined;
    if (!isValidGostPlate(finalPlate)) {
      status = "error";
      flkError = {
        code: "ФЛК-118",
        field: "vehiclePlate",
        message: "Номер ТС из CSV не соответствует маске ГОСТ.",
        suggestedFixValue: normalizePlate(rawPlate) || "А774МР23",
        suggestedFixLabel: `Исправить на ${normalizePlate(rawPlate) || "А774МР23"}`,
      };
    } else if (gisId === "zerno" && moist > 14.5) {
      status = "error";
      flkError = {
        code: "ФЛК-309",
        field: "moistureOrTemp",
        message: `Влажность ${moist}% превышает норму ГОСТ 14.5%.`,
        suggestedFixValue: 13.6,
        suggestedFixLabel: "Уточнить до 13.6%",
      };
    }

    return {
      id: `${runId}-u-${idx}`,
      docNumber,
      runId,
      entityType,
      profile: prof,
      gisId,
      sourceId: "1c_erp",
      cultureOrProduct: prod,
      weightKg,
      weightDisplay: `${(weightKg / 1000).toFixed(2)} т`,
      moistureOrTemp: moist,
      vehiclePlate: finalPlate,
      fieldOrSite: site,
      status,
      flkError,
      receiptUuid: status === "delivered" ? `CSV-${gisId.toUpperCase()}-${700000 + idx}` : undefined,
      signedAt: status === "delivered" ? nowStr : undefined,
      createdAt: nowStr,
    };
  });
}

export function buildQrMatrix(seed: string): boolean[][] {
  const n = 21;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const isFinder = (r: number, c: number) =>
    (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);

  const grid: boolean[][] = [];
  for (let r = 0; r < n; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < n; c++) {
      if (isFinder(r, c)) {
        const lr = r < 7 ? r : r - (n - 7);
        const lc = c < 7 ? c : c - (n - 7);
        row.push(lr === 0 || lr === 6 || lc === 0 || lc === 6 || (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4));
      } else {
        h = Math.imul(h ^ (r * 31 + c * 17), 16777619);
        row.push(((h >>> 0) % 100) < 47);
      }
    }
    grid.push(row);
  }
  return grid;
}
