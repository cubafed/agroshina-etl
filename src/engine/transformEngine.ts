import { validateInnRF } from "@/lib/realEtlEngine";
import type { GisId, GoldenDictEntry, MappingRule, SandboxInputRow } from "@/types/etl";

export interface FlkViolation {
  code: string;
  ruleId: string;
  field: string;
  message: string;
  gisId: GisId;
  canEnableRule?: boolean;
}

export interface TargetPayload {
  gisId: GisId;
  gisLabel: string;
  jsonObj: Record<string, unknown>;
  xmlString: string;
  violations: FlkViolation[];
}

const CYR_MAP: Record<string, string> = {
  A: "А", B: "В", E: "Е", K: "К", M: "М", H: "Н", O: "О", P: "Р", C: "С", T: "Т", Y: "У", X: "Х",
};

export function normalizePlate(raw: string): string {
  const clean = raw.toUpperCase().replace(/[^A-ZА-Я0-9]/g, "");
  return clean
    .split("")
    .map((ch) => CYR_MAP[ch] || ch)
    .join("");
}

export function isValidGostPlate(plate: string): boolean {
  return /^[АВЕКМНОРСТУХ]\d{3}[АВЕКМНОРСТУХ]{2}\d{2,3}$/.test(plate);
}

export function extractCadastral(raw: string): string | null {
  const m = raw.match(/\d{2}:\d{2}:\d{6,7}:\d+/);
  return m ? m[0] : null;
}

export function extractCerberGuid(raw: string): string | null {
  const m = raw.match(/RU-\d{2}-\d{6,8}/i);
  return m ? m[0].toUpperCase() : null;
}

function resolveFromGolden(raw: string, gisId: GisId, golden: GoldenDictEntry[]): GoldenDictEntry | undefined {
  const low = raw.trim().toLowerCase();
  return golden.find(
    (g) => g.gisId === gisId && (g.raw1cValue.toLowerCase() === low || low.includes(g.raw1cValue.toLowerCase().slice(0, 10)))
  );
}

