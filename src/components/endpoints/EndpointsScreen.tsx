import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { Plus, RefreshCw } from "lucide-react";
import { KlDatabaseDuotone, KlX } from "@/components/icons";
import { CopyBadge } from "@/components/ui/CopyBadge";
import { GisAssetIcon } from "@/components/ui/GisAssetIcon";
import { BACKDROP_VARIANTS, DIALOG_VARIANTS, PAGE_VARIANTS, SPRINGS, TAP_SCALE } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { FarmProfile } from "@/types/etl";

export function EndpointsScreen() {
  const {
    endpoints,
    profile,
    pingingEndpointId,
    pingEndpoint,
    addEndpoint,
    toggleGisOutage,
  } = useAgro();

  const [roleFilter, setRoleFilter] = useState<"all" | "source" | "target">("all");
  const [createOpen, setCreateOpen] = useState(false);

  const [formKind, setFormKind] = useState<"source" | "target">("source");
  const [formName, setFormName] = useState("1С:Бухгалтерия с/х (Филиал-Север)");
  const [formProtocol, setFormProtocol] = useState("OData v3 / HTTPS");
  const [formHost, setFormHost] = useState("odata-north.kuban-agro.local/erp");
  const [formAuth, setFormAuth] = useState("Сервисный токен + TLS 1.3");
  const [formProfile, setFormProfile] = useState<FarmProfile>("crop");

  const visible = useMemo(
    () =>
      endpoints.filter((e) => {
        if (profile !== "all" && e.profile !== "all" && e.profile !== profile) return false;
        if (roleFilter !== "all" && e.kind !== roleFilter) return false;
        return true;
      }),
    [endpoints, profile, roleFilter]
  );

  const sourceCount = useMemo(
    () => endpoints.filter((e) => e.kind === "source" && (profile === "all" || e.profile === "all" || e.profile === profile)).length,
    [endpoints, profile]
  );
  const targetCount = useMemo(
    () => endpoints.filter((e) => e.kind === "target" && (profile === "all" || e.profile === "all" || e.profile === profile)).length,
    [endpoints, profile]
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formHost.trim()) return;
    addEndpoint({
      kind: formKind,
      name: formName.trim(),
      protocol: formProtocol.trim(),
      host: formHost.trim(),
      authType: formAuth.trim(),
      profile: formProfile,
      gisId: formKind === "target" ? "zerno" : undefined,
      sourceId: formKind === "source" ? "1c_erp" : undefined,
      version: formKind === "source" ? "1С 8.3 · OData" : "API v2",
    });
    setCreateOpen(false);
  };

  return (
    <motion.div
      variants={PAGE_VARIANTS}
      initial="initial"
      animate="animate"
      exit="exit"
      className="space-y-4"
    >
      {/* Единое светлое полотно подключений */}
      <section className="porcelain-canvas overflow-hidden rounded-[18px]">
        {/* Верхняя панель внутри полотна */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#141A17]/[0.075] px-5 py-3">
          <LayoutGroup id="endpoints-role-tabs">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: "all", label: `Все · ${sourceCount + targetCount}` },
                  { id: "source", label: `Источники · ${sourceCount}` },
                  { id: "target", label: `Госсистемы · ${targetCount}` },
                ] as const
              ).map((f) => {
                const active = roleFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setRoleFilter(f.id)}
                    className={`relative rounded-[8px] px-3 py-1.5 text-[12.5px] transition-colors ${
                      active ? "font-medium text-[#141A17]" : "text-[#4F5B54] hover:text-[#141A17]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="ep-role-filter"
                        transition={SPRINGS.snappy}
                        className="porcelain-nav-active absolute inset-0 rounded-[8px]"
                      />
                    )}
                    <span className="relative z-10">{f.label}</span>
                  </button>
                );
              })}
            </div>
          </LayoutGroup>

          <motion.button
            type="button"
            whileTap={TAP_SCALE.button}
            transition={SPRINGS.tactile}
            onClick={() => setCreateOpen(true)}
            className="btn-agro-primary inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3.5 text-[12.5px] font-medium text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Добавить подключение</span>
          </motion.button>
        </div>

        {/* Чистая таблица без лишних рамок и пилюль */}
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="h-10 border-b border-[#141A17]/[0.075] bg-[#141A17]/[0.02] text-[12px] font-medium text-[#848F88]">
                <th className="whitespace-nowrap px-5 font-medium">Подключение</th>
                <th className="whitespace-nowrap px-3 font-medium">Тип</th>
                <th className="whitespace-nowrap px-3 font-medium">Протокол и адрес</th>
                <th className="whitespace-nowrap px-3 font-medium">Авторизация</th>
                <th className="whitespace-nowrap px-3 font-medium">Состояние</th>
                <th className="whitespace-nowrap px-5 text-right font-medium">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#141A17]/[0.065] text-[13px]">
              {visible.map((ep) => {
                const pinging = pingingEndpointId === ep.id;
                return (
                  <tr
                    key={ep.id}
                    className={`group transition-colors ${
                      pinging ? "bg-[#16A23A]/[0.055]" : "hover:bg-[#141A17]/[0.028]"
                    }`}
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        {ep.gisId ? (
                          <GisAssetIcon id={ep.gisId} size={28} />
                        ) : ep.sourceId ? (
                          <GisAssetIcon id={ep.sourceId} size={28} />
                        ) : (
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-[#141A17]/[0.04] text-[#4F5B54]">
                            <KlDatabaseDuotone size={15} />
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="font-medium text-[#141A17]">{ep.name}</div>
                          <div className="font-mono-num text-[11.5px] text-[#848F88]">{ep.version}</div>
                        </div>
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-3 py-3.5 text-[12.5px] text-[#4F5B54]">
                      {ep.kind === "source" ? "Источник" : "ФГИС"}
                    </td>

                    <td className="px-3 py-3.5">
                      <div className="whitespace-nowrap text-[12.5px] text-[#141A17]">{ep.protocol}</div>
                      <div className="mt-0.5 flex items-center gap-1">
                        <span className="max-w-[230px] truncate font-mono-num text-[11.5px] text-[#848F88]">
                          {ep.host}
                        </span>
                        <CopyBadge value={ep.host} iconOnly title="Скопировать адрес" />
                      </div>
                    </td>

                    <td className="px-3 py-3.5 text-[12.5px] text-[#4F5B54]">{ep.authType}</td>

                    <td className="whitespace-nowrap px-3 py-3.5">
                      {ep.status === "connected" ? (
                        <span className="inline-flex items-center gap-2 text-[12.5px] text-[#141A17]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#16A23A]" />
                          <span className="font-mono-num">{ep.latencyMs}</span>
                          <span className="text-[#848F88]">мс</span>
                        </span>
                      ) : ep.status === "throttled" ? (
                        <span className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#D97706]/[0.09] px-2 py-0.5 text-[12px] font-medium text-[#9A5B06]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
                          Лимит · {ep.latencyMs} мс
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#DC2626]/[0.085] px-2 py-0.5 text-[12px] font-medium text-[#B42318]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#DC2626]" />
                          Сбой 503 · в буфере {ep.queuedCount}
                        </span>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {ep.gisId && (
                          <button
                            type="button"
                            onClick={() => toggleGisOutage(ep.gisId!)}
                            className={`rounded-[7px] px-2 py-1 text-[12px] font-medium transition-colors ${
                              ep.status === "offline"
                                ? "bg-[#16A23A]/[0.1] text-[#0D7A32] hover:bg-[#16A23A]/[0.16]"
                                : "text-[#848F88] hover:bg-[#141A17]/[0.05] hover:text-[#141A17]"
                            }`}
                          >
                            {ep.status === "offline" ? "Восстановить" : "Сбой 503"}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={pinging}
                          onClick={() => pingEndpoint(ep.id)}
                          className="inline-flex h-7 items-center gap-1.5 rounded-[7px] px-2.5 text-[12px] font-medium text-[#4F5B54] transition-colors hover:bg-[#141A17]/[0.05] hover:text-[#141A17] disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`h-3 w-3 ${pinging ? "animate-spin text-[#0D7A32]" : ""}`}
                          />
                          <span>{pinging ? "Проверка…" : "Проверить связь"}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Диалог добавления подключения */}
      {createPortal(
        <AnimatePresence>
          {createOpen && (
            <>
              <motion.div
                variants={BACKDROP_VARIANTS}
                initial="initial"
                animate="animate"
                exit="exit"
                onClick={() => setCreateOpen(false)}
                className="fixed inset-0 z-[75] bg-[#141A17]/[0.18] backdrop-blur-[4px]"
              />
              <motion.form
                onSubmit={handleCreate}
                variants={DIALOG_VARIANTS}
                initial="initial"
                animate="animate"
                exit="exit"
                className="porcelain-elevated fixed left-1/2 top-1/2 z-[80] w-[490px] max-w-[calc(100vw-24px)] -translate-x-1/2 -translate-y-1/2 rounded-[18px] p-5"
              >
                <div className="flex items-center justify-between border-b border-[#141A17]/[0.075] pb-3.5">
                  <div>
                    <h2 className="font-display text-[16px] font-medium text-[#141A17]">
                      Новое подключение
                    </h2>
                    <p className="text-[12px] text-[#4F5B54]">
                      База 1С, весовой пост или шлюз государственной системы
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="flex h-7 w-7 items-center justify-center rounded-[8px] text-[#848F88] hover:bg-[#141A17]/[0.05] hover:text-[#141A17]"
                  >
                    <KlX size={14} />
                  </button>
                </div>

                <div className="mt-4 space-y-3">
                  <div className="grid grid-cols-2 gap-1.5 rounded-[10px] bg-[#141A17]/[0.04] p-1">
                    {(["source", "target"] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setFormKind(k)}
                        className={`rounded-[7px] py-1.5 text-[12.5px] font-medium transition-colors ${
                          formKind === k
                            ? "bg-white text-[#141A17] shadow-xs"
                            : "text-[#4F5B54] hover:text-[#141A17]"
                        }`}
                      >
                        {k === "source" ? "Источник (1С / Весовая)" : "Госсистема (ФГИС)"}
                      </button>
                    ))}
                  </div>

                  <label className="block">
                    <span className="mb-1 block text-[12px] font-medium text-[#4F5B54]">Название</span>
                    <input
                      type="text"
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      className="w-full rounded-[9px] border border-[#141A17]/[0.12] bg-white px-3 py-2 text-[13px] text-[#141A17] outline-none focus:border-[#16A23A]"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block">
                      <span className="mb-1 block text-[12px] font-medium text-[#4F5B54]">Протокол</span>
                      <input
                        type="text"
                        value={formProtocol}
                        onChange={(e) => setFormProtocol(e.target.value)}
                        className="w-full rounded-[9px] border border-[#141A17]/[0.12] bg-white px-3 py-2 text-[12.5px] text-[#141A17] outline-none focus:border-[#16A23A]"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[12px] font-medium text-[#4F5B54]">Направление</span>
                      <select
                        value={formProfile}
                        onChange={(e) => setFormProfile(e.target.value as FarmProfile)}
                        className="w-full rounded-[9px] border border-[#141A17]/[0.12] bg-white px-3 py-2 text-[12.5px] text-[#141A17] outline-none focus:border-[#16A23A]"
                      >
                        <option value="all">Все направления</option>
                        <option value="crop">Растениеводство</option>
                        <option value="livestock">Животноводство</option>
                      </select>
                    </label>
                  </div>

                  <label className="block">
                    <span className="mb-1 block text-[12px] font-medium text-[#4F5B54]">Адрес узла</span>
                    <input
                      type="text"
                      value={formHost}
                      onChange={(e) => setFormHost(e.target.value)}
                      className="w-full rounded-[9px] border border-[#141A17]/[0.12] bg-white px-3 py-2 font-mono-num text-[12px] text-[#141A17] outline-none focus:border-[#16A23A]"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-[12px] font-medium text-[#4F5B54]">Авторизация</span>
                    <input
                      type="text"
                      value={formAuth}
                      onChange={(e) => setFormAuth(e.target.value)}
                      className="w-full rounded-[9px] border border-[#141A17]/[0.12] bg-white px-3 py-2 text-[12.5px] text-[#141A17] outline-none focus:border-[#16A23A]"
                    />
                  </label>
                </div>

                <div className="mt-5 flex items-center justify-end gap-2 border-t border-[#141A17]/[0.075] pt-3.5">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="btn-agro-secondary h-8 rounded-[8px] px-3.5 text-[12.5px] font-medium"
                  >
                    Отмена
                  </button>
                  <button
                    type="submit"
                    className="btn-agro-primary h-8 rounded-[8px] px-4 text-[12.5px] font-medium text-white"
                  >
                    Добавить
                  </button>
                </div>
              </motion.form>
            </>
          )}
        </AnimatePresence>,
        document.body
      )}
    </motion.div>
  );
}
