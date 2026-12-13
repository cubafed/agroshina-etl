import { useState } from "react";
import { Check, Copy } from "lucide-react";

interface CopyBadgeProps {
  value: string;
  label?: string;
  className?: string;
  iconOnly?: boolean;
  title?: string;
}

export function CopyBadge({
  value,
  label,
  className = "",
  iconOnly = false,
  title = "Скопировать",
}: CopyBadgeProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={copied ? "Скопировано!" : title}
      className={`group/copy inline-flex items-center gap-1 rounded-[5px] transition ${
        copied
          ? "text-[#34D399]"
          : "text-[#8A8F98] hover:bg-white/[0.06] hover:text-[#ECEEF2]"
      } ${iconOnly ? "p-1" : "px-1.5 py-0.5"} ${className}`}
    >
      {!iconOnly && <span className="font-mono-num">{label ?? value}</span>}
      {copied ? (
        <Check className="h-3 w-3 shrink-0 text-[#10D683]" />
      ) : (
        <Copy className="h-3 w-3 shrink-0 opacity-60 transition group-hover/copy:opacity-100" />
      )}
    </button>
  );
}