export function runTransformPipeline(
  input: SandboxInputRow,
  rules: MappingRule[],
  golden: GoldenDictEntry[]
): TargetPayload[] {
  const templateRules = rules.filter((r) => r.templateId === input.templateId);
  const isEnabled = (id: string) => templateRules.find((r) => r.id === id)?.enabled ?? false;

  if (input.templateId === "grain_shipment") {
    const rWeight = isEnabled("r_g_weight");
    const rOkpd = isEnabled("r_g_okpd");
    const rPlate = isEnabled("r_g_plate");
    const rMoist = isEnabled("r_g_moist");
    const rCad = isEnabled("r_g_cadastral");

    const weightVal = rWeight ? Number((input.weightKg / 1000).toFixed(3)) : input.weightKg;
    const plateVal = rPlate ? normalizePlate(input.vehiclePlate) : input.vehiclePlate;
    const dictHit = rOkpd ? resolveFromGolden(input.cultureOrProduct, "zerno", golden) : undefined;
    const okpdVal = rOkpd ? dictHit?.canonicalCode ?? "01.11.11.111" : null;
    const cadVal = rCad ? extractCadastral(input.fieldOrSite) : null;

    const zernoErrs: FlkViolation[] = [];
    if (!rWeight || weightVal > 500) {
      zernoErrs.push({
        code: "ФЛК-402",
        ruleId: "r_g_weight",
        field: "weight_tons",
        gisId: "zerno",
        canEnableRule: !rWeight,
        message: !rWeight
          ? "Масса передана в кг вместо тонн (> 500 т). Включите правило «Конвертация кг → тонны»."
          : "Масса превышает допустимый лимит 500 т на один СДИЗ.",
      });
    }
    if (!rOkpd || !okpdVal) {
      zernoErrs.push({
        code: "ФЛК-205",
        ruleId: "r_g_okpd",
        field: "okpd2_code",
        gisId: "zerno",
        canEnableRule: !rOkpd,
        message: "Не заполнен 9-значный код ОКПД2. Включите правило «НСИ маппинг ОКПД2».",
      });
    }
    if (!isValidGostPlate(plateVal)) {
      zernoErrs.push({
        code: "ФЛК-118",
        ruleId: "r_g_plate",
        field: "vehicle_plate",
        gisId: "zerno",
        canEnableRule: !rPlate,
        message: `Номер ТС «${plateVal}» не соответствует ГОСТ Р 50577.`,
      });
    }
    if (!rMoist || input.moistureOrTemp > 14.5) {
      zernoErrs.push({
        code: "ФЛК-309",
        ruleId: "r_g_moist",
        field: "moisture_pct",
        gisId: "zerno",
        canEnableRule: !rMoist,
        message: !rMoist
          ? "Отключён контроль влажности ГОСТ (≤ 14.5%)."
          : `Влажность ${input.moistureOrTemp}% превышает норму ГОСТ 14.5%.`,
      });
    }
    if (input.receiverInn.trim()) {
      const innRes = validateInnRF(input.receiverInn);
      if (!innRes.valid) {
        zernoErrs.push({
          code: "ФЛК-104",
          ruleId: "r_g_okpd",
          field: "consignee_inn",
          gisId: "zerno",
          canEnableRule: false,
          message: innRes.reason ?? `ИНН получателя «${input.receiverInn}» не прошёл проверку ФНС.`,
        });
      }
    }

    const zemlyaErrs: FlkViolation[] = [];
    if (!rCad || !cadVal) {
      zemlyaErrs.push({
        code: "ФЛК-512",
        ruleId: "r_g_cadastral",
        field: "cadastral_num",
        gisId: "zemlya",
        canEnableRule: !rCad,
        message: !rCad
          ? "Правило извлечения кадастрового номера отключено."
          : "В строке поля не найден КН формата XX:XX:XXXXXXX:XX.",
      });
    }
    if (!rWeight) {
      zemlyaErrs.push({
        code: "ФЛК-402",
        ruleId: "r_g_weight",
        field: "harvest_mass_t",
        gisId: "zemlya",
        canEnableRule: true,
        message: "Масса уборки для ЕФИС ЗСН должна быть в тоннах.",
      });
    }

    const zernoObj = {
      gis: "FGIS_ZERNO",
      doc_type: "SDIZ_TRANSPORT",
      culture_name: dictHit?.canonicalLabel ?? input.cultureOrProduct,
      okpd2_code: okpdVal ?? "MISSING_OKPD2",
      weight_tons: weightVal,
      moisture_pct: input.moistureOrTemp,
      vehicle_plate: plateVal,
      cadastral_origin: cadVal ?? input.fieldOrSite,
      consignee_inn: input.receiverInn,
    };

    const zemlyaObj = {
      gis: "EFIS_ZSN",
      cadastral_num: cadVal ?? "MISSING_CADASTRAL",
      harvest_mass_t: weightVal,
      crop_okpd2: okpdVal ?? "MISSING_OKPD2",
      status: zemlyaErrs.length === 0 ? "VERIFIED" : "FLK_BLOCKED",
    };

    const semenaObj = {
      gis: "FGIS_SEMENOVODSTVO",
      parent_okpd2: okpdVal ?? "MISSING_OKPD2",
      linked_field: cadVal ?? input.fieldOrSite,
      harvest_link: "ACTIVE",
    };

    return [
      {
        gisId: "zerno",
        gisLabel: "ФГИС «Зерно» (СДИЗ)",
        jsonObj: zernoObj,
        xmlString: `<zerno:SdizRequest>\n  <okpd2>${zernoObj.okpd2_code}</okpd2>\n  <weightTons>${zernoObj.weight_tons}</weightTons>\n  <moisturePct>${zernoObj.moisture_pct}</moisturePct>\n  <vehiclePlate>${zernoObj.vehicle_plate}</vehiclePlate>\n  <consigneeInn>${zernoObj.consignee_inn}</consigneeInn>\n</zerno:SdizRequest>`,
        violations: zernoErrs,
      },
      {
        gisId: "zemlya",
        gisLabel: "ЕФИС ЗСН (Поле)",
        jsonObj: zemlyaObj,
        xmlString: `<efis:HarvestUpdate>\n  <cadastralNumber>${zemlyaObj.cadastral_num}</cadastralNumber>\n  <harvestMassTons>${zemlyaObj.harvest_mass_t}</harvestMassTons>\n  <cropOkpd2>${zemlyaObj.crop_okpd2}</cropOkpd2>\n</efis:HarvestUpdate>`,
        violations: zemlyaErrs,
      },
      {
        gisId: "semena",
        gisLabel: "ФГИС «Семена»",
        jsonObj: semenaObj,
        xmlString: `<seeds:TraceLink>\n  <okpd2>${semenaObj.parent_okpd2}</okpd2>\n  <fieldRef>${semenaObj.linked_field}</fieldRef>\n</seeds:TraceLink>`,
        violations: rOkpd ? [] : [{ code: "ФЛК-205", ruleId: "r_g_okpd", field: "parent_okpd2", gisId: "semena", canEnableRule: true, message: "Требуется ОКПД2 для связки с семенами." }],
      },
    ];
  }

  if (input.templateId === "field_sowing") {
    const rWeight = isEnabled("r_s_weight");
    const rUin = isEnabled("r_s_uin");
    const rCad = isEnabled("r_s_cadastral");

    const massVal = rWeight ? Number((input.weightKg / 1000).toFixed(3)) : input.weightKg;
    const dictHit = rUin ? resolveFromGolden(input.cultureOrProduct, "semena", golden) : undefined;
    const uinVal = rUin ? dictHit?.canonicalCode ?? "SEED-GR-8841" : null;
    const cadVal = rCad ? extractCadastral(input.fieldOrSite) : null;

    const semErrs: FlkViolation[] = [];
    if (!rWeight || massVal > 200) {
      semErrs.push({ code: "ФЛК-402", ruleId: "r_s_weight", field: "seed_mass_t", gisId: "semena", canEnableRule: !rWeight, message: "Расход семян должен передаваться в тоннах." });
    }
    if (!rUin || !uinVal) {
      semErrs.push({ code: "ФЛК-219", ruleId: "r_s_uin", field: "seed_lot_uin", gisId: "semena", canEnableRule: !rUin, message: "Отсутствует УИН партии семян из Госреестра." });
    }
    const zErrs: FlkViolation[] = [];
    if (!rCad || !cadVal) {
      zErrs.push({ code: "ФЛК-512", ruleId: "r_s_cadastral", field: "efis_contour_id", gisId: "zemlya", canEnableRule: !rCad, message: "Не извлечён кадастровый номер контура ЕФИС ЗСН." });
    }

    const semObj = { gis: "FGIS_SEMENOVODSTVO", seed_lot_uin: uinVal ?? "MISSING_UIN", sort: input.cultureOrProduct, seed_mass_t: massVal, field_cadastral: cadVal ?? "MISSING" };
    const zemObj = { gis: "EFIS_ZSN", efis_contour_id: cadVal ?? "MISSING_CADASTRAL", sowing_status: "COMPLETED", seed_mass_t: massVal };

    return [
      {
        gisId: "semena",
        gisLabel: "ФГИС «Семена» (Списание)",
        jsonObj: semObj,
        xmlString: `<seeds:SowingAct>\n  <seedUin>${semObj.seed_lot_uin}</seedUin>\n  <massTons>${semObj.seed_mass_t}</massTons>\n  <cadastral>${semObj.field_cadastral}</cadastral>\n</seeds:SowingAct>`,
        violations: semErrs,
      },
      {
        gisId: "zemlya",
        gisLabel: "ЕФИС ЗСН (Сев)",
        jsonObj: zemObj,
        xmlString: `<efis:SowingNotice>\n  <cadastral>${zemObj.efis_contour_id}</cadastral>\n  <seedMassTons>${zemObj.seed_mass_t}</seedMassTons>\n</efis:SowingNotice>`,
        violations: zErrs,
      },
    ];
  }

  // livestock_vsd
  const rGuid = isEnabled("r_v_guid");
  const rTemp = isEnabled("r_v_temp");
  const rPlate = isEnabled("r_v_plate");
  const rSite = isEnabled("r_v_site");

  const dictHit = rGuid ? resolveFromGolden(input.cultureOrProduct, "vetis", golden) : undefined;
  const prodGuid = rGuid ? dictHit?.canonicalCode ?? "VET-MILK-0401" : null;
  const plateVal = rPlate ? normalizePlate(input.vehiclePlate) : input.vehiclePlate;
  const siteGuid = rSite ? extractCerberGuid(input.fieldOrSite) : null;

  const vetErrs: FlkViolation[] = [];
  if (!rGuid || !prodGuid) {
    vetErrs.push({ code: "ФЛК-601", ruleId: "r_v_guid", field: "product_guid", gisId: "vetis", canEnableRule: !rGuid, message: "Отсутствует GUID продукции ВетИС (включите маппинг НСИ)." });
  }
  if (!rTemp || input.moistureOrTemp > 6.0) {
    vetErrs.push({
      code: "ФЛК-614",
      ruleId: "r_v_temp",
      field: "storage_temp_c",
      gisId: "vetis",
      canEnableRule: !rTemp,
      message: !rTemp ? "Отключён контроль температуры холодовой цепи." : `Температура ${input.moistureOrTemp} °C превышает предел 6.0 °C.`,
    });
  }
  if (!isValidGostPlate(plateVal)) {
    vetErrs.push({ code: "ФЛК-118", ruleId: "r_v_plate", field: "vehicle_plate", gisId: "vetis", canEnableRule: !rPlate, message: `Номер молоковоза «${plateVal}» не соответствует ГОСТ.` });
  }
  if (!rSite || !siteGuid) {
    vetErrs.push({ code: "ФЛК-630", ruleId: "r_v_site", field: "cerber_guid", gisId: "vetis", canEnableRule: !rSite, message: "Не найден GUID площадки ФГИС «Цербер» (RU-XX-XXXXXXX)." });
  }

  const mercObj = {
    gis: "VETIS_MERCURY",
    product_guid: prodGuid ?? "MISSING_GUID",
    product_name: input.cultureOrProduct,
    volume_kg: input.weightKg,
    storage_temp_c: input.moistureOrTemp,
    vehicle_plate: plateVal,
    cerber_guid: siteGuid ?? "MISSING_CERBER",
    consignee_inn: input.receiverInn,
  };
  const horrObj = {
    gis: "VETIS_HORRIOT",
    cerber_site: siteGuid ?? "MISSING_CERBER",
    herd_status: "ACTIVE_NO_QUARANTINE",
    linked_milk_kg: input.weightKg,
  };

  return [
    {
      gisId: "vetis",
      gisLabel: "ВетИС «Меркурий» (ВСД)",
      jsonObj: mercObj,
      xmlString: `<merc:PrepareOutgoingConsignment>\n  <productGuid>${mercObj.product_guid}</productGuid>\n  <volumeKg>${mercObj.volume_kg}</volumeKg>\n  <tempC>${mercObj.storage_temp_c}</tempC>\n  <vehicleNumber>${mercObj.vehicle_plate}</vehicleNumber>\n  <enterpriseGuid>${mercObj.cerber_guid}</enterpriseGuid>\n</merc:PrepareOutgoingConsignment>`,
      violations: vetErrs,
    },
    {
      gisId: "vetis",
      gisLabel: "ВетИС «Хорриот» (Стадо)",
      jsonObj: horrObj,
      xmlString: `<horriot:HerdLink>\n  <cerberSite>${horrObj.cerber_site}</cerberSite>\n  <status>ACTIVE</status>\n</horriot:HerdLink>`,
      violations: !rSite || !siteGuid ? [{ code: "ФЛК-630", ruleId: "r_v_site", field: "cerber_site", gisId: "vetis", canEnableRule: !rSite, message: "Нужен GUID площадки Цербер." }] : [],
    },
  ];
}
