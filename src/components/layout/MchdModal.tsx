import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ShieldCheck, Upload, AlertTriangle } from "lucide-react";
import { KlCircleCheck, KlRefreshCw, KlX } from "@/components/icons";
import { CopyBadge } from "@/components/ui/CopyBadge";
import { SPRINGS } from "@/lib/motion";
import { validateInnRF } from "@/lib/realEtlEngine";
import { useAgro } from "@/store/AgroContext";

export function MchdModal() {
  const {
    dataMode,
    mchdModalOpen,
    setMchdModalOpen,
    liveOrgProfile,
    updateLiveOrgProfile,
  } = useAgro();
  const [verifying, setVerifying] = useState(false);
  const [lastCheck, setLastCheck] = useState("2 мин назад · Реестр ФНС");
  const [xmlNotice, setXmlNotice] = useState<string | null>(null);
  const xmlInputRef = useRef<HTMLInputElement>(null);

  const isLive = dataMode === "live";

  const handleVerifyDemo = () => {
    if (verifying) return;
    setVerifying(true);
    window.setTimeout(() => {
      setVerifying(false);
      setLastCheck(`Только что (${new Date().toTimeString().slice(0, 8)}) · Реестр ФНС OK`);
    }, 680);
  };

  const handleUploadMchdXml = async (file: File) => {
    try {
      const text = await file.text();
      const doc = new DOMParser().parseFromString(text, "application/xml");
      if (doc.querySelector("parsererror")) {
        setXmlNotice("Файл не является валидным XML МЧД.");
        return;
      }

      const findAttr = (names: string[]): string => {
        const all = doc.getElementsByTagName("*");
        for (let i = 0; i < all.length; i++) {
          const el = all[i];
          for (const attr of names) {
            const v = el.getAttribute(attr);
            if (v && v.trim()) return v.trim();
          }
        }
        return "";
      };

      const num = findAttr(["НомДовер", "ЕдНомДовер", "ИдДовер", "id", "UUID"]);
      const inn = findAttr(["ИННЮЛ", "ИННФЛ", "ИНН"]);
      const org = findAttr(["НаимОрг", "НаимЮЛ"]);
      const validUntil = findAttr(["СрокДейств", "ДатаКон", "ДатаОконч"]);
      const fam = findAttr(["Фамилия"]);
      const nam = findAttr(["Имя"]);
      const otch = findAttr(["Отчество"]);
      const holder = [fam, nam, otch].filter(Boolean).join(" ");

      updateLiveOrgProfile({
        ...(org ? { orgName: org } : {}),
        ...(num ? { mchdNumber: num } : {}),
        ...(inn ? { mchdInn: inn } : {}),
        ...(holder ? { mchdHolder: holder } : {}),
        ...(validUntil ? { mchdValidUntil: validUntil } : {}),
      });

      setXmlNotice(
        num || inn || org
          ? `Извлечено из ${file.name}: ${[num && `МЧД ${num}`, inn && `ИНН ${inn}`].filter(Boolean).join(" · ")}`
          : `XML ${file.name} прочитан, но стандартные атрибуты ФНС (НомДовер / ИННЮЛ) не найдены — заполните поля вручную.`
      );
    } catch {
      setXmlNotice("Ошибка чтения XML-файла.");
    }
  };

  const innCheck = liveOrgProfile.mchdInn.trim()
    ? validateInnRF(liveOrgProfile.mchdInn)
    : null;

  return createPortal(
    <AnimatePresence>
      {mchdModalOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMchdModalOpen(false)}
            className="fixed inset-0 z-[80] bg-[#0F1713]/22 backdrop-blur-[4px]"
          />

          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={SPRINGS.snappy}
            role="dialog"
            aria-label="Статус УКЭП и МЧД формат 003"
            className="liquid-glass-drawer fixed left-1/2 top-1/2 z-[85] w-[520px] max-w-[calc(100vw-24px)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[16px]"
          >
            <div className="flex items-center justify-between border-b border-[#0F1713]/[0.09] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-[9px] border border-[#16A23A]/30 bg-[#16A23A]/15 text-[#16A23A]">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="font-display text-[15px] font-semibold text-[#0F1713]">
                    Контур УКЭП · МЧД 003 (63-ФЗ)
                  </h2>
                  <p className="text-[11.5px] text-[#5B6B63]">
                    {isLive
                      ? "Рабочие реквизиты хозяйства и разбор XML МЧД (локально)"
                      : "Демо-профиль КриптоПро DSS · Пакетная подпись без выноса ключей"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMchdModalOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#0F1713]/[0.09] text-[#5B6B63] hover:text-[#0F1713]"
              >
                <KlX size={14} />
              </button>
            </div>

            {isLive ? (
              <div className="space-y-3.5 p-5 text-[12px]">
                <input
                  ref={xmlInputRef}
                  type="file"
                  accept=".xml"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUploadMchdXml(f);
                    e.target.value = "";
                  }}
                />

                <div className="flex items-center justify-between gap-3 rounded-[10px] border border-[#0F1713]/[0.09] bg-[#0F1713]/[0.025] p-3">
                  <div>
                    <div className="font-medium text-[#0F1713]">Загрузить реальный XML-файл МЧД 003</div>
                    <div className="text-[11px] text-[#5B6B63]">
                      Файл читается локально через DOMParser и никуда не отправляется
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => xmlInputRef.current?.click()}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[8px] border border-[#0B6B2B]/30 bg-[#0B6B2B]/[0.08] px-3 text-[12px] font-medium text-[#0B6B2B] hover:bg-[#0B6B2B]/[0.14]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Выбрать XML</span>
                  </button>
                </div>

                {xmlNotice && (
                  <div className="rounded-[9px] border border-[#0B6B2B]/20 bg-[#0B6B2B]/[0.06] px-3 py-2 text-[11.5px] text-[#0B6B2B]">
                    {xmlNotice}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <label className="col-span-2 block">
                    <span className="text-[11px] font-medium text-[#5B6B63]">Организация / Хозяйство</span>
                    <input
                      type="text"
                      value={liveOrgProfile.orgName}
                      onChange={(e) => updateLiveOrgProfile({ orgName: e.target.value })}
                      placeholder="Например, ООО «Агрофирма Рассвет»"
                      className="mt-1 h-9 w-full rounded-[8px] border border-[#0F1713]/[0.12] bg-white px-3 text-[12.5px] text-[#0F1713] outline-none focus:border-[#16A23A]"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-medium text-[#5B6B63]">ИНН организации (проверка ФНС)</span>
                    <input
                      type="text"
                      value={liveOrgProfile.mchdInn}
                      onChange={(e) => updateLiveOrgProfile({ mchdInn: e.target.value })}
                      placeholder="10 или 12 цифр"
                      className="mt-1 h-9 w-full rounded-[8px] border border-[#0F1713]/[0.12] bg-white px-3 font-mono-num text-[12.5px] text-[#0F1713] outline-none focus:border-[#16A23A]"
                    />
                    {innCheck && (
                      <div
                        className={`mt-1 flex items-center gap-1 text-[10.5px] ${
                          innCheck.valid ? "text-[#0B6B2B]" : "text-[#C2410C]"
                        }`}
                      >
                        {innCheck.valid ? (
                          <>
                            <KlCircleCheck size={11} /> Контрольная сумма ФНС верна
                          </>
                        ) : (
                          <>
                            <AlertTriangle className="h-3 w-3" /> {innCheck.reason}
                          </>
                        )}
                      </div>
                    )}
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-medium text-[#5B6B63]">Срок действия МЧД</span>
                    <input
                      type="text"
                      value={liveOrgProfile.mchdValidUntil}
                      onChange={(e) => updateLiveOrgProfile({ mchdValidUntil: e.target.value })}
                      placeholder="2027-12-31"
                      className="mt-1 h-9 w-full rounded-[8px] border border-[#0F1713]/[0.12] bg-white px-3 font-mono-num text-[12.5px] text-[#0F1713] outline-none focus:border-[#16A23A]"
                    />
                  </label>

                  <label className="col-span-2 block">
                    <span className="text-[11px] font-medium text-[#5B6B63]">UUID / Номер МЧД 003</span>
                    <input
                      type="text"
                      value={liveOrgProfile.mchdNumber}
                      onChange={(e) => updateLiveOrgProfile({ mchdNumber: e.target.value })}
                      placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                      className="mt-1 h-9 w-full rounded-[8px] border border-[#0F1713]/[0.12] bg-white px-3 font-mono-num text-[12.5px] text-[#0F1713] outline-none focus:border-[#16A23A]"
                    />
                  </label>

                  <label className="col-span-2 block">
                    <span className="text-[11px] font-medium text-[#5B6B63]">Подписант (владелец КЭП физлица)</span>
                    <input
                      type="text"
                      value={liveOrgProfile.mchdHolder}
                      onChange={(e) => updateLiveOrgProfile({ mchdHolder: e.target.value })}
                      placeholder="Иванов Иван Иванович"
                      className="mt-1 h-9 w-full rounded-[8px] border border-[#0F1713]/[0.12] bg-white px-3 text-[12.5px] text-[#0F1713] outline-none focus:border-[#16A23A]"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-between rounded-[10px] border border-[#0F1713]/[0.08] bg-[#0F1713]/[0.025] px-3 py-2 text-[11px] text-[#5B6B63]">
                  <span>Закрытый ключ УКЭП остаётся в КриптоПро Browser Plug-in на вашем ПК.</span>
                  <a
                    href="https://m4d.nalog.gov.ru/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 font-medium text-[#0B6B2B] hover:underline"
                  >
                    Реестр ФНС ↗
                  </a>
                </div>
              </div>
            ) : (
              <div className="space-y-3 p-5 text-[12px]">
                {/* Certificate */}
                <div className="rounded-[11px] border border-[#0F1713]/[0.09] bg-[#0F1713]/[0.025] p-3.5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#7A8A82]">
                      Сертификат УКЭП (Демо-стенд)
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-[5px] bg-[#16A23A]/14 px-2 py-0.5 text-[10.5px] font-medium text-[#0F7A32]">
                      <KlCircleCheck size={11} /> Действителен
                    </span>
                  </div>
                  <dl className="grid grid-cols-2 gap-y-2">
                    <div>
                      <dt className="text-[10.5px] text-[#5B6B63]">Владелец</dt>
                      <dd className="mt-0.5 font-medium text-[#0F1713]">Воронов А.С. (Главный агроном)</dd>
                    </div>
                    <div>
                      <dt className="text-[10.5px] text-[#5B6B63]">Алгоритм / УЦ</dt>
                      <dd className="mt-0.5 font-mono-num text-[#28362F]">ГОСТ Р 34.10-2012 · ФНС</dd>
                    </div>
                    <div>
                      <dt className="text-[10.5px] text-[#5B6B63]">Отпечаток (SHA-1)</dt>
                      <dd className="mt-0.5">
                        <CopyBadge value="8F4A2C91E0B7D411A6F039C2" label="8F4A2C91…39C2" className="text-[11px]" />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10.5px] text-[#5B6B63]">Срок действия</dt>
                      <dd className="mt-0.5 font-mono-num text-[#0F1713]">до 14.11.2027</dd>
                    </div>
                  </dl>
                </div>

                {/* MChD 003 */}
                <div className="rounded-[11px] border border-[#0F1713]/[0.09] bg-[#0F1713]/[0.025] p-3.5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#7A8A82]">
                      Машиночитаемая доверенность (Формат 003)
                    </span>
                    <span className="font-mono-num text-[10.5px] text-[#5B6B63]">TTL кэша ≤ 15 мин</span>
                  </div>
                  <div className="flex items-center justify-between rounded-[8px] border border-[#0F1713]/[0.08] bg-[#F0F5F2]/90 px-2.5 py-1.5">
                    <span className="font-mono-num text-[11px] text-[#28362F]">
                      9c41f7e2-38b4-4d19-9a02-71c8f0e4a112
                    </span>
                    <CopyBadge value="9c41f7e2-38b4-4d19-9a02-71c8f0e4a112" iconOnly />
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {[
                      "MCX_ZERNO_SDIZ_SIGN",
                      "MCX_SEMENA_LOT_WRITE",
                      "MCX_EFIS_CONTOUR_SYNC",
                      "VETIS_API_646_FASTTRACK",
                    ].map((perm) => (
                      <span
                        key={perm}
                        className="rounded-[5px] border border-[#0F1713]/[0.09] bg-white/70 px-2 py-0.5 font-mono-num text-[10px] text-[#4A5A52]"
                      >
                        {perm}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Verify row */}
                <div className="flex items-center justify-between rounded-[10px] border border-[#16A23A]/20 bg-[#16A23A]/[0.07] px-3 py-2">
                  <span className="text-[11px] text-[#0F7A32]">{lastCheck}</span>
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={handleVerifyDemo}
                    className="inline-flex h-7 items-center gap-1.5 rounded-[7px] border border-[#16A23A]/30 bg-[#16A23A]/15 px-2.5 text-[11px] font-medium text-[#0F1713] transition hover:bg-[#16A23A]/25 disabled:opacity-50"
                  >
                    <KlRefreshCw size={11} className={verifying ? "animate-spin" : ""} />
                    <span>{verifying ? "Запрос ФНС..." : "Проверить в ФНС"}</span>
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}
