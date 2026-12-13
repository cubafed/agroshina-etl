import { useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ShieldCheck } from "lucide-react";
import { KlCircleCheck, KlRefreshCw, KlX } from "@/components/icons";
import { CopyBadge } from "@/components/ui/CopyBadge";
import { SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";

export function MchdModal() {
  const { mchdModalOpen, setMchdModalOpen } = useAgro();
  const [verifying, setVerifying] = useState(false);
  const [lastCheck, setLastCheck] = useState("2 мин назад · Реестр ФНС");

  const handleVerify = () => {
    if (verifying) return;
    setVerifying(true);
    window.setTimeout(() => {
      setVerifying(false);
      setLastCheck(`Только что (${new Date().toTimeString().slice(0, 8)}) · Реестр ФНС OK`);
    }, 680);
  };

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
            className="liquid-glass-drawer fixed left-1/2 top-1/2 z-[85] w-[500px] max-w-[calc(100vw-24px)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[16px]"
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
                    КриптоПро DSS · Пакетная подпись без выноса ключей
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

            <div className="space-y-3 p-5 text-[12px]">
              {/* Certificate */}
              <div className="rounded-[11px] border border-[#0F1713]/[0.09] bg-[#0F1713]/[0.025] p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#7A8A82]">
                    Сертификат УКЭП (КриптоПро DSS)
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
                  onClick={handleVerify}
                  className="inline-flex h-7 items-center gap-1.5 rounded-[7px] border border-[#16A23A]/30 bg-[#16A23A]/15 px-2.5 text-[11px] font-medium text-[#0F1713] transition hover:bg-[#16A23A]/25 disabled:opacity-50"
                >
                  <KlRefreshCw size={11} className={verifying ? "animate-spin" : ""} />
                  <span>{verifying ? "Запрос ФНС..." : "Проверить в ФНС"}</span>
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}
