import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, "db.json");
const PORT = Number(process.env.PORT || 8091);
const HOST = process.env.HOST || "127.0.0.1";

function nowIso() {
  return new Date().toISOString().slice(0, 19);
}

function makeUuid() {
  return crypto.randomUUID();
}

function createInitialState() {
  return {
    orgName: "АО «Кубань-Агро» (Песочница 1С 8.3)",
    orgInn: "2310158496",
    documents: [
      {
        Ref_Key: "1c-doc-001-a1b2c3d4",
        Number: "1С-ОД-000101",
        Date: "2026-12-14T08:15:00",
        Posted: true,
        ТипДокумента: "СДИЗ",
        Направление: "crop",
        ЦелеваяГИС: "zerno",
        Номенклатура: "Пшеница озимая 3 кл (мягк.)",
        МассаНеттоКг: 41250,
        ВлажностьПроц: 12.8,
        ГосномерТС: "а774мр23",
        ПолеКадастр: "Поле №14 · 23:15:0401001:48",
        ИННПолучателя: "2310094820",
        СтатусОбмена: "Ожидает выгрузки",
      },
      {
        Ref_Key: "1c-doc-002-e5f6a7b8",
        Number: "1С-ОД-000102",
        Date: "2026-12-14T08:40:00",
        Posted: true,
        ТипДокумента: "СДИЗ",
        Направление: "crop",
        ЦелеваяГИС: "zerno",
        Номенклатура: "Ячмень кормовой (фуражный)",
        МассаНеттоКг: 34600,
        ВлажностьПроц: 17.9,
        ГосномерТС: "E552KX23",
        ПолеКадастр: "Ток-1 → Кормоцех МТФ-2 · 23:15:0401001:51",
        ИННПолучателя: "2310094820",
        СтатусОбмена: "Ожидает выгрузки",
      },
      {
        Ref_Key: "1c-doc-003-c9d0e1f2",
        Number: "1С-ОД-000103",
        Date: "2026-12-14T09:05:00",
        Posted: true,
        ТипДокумента: "СДИЗ",
        Направление: "crop",
        ЦелеваяГИС: "zerno",
        Номенклатура: "Пшен. мягк. 3кл (элита, ток-1)",
        МассаНеттоКг: 36400,
        ВлажностьПроц: 13.1,
        ГосномерТС: "К102АВ23",
        ПолеКадастр: "Ток-1 · 23:15:0401001:48",
        ИННПолучателя: "2310094820",
        СтатусОбмена: "Ожидает выгрузки",
      },
      {
        Ref_Key: "1c-doc-004-11223344",
        Number: "1С-ОД-000104",
        Date: "2026-12-14T09:22:00",
        Posted: true,
        ТипДокумента: "СДИЗ",
        Направление: "crop",
        ЦелеваяГИС: "zerno",
        Номенклатура: "Пшеница озимая 4 кл",
        МассаНеттоКг: 39800,
        ВлажностьПроц: 13.4,
        ГосномерТС: "kamaz_774_юг",
        ПолеКадастр: "Элеватор-Юг · 23:15:0401001:60",
        ИННПолучателя: "2310094820",
        СтатусОбмена: "Ожидает выгрузки",
      },
      {
        Ref_Key: "1c-doc-005-55667788",
        Number: "1С-ОД-000105",
        Date: "2026-12-14T09:50:00",
        Posted: true,
        ТипДокумента: "Семена",
        Направление: "crop",
        ЦелеваяГИС: "semena",
        Номенклатура: "Ячмень яровой «Вакула» (элита)",
        МассаНеттоКг: 24000,
        ВлажностьПроц: 12.2,
        ГосномерТС: "О910АА31",
        ПолеКадастр: "Поле №14 · 31:05:0102003:11",
        ИННПолучателя: "3105001230",
        СтатусОбмена: "Ожидает выгрузки",
      },
      {
        Ref_Key: "1c-doc-006-9900aabb",
        Number: "1С-ОД-000106",
        Date: "2026-12-14T10:12:00",
        Posted: true,
        ТипДокумента: "Поле",
        Направление: "crop",
        ЦелеваяГИС: "zemlya",
        Номенклатура: "Контур Поле №14-Юг (уборка)",
        МассаНеттоКг: 120400,
        ВлажностьПроц: 12.5,
        ГосномерТС: "—",
        ПолеКадастр: "Поле №14 · 23:15:0401001:48",
        ИННПолучателя: "2310094820",
        СтатусОбмена: "Ожидает выгрузки",
      },
      {
        Ref_Key: "1c-doc-007-ccddeeff",
        Number: "1С-ОД-000107",
        Date: "2026-12-14T10:35:00",
        Posted: true,
        ТипДокумента: "ВСД",
        Направление: "livestock",
        ЦелеваяГИС: "vetis",
        Номенклатура: "Молоко сырое коровье в/с",
        МассаНеттоКг: 18400,
        ВлажностьПроц: 3.8,
        ГосномерТС: "М205ОР23",
        ПолеКадастр: "МТФ-2 · RU-23-884120",
        ИННПолучателя: "6164091128",
        СтатусОбмена: "Ожидает выгрузки",
      },
      {
        Ref_Key: "1c-doc-008-aabb1122",
        Number: "1С-ОД-000108",
        Date: "2026-12-14T11:02:00",
        Posted: true,
        ТипДокумента: "ВСД",
        Направление: "livestock",
        ЦелеваяГИС: "vetis",
        Номенклатура: "Молоко сырое охлаждённое",
        МассаНеттоКг: 16200,
        ВлажностьПроц: 8.4,
        ГосномерТС: "Х412КМ23",
        ПолеКадастр: "МТФ-1 · RU-23-884115",
        ИННПолучателя: "6164091128",
        СтатусОбмена: "Ожидает выгрузки",
      },
      {
        Ref_Key: "1c-doc-009-3344ccdd",
        Number: "1С-ОД-000109",
        Date: "2026-12-14T11:28:00",
        Posted: true,
        ТипДокумента: "СДИЗ",
        Направление: "crop",
        ЦелеваяГИС: "zerno",
        Номенклатура: "Подсолнечник масличный",
        МассаНеттоКг: 29800,
        ВлажностьПроц: 7.4,
        ГосномерТС: "М804ОР23",
        ПолеКадастр: "Поле №19 · 23:15:0401001:72",
        ИННПолучателя: "1234567890",
        СтатусОбмена: "Ожидает выгрузки",
      },
      {
        Ref_Key: "1c-doc-010-5566eeff",
        Number: "1С-ОД-000110",
        Date: "2026-12-14T11:45:00",
        Posted: true,
        ТипДокумента: "ВСД",
        Направление: "livestock",
        ЦелеваяГИС: "vetis",
        Номенклатура: "КРС живой вес (МТФ-2)",
        МассаНеттоКг: 11200,
        ВлажностьПроц: 4.0,
        ГосномерТС: "Т884АЕ23",
        ПолеКадастр: "МТФ-2 · RU-23-884120",
        ИННПолучателя: "6164091128",
        СтатусОбмена: "Ожидает выгрузки",
      },
    ],
    receipts: [],
    httpLogs: [
      {
        time: nowIso().slice(11),
        method: "BOOT",
        path: "/agro/odata/standard.odata/",
        status: 200,
        note: "Песочница 1С:Агрокомплекс 8.3 (Standard OData v3) запущена",
      },
    ],
  };
}

