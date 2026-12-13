import { AnimatePresence, motion } from "framer-motion";
import { KlActivity, KlCircleCheck, KlTriangleAlertFill, KlX } from "@/components/icons";
import { SPRINGS } from "@/lib/motion";
import { useAgro } from "@/store/AgroContext";

export function ToastStack() {
  const { toasts, dismissToast } = useAgro();

  return (
    <div className="pointer-events-none fixed right-4 top-[74px] z-[70] flex w-[340px] max-w-[calc(100vw-32px)] flex-col gap-2">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: -10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.96 }}
            transition={SPRINGS.snappy}
            className="liquid-glass-drawer pointer-events-auto flex items-start gap-2.5 rounded-[12px] p-3"
          >
            <span className="mt-0.5 shrink-0">
              {t.tone === "success" ? (
                <KlCircleCheck size={15} className="text-[#10D683]" />
              ) : t.tone === "error" ? (
                <KlTriangleAlertFill size={15} className="text-red-400" />
              ) : t.tone === "warning" ? (
                <KlTriangleAlertFill size={15} className="text-amber-400" />
              ) : (
                <KlActivity size={15} className="text-sky-400" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-medium leading-snug text-[#ECEEF2]">{t.title}</p>
              {t.subtitle && (
                <p className="mt-0.5 text-[11px] leading-snug text-[#8A8F98]">{t.subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="rounded-md p-1 text-[#565860] transition hover:bg-white/[0.07] hover:text-[#ECEEF2]"
            >
              <KlX size={12} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
