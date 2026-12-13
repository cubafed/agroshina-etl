import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Plus } from "lucide-react";
import { KlDatabaseDuotone, KlRefreshCw, KlX } from "@/components/icons";
import { CopyBadge } from "@/components/ui/CopyBadge";
import { GisAssetIcon } from "@/components/ui/GisAssetIcon";
import { PAGE_VARIANTS, SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";
import type { FarmProfile } from "@/types/etl";

export function EndpointsScreen() {
  const { endpoints, profile, pingingEndpointId, pingEndpoint, addEndpoint } = useAgro();
  const [roleFilter, setRoleFilter] = useState<"all" | "source" | "target">("all");
  const [createOpen, setCreateOpen] = useState(false);

  // Create Endpoint Modal Form State
  const [formKind, setFormKind] = useState<"source" | "target">("source");
  const [formName, setFormName] = useState("1С:Бухгалтерия с/х (Филиал-Север)");
  const [formProtocol, setFormProtocol] = useState("OData v3 / HTTPS");
  const [formHost, setFormHost] = useState("odata-north.kuban-agro.local/erp");
  const [formAuth, setFormAuth] = useState("Service Token + TLS 1.3");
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
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="font-display text-[20px] font-semibold text-[#0F1713]">Эндпоинты</h1>
          <span className="rounded-[6px] bg-[#0F1713]/[0.055] px-2 py-0.5 font-mono-num text-[11.5px] text-[#5B6B63]">
            {visible.length}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-[9px] border border-[#0F1713]/[0.09] bg-white/65 p-0.5">
            {(
              [
                { id: "all", label: "Все" },
                { id: "source", label: "Источники" },
                { id: "target", label: "Приёмники ГИС" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setRoleFilter(f.id)}
                className={`relative rounded-[7px] px-3 py-1 text-[12px] font-medium transition ${
                  roleFilter === f.id ? "text-[#0F1713]" : "text-[#5B6B63] hover:text-[#0F1713]"
                }`}
              >
                {roleFilter === f.id && (
                  <motion.span
                    layoutId="ep-role-filter"
                    transition={SPRINGS.snappy}
                    className="dark-pill-active absolute inset-0 -z-10 rounded-[7px]"
                  />
                )}
                {f.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="btn-agro-primary inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3.5 text-[12px] font-medium text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Создать эндпоинт</span>
          </button>
        </div>
      </div>

      {/* Endpoints Table (Yandex Data Transfer spec) */}
      <section className="dark-surface overflow-hidden rounded-[14px]">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="h-[36px] border-b border-[#0F1713]/[0.08] bg-[#0F1713]/[0.02] text-[11px] font-medium uppercase tracking-wider text-[#5B6B63]">
                <th className="whitespace-nowrap px-4">Эндпоинт / Версия</th>
                <th className="whitespace-nowrap px-3">Направление</th>
                <th className="whitespace-nowrap px-3">Протокол и хост</th>
                <th className="whitespace-nowrap px-3">Авторизация / УКЭП</th>
                <th className="whitespace-nowrap px-3">Статус</th>
                <th className="whitespace-nowrap px-4 text-right">Проверка связи</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0F1713]/[0.07] text-[13px]">
              {visible.map((ep) => {
                const pinging = pingingEndpointId === ep.id;
                return (
                  <tr
                    key={ep.id}
                    className={`transition-colors ${
                      pinging ? "bg-[#16A23A]/[0.08]" : "hover:bg-[#16A23A]/[0.045]"
                    }`}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        {ep.gisId ? (
                          <GisAssetIcon id={ep.gisId} size={30} />
                        ) : ep.sourceId ? (
                          <GisAssetIcon id={ep.sourceId} size={30} />
                        ) : (
                          <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[8px] border border-[#0F1713]/[0.11] bg-[#0F1713]/[0.035] text-[#4A5A52]">
                            <KlDatabaseDuotone size={16} />
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="font-medium text-[#0F1713]">{ep.name}</div>
                          <div className="font-mono-num text-[11px] text-[#7A8A82]">{ep.version}</div>
                        </div>
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-3 py-3">
                      <span
                        className={`inline-flex h-[22px] items-center whitespace-nowrap rounded-[6px] border px-2 text-[11px] font-medium ${
                          ep.kind === "source"
                            ? "border-[#0F1713]/[0.10] bg-[#0F1713]/[0.035] text-[#28362F]"
                            : "border-sky-400/20 bg-sky-500/10 text-sky-700"
                        }`}
                      >
                        {ep.kind === "source" ? "Источник" : "Приёмник ГИС"}
                      </span>
                    </td>

                    <td className="px-3 py-3">
                      <div className="whitespace-nowrap text-[12px] text-[#28362F]">{ep.protocol}</div>
                      <div className="mt-0.5 flex items-center gap-1">
                        <span className="max-w-[215px] truncate font-mono-num text-[11px] text-[#7A8A82]">
                          {ep.host}
                        </span>
                        <CopyBadge value={ep.host} iconOnly title="Скопировать хост эндпоинта" />
                      </div>
                    </td>

                    <td className="px-3 py-3 text-[12px] text-[#5B6B63]">{ep.authType}</td>

                    <td className="whitespace-nowrap px-3 py-3">
                      {ep.status === "connected" ? (
                        <span className="inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[#16A23A]/22 bg-[#16A23A]/12 px-2 font-mono-num text-[11px] font-medium text-[#0F7A32]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#16A23A]" />
                          {ep.latencyMs} ms
                        </span>
                      ) : ep.status === "throttled" ? (
                        <span className="inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-amber-400/25 bg-amber-500/12 px-2 font-mono-num text-[11px] font-medium text-amber-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                          Лимит ({ep.latencyMs} ms)
                        </span>
                      ) : (
                        <span className="inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-red-400/25 bg-red-500/12 px-2 font-mono-num text-[11px] font-medium text-red-600">
                          <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                          503 · Outbox ({ep.queuedCount})
                        </span>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={pinging}
                        onClick={() => pingEndpoint(ep.id)}
                        className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-[7px] border border-[#0F1713]/[0.10] bg-white/70 px-2.5 text-[11.5px] font-medium text-[#0F1713] transition hover:border-[#0F1713]/[0.22] hover:bg-white/90 disabled:opacity-50"
                      >
                        <KlRefreshCw size={12} className={pinging ? "animate-spin text-[#16A23A]" : ""} />
                        <span>{pinging ? "Пинг..." : "Проверить"}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Real Create Endpoint Wizard Modal (Dark Liquid Glass) */}
      {createPortal(
        <AnimatePresence>
          {createOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setCreateOpen(false)}
                className="fixed inset-0 z-[75] bg-[#0F1713]/22 backdrop-blur-[4px]"
              />
              <motion.form
                onSubmit={handleCreate}
                initial={{ opacity: 0, y: 12, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.97 }}
                transition={SPRINGS.snappy}
                className="liquid-glass-drawer fixed left-1/2 top-1/2 z-[80] w-[500px] max-w-[calc(100vw-24px)] -translate-x-1/2 -translate-y-1/2 rounded-[16px] p-5"
              >
                <div className="flex items-center justify-between border-b border-[#0F1713]/[0.09] pb-3">
                  <div>
                    <h2 className="font-display text-[15px] font-semibold text-[#0F1713]">
                      Создать эндпоинт подключения
                    </h2>
                    <p className="text-[11.5px] text-[#5B6B63]">
                      Подключение новой базы 1С, весовой или площадки ГИС
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#0F1713]/[0.09] text-[#5B6B63] hover:text-[#0F1713]"
                  >
                    <KlX size={14} />
                  </button>
                </div>

                <div className="mt-4 space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    {(["source", "target"] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setFormKind(k)}
                        className={`rounded-[9px] border py-2 text-[12px] font-medium transition ${
                          formKind === k
                            ? "border-[#16A23A]/40 bg-[#16A23A]/15 text-[#0F1713]"
                            : "border-[#0F1713]/[0.09] bg-[#0F1713]/[0.025] text-[#5B6B63]"
                        }`}
                      >
                        {k === "source" ? "Источник (1С / Весовая / БД)" : "Приёмник (Шлюз ФГИС)"}
                      </button>
                    ))}
                  </div>

                  <label className="block">
                    <span className="mb-1 block text-[11px] font-medium text-[#5B6B63]">Название</span>
                    <input
                      type="text"
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      className="w-full rounded-[9px] border border-[#0F1713]/[0.11] bg-[#F0F5F2]/90 px-3 py-2 text-[13px] text-[#0F1713] outline-none focus:border-[#16A23A]/50"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-medium text-[#5B6B63]">Протокол</span>
                      <input
                        type="text"
                        value={formProtocol}
                        onChange={(e) => setFormProtocol(e.target.value)}
                        className="w-full rounded-[9px] border border-[#0F1713]/[0.11] bg-[#F0F5F2]/90 px-3 py-2 text-[12.5px] text-[#0F1713] outline-none focus:border-[#16A23A]/50"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-medium text-[#5B6B63]">Направление</span>
                      <select
                        value={formProfile}
                        onChange={(e) => setFormProfile(e.target.value as FarmProfile)}
                        className="w-full rounded-[9px] border border-[#0F1713]/[0.11] bg-[#F0F5F2]/90 px-3 py-2 text-[12.5px] text-[#0F1713] outline-none"
                      >
                        <option value="all">Все направления</option>
                        <option value="crop">Растениеводство</option>
                        <option value="livestock">Животноводство</option>
                      </select>
                    </label>
                  </div>

                  <label className="block">
                    <span className="mb-1 block text-[11px] font-medium text-[#5B6B63]">Хост / URL эндпоинта</span>
                    <input
                      type="text"
                      value={formHost}
                      onChange={(e) => setFormHost(e.target.value)}
                      className="font-mono-num w-full rounded-[9px] border border-[#0F1713]/[0.11] bg-[#F0F5F2]/90 px-3 py-2 text-[12px] text-[#0F1713] outline-none focus:border-[#16A23A]/50"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-[11px] font-medium text-[#5B6B63]">Контур безопасности / УКЭП</span>
                    <input
                      type="text"
                      value={formAuth}
                      onChange={(e) => setFormAuth(e.target.value)}
                      className="w-full rounded-[9px] border border-[#0F1713]/[0.11] bg-[#F0F5F2]/90 px-3 py-2 text-[12.5px] text-[#0F1713] outline-none focus:border-[#16A23A]/50"
                    />
                  </label>
                </div>

                <div className="mt-5 flex justify-end gap-2 border-t border-[#0F1713]/[0.09] pt-3.5">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="h-8 rounded-[8px] border border-[#0F1713]/[0.11] px-3 text-[12px] font-medium text-[#5B6B63] hover:text-[#0F1713]"
                  >
                    Отмена
                  </button>
                  <button
                    type="submit"
                    className="btn-agro-primary h-8 rounded-[8px] px-4 text-[12px] font-medium text-white"
                  >
                    Проверить и сохранить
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