function loadDb() {
  try {
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, "utf-8");
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.documents)) return parsed;
    }
  } catch {
    // fallback
  }
  const init = createInitialState();
  saveDb(init);
  return init;
}

function saveDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), "utf-8");
}

let db = loadDb();

function pushHttpLog(method, reqPath, status, note) {
  db.httpLogs = [
    { time: nowIso().slice(11), method, path: reqPath, status, note },
    ...db.httpLogs.slice(0, 39),
  ];
  saveDb(db);
}

function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-Api-Key, Accept, DataServiceVersion, MaxDataServiceVersion"
  );
  res.setHeader("Access-Control-Allow-Private-Network", "true");
  res.setHeader("DataServiceVersion", "3.0");
}

function sendJson(res, status, data) {
  setCorsHeaders(res);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data, null, 2));
}

function sendXml(res, status, xml) {
  setCorsHeaders(res);
  res.writeHead(status, { "Content-Type": "application/xml; charset=utf-8" });
  res.end(xml);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 2 * 1024 * 1024) {
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => {
      if (!body.trim()) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

const EDMX_METADATA = `<?xml version="1.0" encoding="utf-8"?>
<edmx:Edmx Version="1.0" xmlns:edmx="http://schemas.microsoft.com/ado/2007/06/edmx">
  <edmx:DataServices m:DataServiceVersion="3.0" xmlns:m="http://schemas.microsoft.com/ado/2007/08/dataservices/metadata">
    <Schema Namespace="StandardODATA" xmlns="http://schemas.microsoft.com/ado/2009/11/edm">
      <EntityType Name="Document_AgroShipment">
        <Key><PropertyRef Name="Ref_Key" /></Key>
        <Property Name="Ref_Key" Type="Edm.Guid" Nullable="false" />
        <Property Name="Number" Type="Edm.String" />
        <Property Name="Date" Type="Edm.DateTime" />
        <Property Name="Posted" Type="Edm.Boolean" />
        <Property Name="ТипДокумента" Type="Edm.String" />
        <Property Name="Направление" Type="Edm.String" />
        <Property Name="ЦелеваяГИС" Type="Edm.String" />
        <Property Name="Номенклатура" Type="Edm.String" />
        <Property Name="МассаНеттоКг" Type="Edm.Double" />
        <Property Name="ВлажностьПроц" Type="Edm.Double" />
        <Property Name="ГосномерТС" Type="Edm.String" />
        <Property Name="ПолеКадастр" Type="Edm.String" />
        <Property Name="ИННПолучателя" Type="Edm.String" />
        <Property Name="СтатусОбмена" Type="Edm.String" />
      </EntityType>
      <EntityType Name="InformationRegister_AgroshinaReceipts">
        <Key><PropertyRef Name="RecordId" /></Key>
        <Property Name="RecordId" Type="Edm.String" Nullable="false" />
        <Property Name="Period" Type="Edm.DateTime" />
        <Property Name="DocNumber" Type="Edm.String" />
        <Property Name="GisId" Type="Edm.String" />
        <Property Name="CanonicalCode" Type="Edm.String" />
        <Property Name="ReceiptUuid" Type="Edm.String" />
        <Property Name="QrPayload" Type="Edm.String" />
        <Property Name="Status" Type="Edm.String" />
      </EntityType>
      <EntityContainer Name="EnterpriseV8" m:IsDefaultEntityContainer="true">
        <EntitySet Name="Document_AgroShipment" EntityType="StandardODATA.Document_AgroShipment" />
        <EntitySet Name="Document_ОтгрузкаЗерна" EntityType="StandardODATA.Document_AgroShipment" />
        <EntitySet Name="InformationRegister_AgroshinaReceipts" EntityType="StandardODATA.InformationRegister_AgroshinaReceipts" />
        <EntitySet Name="InformationRegister_КвитанцииАгроШина" EntityType="StandardODATA.InformationRegister_AgroshinaReceipts" />
      </EntityContainer>
    </Schema>
  </edmx:DataServices>
</edmx:Edmx>`;

function renderDashboardHtml() {
  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>1С:Агрокомплекс 8.3 — Песочница OData v3</title>
  <style>
    :root { --bg:#F7F5EE; --card:#FFFFFF; --line:#E5E0D0; --ink:#1E1D19; --muted:#6B685E; --gold:#D9A404; --green:#16A23A; --red:#DC2626; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; background:var(--bg); color:var(--ink); }
    .topbar { background:#FFF9DC; border-bottom:2px solid var(--gold); padding:14px 24px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; }
    .brand { display:flex; align-items:center; gap:12px; }
    .badge1c { background:#F5C800; color:#8A0000; font-weight:800; padding:5px 10px; border-radius:6px; font-size:15px; letter-spacing:-0.03em; }
    .title { font-size:16px; font-weight:700; }
    .sub { font-size:12px; color:var(--muted); font-family:ui-monospace,SFMono-Regular,monospace; }
    .wrap { max-width:1260px; margin:20px auto; padding:0 20px 40px; display:grid; gap:18px; }
    .grid2 { display:grid; grid-template-columns:1.35fr 0.65fr; gap:18px; }
    @media (max-width:960px) { .grid2 { grid-template-columns:1fr; } }
    .card { background:var(--card); border:1px solid var(--line); border-radius:12px; overflow:hidden; }
    .card-hd { padding:12px 16px; border-bottom:1px solid var(--line); display:flex; align-items:center; justify-content:space-between; gap:8px; background:#FCFBF7; }
    .card-hd h2 { margin:0; font-size:14px; font-weight:600; }
    .btns { display:flex; gap:8px; flex-wrap:wrap; }
    button { cursor:pointer; border-radius:8px; border:1px solid var(--line); background:#fff; color:var(--ink); padding:7px 12px; font-size:12.5px; font-weight:500; }
    button:hover { background:#F5F2E8; }
    button.primary { background:var(--green); border-color:var(--green); color:#fff; }
    button.primary:hover { background:#12852F; }
    button.warn { background:#FFF7ED; border-color:#FDBA74; color:#9A3412; }
    table { width:100%; border-collapse:collapse; font-size:12.5px; }
    th, td { padding:9px 12px; border-bottom:1px solid #F0ECE0; text-align:left; }
    th { font-size:11px; text-transform:uppercase; letter-spacing:0.04em; color:var(--muted); background:#FAF8F2; }
    .mono { font-family:ui-monospace,SFMono-Regular,monospace; font-size:11.5px; }
    .pill { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:600; }
    .pill-ok { background:#DCFCE7; color:#166534; }
    .pill-wait { background:#FEF3C7; color:#92400E; }
    .log-list { max-height:320px; overflow:auto; padding:10px 14px; font-family:ui-monospace,SFMono-Regular,monospace; font-size:11.5px; }
    .log-row { padding:5px 0; border-bottom:1px dashed #EFECE2; display:flex; gap:8px; }
    .m-get { color:#1D4ED8; font-weight:700; }
    .m-post { color:#15803D; font-weight:700; }
    .form-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:8px; padding:12px 16px; background:#FAF8F2; border-bottom:1px solid var(--line); }
    @media (max-width:900px) { .form-grid { grid-template-columns:1fr 1fr; } }
    input, select { width:100%; padding:7px 9px; border-radius:7px; border:1px solid #D8D2C0; font-size:12.5px; background:#fff; }
  </style>
</head>
<body>
  <div class="topbar">
    <div class="brand">
      <span class="badge1c">1С:8.3</span>
      <div>
        <div class="title">1С:Агрокомплекс — Локальная песочница Standard OData v3</div>
        <div class="sub">OData Endpoint: http://${HOST}:${PORT}/agro/odata/standard.odata</div>
      </div>
    </div>
    <div class="btns">
      <button class="primary" onclick="addValidDoc()">+ Провести чистую отгрузку</button>
      <button class="warn" onclick="addDirtyDoc()">+ Провести с ошибкой ФЛК</button>
      <button onclick="resetDb()">Сбросить базу 1С</button>
    </div>
  </div>

  <div class="wrap">
    <div class="card">
      <div class="card-hd">
        <h2>Журнал документов 1С (<span id="docCount">0</span>) · <code>Document_ОтгрузкаЗерна</code></h2>
        <span class="sub">Обновляется каждые 2 сек · Готов для GET из АгроШины</span>
      </div>
      <div style="overflow:auto">
        <table>
          <thead>
            <tr>
              <th>Номер 1С</th>
              <th>ГИС / Тип</th>
              <th>Номенклатура</th>
              <th>Масса (кг)</th>
              <th>Влажн. / Темп.</th>
              <th>ТС</th>
              <th>ИНН получателя</th>
              <th>Статус в 1С</th>
            </tr>
          </thead>
          <tbody id="docsBody"></tbody>
        </table>
      </div>
    </div>

    <div class="grid2">
      <div class="card">
        <div class="card-hd">
          <h2>Регистр сведений 1С: Квитанции АгроШина (Write-Back · <span id="recCount">0</span>)</h2>
          <span class="sub"><code>InformationRegister_КвитанцииАгроШина</code></span>
        </div>
        <div style="overflow:auto">
          <table>
            <thead>
              <tr>
                <th>Время</th>
                <th>Документ</th>
                <th>ГИС</th>
                <th>Код НСИ</th>
                <th>Квитанция / QR</th>
              </tr>
            </thead>
            <tbody id="receiptsBody"></tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-hd">
          <h2>Живой HTTP-журнал OData</h2>
          <span class="sub">Реальные запросы браузера</span>
        </div>
        <div class="log-list" id="logsBody"></div>
      </div>
    </div>
  </div>

  <script>
    async function refresh() {
      const r = await fetch('/api/state');
      const s = await r.json();
      document.getElementById('docCount').textContent = s.documents.length;
      document.getElementById('recCount').textContent = s.receipts.length;

      document.getElementById('docsBody').innerHTML = s.documents.map(d => \`
        <tr>
          <td class="mono"><b>\${d.Number}</b></td>
          <td>\${d.ЦелеваяГИС.toUpperCase()} · \${d.ТипДокумента}</td>
          <td>\${d.Номенклатура}</td>
          <td class="mono">\${Number(d.МассаНеттоКг).toLocaleString('ru-RU')}</td>
          <td class="mono">\${d.ВлажностьПроц}</td>
          <td class="mono">\${d.ГосномерТС}</td>
          <td class="mono">\${d.ИННПолучателя || '—'}</td>
          <td><span class="pill \${d.СтатусОбмена.includes('Квитанция') ? 'pill-ok' : 'pill-wait'}">\${d.СтатусОбмена}</span></td>
        </tr>
      \`).join('');

      document.getElementById('receiptsBody').innerHTML = s.receipts.length === 0
        ? '<tr><td colspan="5" style="color:#6B685E;text-align:center;padding:24px">Пока нет записей Write-Back. Нажмите «Write-Back в 1С» в АгроШине.</td></tr>'
        : s.receipts.map(rc => \`
          <tr>
            <td class="mono">\${(rc.Period || '').slice(11, 19)}</td>
            <td class="mono"><b>\${rc.DocNumber}</b></td>
            <td>\${(rc.GisId || '').toUpperCase()}</td>
            <td class="mono">\${rc.CanonicalCode || '—'}</td>
            <td class="mono">\${rc.ReceiptUuid}</td>
          </tr>
        \`).join('');

      document.getElementById('logsBody').innerHTML = s.httpLogs.map(l => \`
        <div class="log-row">
          <span style="color:#6B685E">\${l.time}</span>
          <span class="\${l.method === 'POST' ? 'm-post' : 'm-get'}">\${l.method}</span>
          <span>\${l.status}</span>
          <span style="flex:1;word-break:break-all">\${l.note || l.path}</span>
        </div>
      \`).join('');
    }

    async function addValidDoc() {
      const n = 200 + Math.floor(Math.random() * 799);
      await fetch('/agro/odata/standard.odata/Document_AgroShipment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          Number: '1С-ОД-000' + n,
          ТипДокумента: 'СДИЗ',
          Направление: 'crop',
          ЦелеваяГИС: 'zerno',
          Номенклатура: 'Пшеница озимая 3 кл (мягк.)',
          МассаНеттоКг: 38500,
          ВлажностьПроц: 12.6,
          ГосномерТС: 'А412ВК23',
          ПолеКадастр: 'Поле №14 · 23:15:0401001:48',
          ИННПолучателя: '2310094820'
        })
      });
      refresh();
    }

    async function addDirtyDoc() {
      const n = 200 + Math.floor(Math.random() * 799);
      await fetch('/agro/odata/standard.odata/Document_AgroShipment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          Number: '1С-ОД-000' + n,
          ТипДокумента: 'СДИЗ',
          Направление: 'crop',
          ЦелеваяГИС: 'zerno',
          Номенклатура: 'Ячмень кормовой (фуражный)',
          МассаНеттоКг: 41000,
          ВлажностьПроц: 19.4,
          ГосномерТС: 'kamaz_bad_01',
          ПолеКадастр: 'Ток-2 · 23:15:0401001:51',
          ИННПолучателя: '1234567890'
        })
      });
      refresh();
    }

    async function resetDb() {
      await fetch('/api/reset', { method: 'POST' });
      refresh();
    }

    refresh();
    setInterval(refresh, 2000);
  </script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || "/", `http://${HOST}:${PORT}`);
  const pathname = decodeURIComponent(urlObj.pathname);

  if (req.method === "OPTIONS") {
    setCorsHeaders(res);
    res.writeHead(204);
    res.end();
    return;
  }

  const isRead = req.method === "GET" || req.method === "HEAD";

  // Веб-панель 1С песочницы
  if (isRead && (pathname === "/" || pathname === "/index.html")) {
    setCorsHeaders(res);
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(req.method === "HEAD" ? undefined : renderDashboardHtml());
    return;
  }

  // Внутренний API состояния панели
  if (req.method === "GET" && pathname === "/api/state") {
    return sendJson(res, 200, db);
  }
  if (req.method === "POST" && pathname === "/api/reset") {
    db = createInitialState();
    saveDb(db);
    return sendJson(res, 200, { ok: true, documents: db.documents.length });
  }

  // 1C Standard OData Service Document
  if (
    isRead &&
    (pathname === "/agro/odata/standard.odata" || pathname === "/agro/odata/standard.odata/")
  ) {
    pushHttpLog(req.method, pathname, 200, "Проверка доступности 1С Standard OData v3 (Service Document)");
    if (req.method === "HEAD") {
      setCorsHeaders(res);
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end();
      return;
    }
    return sendJson(res, 200, {
      "odata.metadata": `http://${HOST}:${PORT}/agro/odata/standard.odata/$metadata`,
      service: "1C:Enterprise 8.3 Standard OData Sandbox",
      orgName: db.orgName,
      orgInn: db.orgInn,
      value: [
        { name: "Document_AgroShipment", url: "Document_AgroShipment" },
        { name: "Document_ОтгрузкаЗерна", url: "Document_ОтгрузкаЗерна" },
        { name: "InformationRegister_AgroshinaReceipts", url: "InformationRegister_AgroshinaReceipts" },
        { name: "InformationRegister_КвитанцииАгроШина", url: "InformationRegister_КвитанцииАгроШина" },
      ],
    });
  }

  // 1C Standard OData $metadata XML
  if (isRead && pathname === "/agro/odata/standard.odata/$metadata") {
    pushHttpLog(req.method, pathname, 200, "Запрос EDMX-схемы метаданных 1С ($metadata)");
    if (req.method === "HEAD") {
      setCorsHeaders(res);
      res.writeHead(200, { "Content-Type": "application/xml; charset=utf-8" });
      res.end();
      return;
    }
    return sendXml(res, 200, EDMX_METADATA);
  }

  // GET Документы 1С (поддерживаем и латинский alias, и кириллицу)
  const isDocsPath =
    pathname === "/agro/odata/standard.odata/Document_AgroShipment" ||
    pathname === "/agro/odata/standard.odata/Document_ОтгрузкаЗерна";

  if (isRead && isDocsPath) {
    const top = Number(urlObj.searchParams.get("$top") || 0);
    const skip = Number(urlObj.searchParams.get("$skip") || 0);
    let items = db.documents;
    if (skip > 0) items = items.slice(skip);
    if (top > 0) items = items.slice(0, top);

    pushHttpLog(req.method, pathname, 200, `Отдано ${items.length} документов из 1С по OData JSON`);
    if (req.method === "HEAD") {
      setCorsHeaders(res);
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end();
      return;
    }
    return sendJson(res, 200, {
      "odata.metadata": `http://${HOST}:${PORT}/agro/odata/standard.odata/$metadata#Document_AgroShipment`,
      value: items,
    });
  }

  // POST Новый документ в 1С
  if (req.method === "POST" && isDocsPath) {
    try {
      const payload = await readJsonBody(req);
      const doc = {
        Ref_Key: payload.Ref_Key || makeUuid(),
        Number: payload.Number || `1С-ОД-${String(db.documents.length + 101).padStart(6, "0")}`,
        Date: payload.Date || nowIso(),
        Posted: true,
        ТипДокумента: payload.ТипДокумента || "СДИЗ",
        Направление: payload.Направление || "crop",
        ЦелеваяГИС: payload.ЦелеваяГИС || "zerno",
        Номенклатура: payload.Номенклатура || "Пшеница озимая 3 кл (мягк.)",
        МассаНеттоКг: Number(payload.МассаНеттоКг ?? 35000),
        ВлажностьПроц: Number(payload.ВлажностьПроц ?? 12.5),
        ГосномерТС: payload.ГосномерТС || "А111АА23",
        ПолеКадастр: payload.ПолеКадастр || "Поле №14 · 23:15:0401001:48",
        ИННПолучателя: payload.ИННПолучателя || "2310094820",
        СтатусОбмена: "Ожидает выгрузки",
      };
      db.documents = [doc, ...db.documents];
      pushHttpLog("POST", pathname, 201, `Проведён новый документ 1С: ${doc.Number}`);
      return sendJson(res, 201, doc);
    } catch (err) {
      return sendJson(res, 400, { error: String(err) });
    }
  }

  // Регистр сведений Write-Back квитанций
  const isReceiptsPath =
    pathname === "/agro/odata/standard.odata/InformationRegister_AgroshinaReceipts" ||
    pathname === "/agro/odata/standard.odata/InformationRegister_КвитанцииАгроШина";

  if (isRead && isReceiptsPath) {
    pushHttpLog(req.method, pathname, 200, `Прочитан регистр квитанций 1С (${db.receipts.length} зап.)`);
    if (req.method === "HEAD") {
      setCorsHeaders(res);
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end();
      return;
    }
    return sendJson(res, 200, {
      "odata.metadata": `http://${HOST}:${PORT}/agro/odata/standard.odata/$metadata#InformationRegister_AgroshinaReceipts`,
      value: db.receipts,
    });
  }

  if (req.method === "POST" && isReceiptsPath) {
    try {
      const payload = await readJsonBody(req);
      const batch = Array.isArray(payload.records) ? payload.records : [payload];
      const inserted = [];

      for (const item of batch) {
        const docNum = String(item.DocNumber || "").trim();
        if (!docNum) continue;
        const receiptUuid =
          String(item.ReceiptUuid || "").trim() ||
          `1C-WB-${(item.GisId || "GIS").toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

        const rec = {
          RecordId: makeUuid(),
          Period: nowIso(),
          DocNumber: docNum,
          GisId: String(item.GisId || "zerno"),
          CanonicalCode: String(item.CanonicalCode || ""),
          ReceiptUuid: receiptUuid,
          QrPayload: String(item.QrPayload || ""),
          Status: String(item.Status || "WRITTEN_BACK"),
        };

        // Дедупликация по DocNumber в регистре сведений 1С
        db.receipts = [rec, ...db.receipts.filter((r) => r.DocNumber !== docNum)];
        db.documents = db.documents.map((d) =>
          d.Number === docNum ? { ...d, СтатусОбмена: `Квитанция ${receiptUuid}` } : d
        );
        inserted.push(rec);
      }

      pushHttpLog(
        "POST",
        pathname,
        201,
        `Write-Back из АгроШины: записано ${inserted.length} квитанций в регистр сведений 1С`
      );
      return sendJson(res, 201, {
        ok: true,
        written: inserted.length,
        records: inserted,
      });
    } catch (err) {
      return sendJson(res, 400, { error: String(err) });
    }
  }

  pushHttpLog(req.method || "GET", pathname, 404, `Ресурс OData не найден: ${pathname}`);
  return sendJson(res, 404, {
    "odata.error": {
      code: "404",
      message: { lang: "ru", value: `Сущность OData '${pathname}' не найдена` },
    },
  });
});

server.listen(PORT, HOST, () => {
  console.log(`[1C OData Sandbox] Listening on http://${HOST}:${PORT}`);
  console.log(`[1C OData Sandbox] OData root: http://${HOST}:${PORT}/agro/odata/standard.odata/`);
});
