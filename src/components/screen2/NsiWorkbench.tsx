import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Download, Plus, Trash2, Upload } from "lucide-react";
import { KlCircleCheck, KlSearch, KlTriangleAlertFill } from "@/components/icons";
import { OFFICIAL_NSI_DICTIONARIES } from "@/data/seedData";
import { SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { GisId } from "@/types/etl";

export function NsiWorkbench() {
  const {
    dataMode,
    nsiConflicts,
    updateConflictSelection,
    resolveNsiConflict,
    goldenDict,
    addGoldenDictEntry,
    deleteGoldenDictEntry,
    exportPackage,
    importBusConfig,
  } = useAgro();
  const [tab, setTab] = useState<"conflicts" | "golden">("conflicts");
  const [dictQuery, setDictQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [raw1c, setRaw1c] = useState("");
  const [gisId, setGisId] = useState<GisId>("zerno");
  const [canonicalCode, setCanonicalCode] = useState("");
  const [canonicalLabel, setCanonicalLabel] = useState("");
  const cfgInputRef = useRef<HTMLInputElement>(null);

  const filteredGolden = goldenDict.filter((g) => {
    const q = dictQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      g.raw1cValue.toLowerCase().includes(q) ||
      g.canonicalCode.toLowerCase().includes(q) ||
      g.canonicalLabel.toLowerCase().includes(q)
    );
  });

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!raw1c.trim() || !canonicalCode.trim()) return;
    addGoldenDictEntry({
      raw1cValue: raw1c.trim(),
      gisId,
      canonicalCode: canonicalCode.trim(),
      canonicalLabel: canonicalLabel.trim() || canonicalCode.trim(),
      source: "operator",
    });
    setRaw1c("");
    setCanonicalCode("");
    setCanonicalLabel("");
    setAddOpen(false);
  };

  return (
    <section className="porcelain-canvas rounded-[16px] p-5">
      <input
        ref={cfgInputRef}
        type="file"
        accept=".json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) importBusConfig(f);
          e.target.value = "";
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-[15px] font-medium text-[#141A17]">
            Справочники НСИ и единый словарь
          </h3>
          <p className="mt-0.5 text-[12px] text-[#4F5B54]">
            Подтверждённые соответствия применяются ко всем потокам и снимают ошибки в карантине
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportPackage("config_json")}
            title="Экспортировать словарь НСИ, правила ФЛК и подключения в JSON"
            className="btn-agro-secondary inline-flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 text-[12px] font-medium"
          >
            <Download className="h-3.5 w-3.5 text-[#4F5B54]" />
            <span>Экспорт конфига</span>
          </button>

          <button
            type="button"
            onClick={() => cfgInputRef.current?.click()}
            title="Импортировать сохранённую конфигурацию шины (JSON)"
            className="btn-agro-secondary inline-flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 text-[12px] font-medium"
          >
            <Upload className="h-3.5 w-3.5 text-[#4F5B54]" />
            <span>Импорт</span>
          </button>

          <div className="inline-flex rounded-[9px] bg-[#141A17]/[0.04] p-0.5">
            <button
              type="button"
              onClick={() => setTab("conflicts")}
              className={`relative inline-flex items-center gap-1.5 rounded-[7px] px-3 py-1 text-[12px] transition-colors ${
                tab === "conflicts" ? "font-medium text-[#141A17]" : "text-[#4F5B54]"
              }`}
            >
              {tab === "conflicts" && (
                <motion.span
                  layoutId="nsi-dark-tab"
                  transition={SPRINGS.snappy}
                  className="porcelain-nav-active absolute inset-0 rounded-[7px]"
                />
              )}
              <span className="relative z-10">Требуют подтверждения</span>
              <span
                className={`relative z-10 rounded-[5px] px-1.5 py-[1px] font-mono-num text-[10.5px] font-medium ${
                  nsiConflicts.length > 0
                    ? "bg-[#D97706]/[0.12] text-[#9A5B06]"
                    : "bg-[#16A23A]/[0.12] text-[#0D7A32]"
                }`}
              >
                {nsiConflicts.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTab("golden")}
              className={`relative inline-flex items-center gap-1.5 rounded-[7px] px-3 py-1 text-[12px] transition-colors ${
                tab === "golden" ? "font-medium text-[#141A17]" : "text-[#4F5B54]"
              }`}
            >
              {tab === "golden" && (
                <motion.span
                  layoutId="nsi-dark-tab"
                  transition={SPRINGS.snappy}
                  className="porcelain-nav-active absolute inset-0 rounded-[7px]"
                />
              )}
              <span className="relative z-10">Единый словарь</span>
              <span className="relative z-10 font-mono-num text-[11px] text-[#848F88]">
                {goldenDict.length}
              </span>
            </button>
          </div>
        </div>
      </div>

      <div className="mt-4">
        {tab === "conflicts" ? (
          <AnimatePresence mode="popLayout">
            {nsiConflicts.length === 0 ? (
              <motion.div
                key="all-ok"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex flex-col items-center justify-center rounded-[12px] bg-[#16A23A]/[0.06] py-8 text-center"
              >
                <KlCircleCheck size={24} className="text-[#16A23A]" />
                <p className="mt-2 font-display text-[14px] font-medium text-[#141A17]">
                  Спорных значений НСИ нет
                </p>
                <p className="mt-0.5 text-[12px] text-[#4F5B54]">
                  Все позиции сопоставлены и сохранены в Едином словаре
                </p>
              </motion.div>
            ) : (
              <div className="space-y-2">
                {nsiConflicts.map((item) => {
                  const baseOptions = OFFICIAL_NSI_DICTIONARIES[item.dictionaryGroup] ?? [];
                  const hasSelected = baseOptions.some((o) => o.code === item.selectedCode);
                  const options = hasSelected
                    ? baseOptions
                    : [
                        { code: item.selectedCode, label: item.selectedLabel },
                        ...baseOptions,
                      ];
                  return (
                    <motion.div
                      key={item.id}
                      layout
                      exit={{ opacity: 0, x: 24 }}
                      transition={SPRINGS.snappy}
                      className="grid grid-cols-1 items-center gap-3 rounded-[10px] border border-[#0F1713]/[0.08] bg-white/75 p-3 lg:grid-cols-[1.1fr_1.4fr_auto]"
                    >
                      <div>
                        <div className="flex items-center gap-1.5">
                          <KlTriangleAlertFill size={13} className="text-amber-700" />
                          <span className="text-[12.5px] font-medium text-[#0F1713]">
                            «{item.raw1cValue}»
                          </span>
                        </div>
                        <div className="mt-1 flex items-center gap-2 font-mono-num text-[11px] text-[#5B6B63]">
                          <span className="text-amber-700">{item.affectedDocs} док. ждут</span>
                          <span>·</span>
                          <span>Совпадение {item.confidence}%</span>
                        </div>
                      </div>

                      <select
                        aria-label={`Выбор эталона НСИ для ${item.raw1cValue}`}
                        value={item.selectedCode}
                        onChange={(e) => {
                          const opt = options.find((o) => o.code === e.target.value);
                          if (opt) updateConflictSelection(item.id, opt.code, opt.label);
                        }}
                        className="w-full rounded-[8px] border border-[#0F1713]/[0.11] bg-[#F1F5F3] px-2.5 py-2 text-[12px] text-[#0F1713] outline-none focus:border-[#16A23A]/50"
                      >
                        {options.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.code} — {opt.label}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => resolveNsiConflict(item.id)}
                        className="btn-agro-primary inline-flex h-8 items-center justify-center gap-1.5 rounded-[8px] px-3 text-[12px] font-medium text-white"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Запомнить</span>
                      </button>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </AnimatePresence>
        ) : (
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="relative max-w-sm flex-1">
                <KlSearch
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#7A8A82]"
                />
                <input
                  type="text"
                  value={dictQuery}
                  onChange={(e) => setDictQuery(e.target.value)}
                  placeholder="Поиск по 1С-строке или коду ОКПД2 / GUID..."
                  className="w-full rounded-[8px] border border-[#0F1713]/[0.10] bg-[#F0F5F2]/90 py-1.5 pl-8 pr-3 text-[12px] text-[#0F1713] placeholder-[#86968E] outline-none focus:border-[#16A23A]/50"
                />
              </div>

              <button
                type="button"
                onClick={() => setAddOpen((v) => !v)}
                className="btn-agro-primary inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3 text-[12px] font-medium text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Добавить правило</span>
              </button>
            </div>

            {addOpen && (
              <form
                onSubmit={handleAddRule}
                className="mb-3 grid grid-cols-1 gap-2 rounded-[10px] border border-[#16A23A]/25 bg-[#16A23A]/[0.04] p-3 md:grid-cols-[1.2fr_0.8fr_0.9fr_1.3fr_auto]"
              >
                <input
                  type="text"
                  value={raw1c}
                  onChange={(e) => setRaw1c(e.target.value)}
                  placeholder="Строка из 1С (напр. Кукуруза фураж)"
                  className="rounded-[7px] border border-[#0F1713]/[0.12] bg-white px-2.5 py-1.5 text-[12px] text-[#0F1713] outline-none focus:border-[#16A23A]"
                />
                <select
                  value={gisId}
                  onChange={(e) => setGisId(e.target.value as GisId)}
                  className="rounded-[7px] border border-[#0F1713]/[0.12] bg-white px-2 py-1.5 text-[12px] text-[#0F1713] outline-none focus:border-[#16A23A]"
                >
                  <option value="zerno">ФГИС Зерно</option>
                  <option value="semena">ФГИС Семена</option>
                  <option value="zemlya">ЕФИС ЗСН</option>
                  <option value="vetis">ВетИС</option>
                </select>
                <input
                  type="text"
                  value={canonicalCode}
                  onChange={(e) => setCanonicalCode(e.target.value)}
                  placeholder="Код (01.11.20.110)"
                  className="rounded-[7px] border border-[#0F1713]/[0.12] bg-white px-2.5 py-1.5 font-mono-num text-[12px] text-[#0F1713] outline-none focus:border-[#16A23A]"
                />
                <input
                  type="text"
                  value={canonicalLabel}
                  onChange={(e) => setCanonicalLabel(e.target.value)}
                  placeholder="Эталонное наименование"
                  className="rounded-[7px] border border-[#0F1713]/[0.12] bg-white px-2.5 py-1.5 text-[12px] text-[#0F1713] outline-none focus:border-[#16A23A]"
                />
                <button
                  type="submit"
                  className="btn-agro-primary h-8 rounded-[7px] px-3 text-[12px] font-medium text-white"
                >
                  Сохранить
                </button>
              </form>
            )}

            <div className="overflow-x-auto rounded-[10px] border border-[#0F1713]/[0.08]">
              <table className="w-full text-left text-[12.5px]">
                <thead>
                  <tr className="h-[36px] border-b border-[#0F1713]/[0.08] bg-[#0F1713]/[0.02] text-[10.5px] font-medium uppercase tracking-wider text-[#5B6B63]">
                    <th className="px-3.5">Значение из 1С</th>
                    <th className="px-3.5">Код ФГИС</th>
                    <th className="px-3.5">Эталонное наименование</th>
                    <th className="px-3.5 text-right">Применений</th>
                    <th className="px-3.5 text-right">Обучено</th>
                    {dataMode === "live" && <th className="w-10 px-2" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0F1713]/[0.07]">
                  {filteredGolden.map((entry) => (
                    <tr key={entry.id} className="hover:bg-[#16A23A]/[0.045]">
                      <td className="px-3.5 py-2.5 font-medium text-[#0F1713]">{entry.raw1cValue}</td>
                      <td className="px-3.5 py-2.5">
                        <span className="rounded bg-[#16A23A]/14 px-2 py-0.5 font-mono-num text-[11px] text-[#0F7A32]">
                          {entry.canonicalCode}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-[#4A5A52]">{entry.canonicalLabel}</td>
                      <td className="px-3.5 py-2.5 text-right font-mono-num text-[#0F1713]">
                        {entry.usageCount.toLocaleString("ru-RU")}
                      </td>
                      <td className="px-3.5 py-2.5 text-right text-[11px] text-[#7A8A82]">
                        {entry.learnedAt}
                      </td>
                      {dataMode === "live" && (
                        <td className="px-2 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => deleteGoldenDictEntry(entry.id)}
                            title="Удалить правило из словаря"
                            className="flex h-6 w-6 items-center justify-center rounded-[6px] text-[#848F88] hover:bg-[#DC2626]/[0.08] hover:text-[#B42318]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
