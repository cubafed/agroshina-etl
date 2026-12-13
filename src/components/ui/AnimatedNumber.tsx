import { useEffect, useRef } from "react";
import { useMotionValue, useMotionValueEvent, useReducedMotion, useSpring } from "framer-motion";
import { SPRINGS } from "@/lib/motion";

interface AnimatedNumberProps {
  value: number;
  contextKey?: string;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  format?: (n: number) => string;
  className?: string;
}

const defaultFormat = (n: number, decimals: number) =>
  new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(n);

export function AnimatedNumber({
  value,
  contextKey,
  decimals = 0,
  suffix = "",
  prefix = "",
  format,
  className = "",
}: AnimatedNumberProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const prevKeyRef = useRef(contextKey);

  const mv = useMotionValue(value);
  const spring = useSpring(mv, SPRINGS.number);

  const renderText = (num: number) => {
    const rounded = decimals === 0 ? Math.round(num) : Number(num.toFixed(decimals));
    const formatted = format ? format(rounded) : defaultFormat(rounded, decimals);
    return `${prefix}${formatted}${suffix}`;
  };

  useEffect(() => {
    if (reduced) {
      mv.jump(value);
      if (ref.current) ref.current.textContent = renderText(value);
      return;
    }
    if (prevKeyRef.current !== contextKey) {
      prevKeyRef.current = contextKey;
      const startFrom = value * 0.88;
      mv.jump(startFrom);
      spring.jump(startFrom);
    }
    mv.set(value);
  }, [value, contextKey, reduced]);

  useMotionValueEvent(spring, "change", (latest) => {
    if (ref.current) {
      ref.current.textContent = renderText(latest);
    }
  });

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {renderText(value)}
    </span>
  );
}
