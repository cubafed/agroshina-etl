import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check } from "lucide-react";
import { KlCircleCheck, KlDatabase, KlSearch, KlTriangleAlertFill } from "@/components/icons";
import { OFFICIAL_NSI_DICTIONARIES } from "@/data/seedData";
import { SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";

export function NsiWorkbench() {
  const { nsiConflicts, updateConflictSelection, resolveNsiConflict, goldenDict } = useAgro();
  const [tab, setTab] = useState<"conflicts" | "golden">("conflicts");
  const [dictQuery, setDictQuery] = useState("");

  const filteredGolden = goldenDict.filter((g) => {
    const q = dictQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      g.raw1cValue.toLowerCase().includes(q) ||
      g.canonicalCode.toLowerCase().includes(q) ||
      g.canonicalLabel.toLowerCase().includes(q)
    );
  });

  return (
    <section className="dark-surface rounded-[14px] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-[9px] border border-[#0F1713]/[0.10] bg-[#0F1713]/[0.035] text-[#4A5A52]">
            <KlDatabase size={15} />
          </span>
          <div>
            <h3 className="font-display text-[14.5px] font-semibold text-[#0F1713]">
              Справочники НСИ и Золотой словарь (Smart MDM)
            </h3>
            <p className="text-[11.5px] text-[#5B6B63]">
              Подтверждённые соответствия запоминаются и применяются автоматически ко всем потокам
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-[9px] border border-[#0F1713]/[0.09] bg-[#F0F5F2]/90 p-0.5">
          <button
            type="button"
            onClick={() => setTab("conflicts")}
            className={`relative inline-flex items-center gap-1.5 rounded-[7px] px-3 py-1 text-[12px] font-medium transition ${
              tab === "conflicts" ? "text-[#0F1713]" : "text-[#5B6B63]"
            }`}
          >
            {tab === "conflicts" && (
              <motion.span
                layoutId="nsi-dark-tab"
                transition={SPRINGS.snappy}
                className="dark-pill-active absolute inset-0 -z-10 rounded-[7px]"
              />
            )}
            <span>Спорные НСИ</span>
            <span
              className={`rounded px-1.5 py-[1px] font-mono-num text-[10px] font-semibold ${
                nsiConflicts.length > 0
                  ? "bg-amber-500/15 text-amber-700"
                  : "bg-[#16A23A]/15 text-[#0F7A32]"
              }`}
            >
              {nsiConflicts.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTab("golden")}
            className={`relative inline-flex items-center gap-1.5 rounded-[7px] px-3 py-1 text-[12px] font-medium transition ${
              tab === "golden" ? "text-[#0F1713]" : "text-[#5B6B63]"
            }`}
          >
            {tab === "golden" && (
              <motion.span
                layoutId="nsi-dark-tab"
                transition={SPRINGS.snappy}
                className="dark-pill-active absolute inset-0 -z-10 rounded-[7px]"
              />
            )}
            <span>Золотой словарь</span>
            <span className="rounded bg-[#0F1713]/[0.06] px-1.5 py-[1px] font-mono-num text-[10px] text-[#5B6B63]">
              {goldenDict.length}
            </span>
          </button>
        </div>
      </div>

      <div className="mt-3.5">
        {tab === "conflicts" ? (
          <AnimatePresence mode="popLayout">
            {nsiConflicts.length === 0 ? (
              <motion.div
                key="all-ok"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex flex-col items-center justify-center rounded-[11px] border border-[#16A23A]/20 bg-[#16A23A]/[0.07] py-7 text-center"
              >
                <KlCircleCheck size={24} className="text-[#16A23A]" />
                <p className="mt-2 font-display text-[13.5px] font-semibold text-[#0F1713]">
                  Очередь спорных НСИ пуста
                </p>
                <p className="mt-0.5 text-[11.5px] text-[#5B6B63]">
                  Все позиции сопоставлены и сохранены в Золотом словаре Smart MDM
                </p>
              </motion.div>
            ) : (
              <div className="space-y-2">
                {nsiConflicts.map((item) => {
                  const options = OFFICIAL_NSI_DICTIONARIES[item.dictionaryGroup];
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
                          <span>ML score {item.confidence}%</span>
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
            <div className="relative mb-3 max-w-sm">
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

            <div className="overflow-x-auto rounded-[10px] border border-[#0F1713]/[0.08]">
              <table className="w-full text-left text-[12.5px]">
                <thead>
                  <tr className="h-[36px] border-b border-[#0F1713]/[0.08] bg-[#0F1713]/[0.02] text-[10.5px] font-medium uppercase tracking-wider text-[#5B6B63]">
                    <th className="px-3.5">Значение из 1С</th>
                    <th className="px-3.5">Код ФГИС</th>
                    <th className="px-3.5">Эталонное наименование</th>
                    <th className="px-3.5 text-right">Применений</th>
                    <th className="px-3.5 text-right">Обучено</th>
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
