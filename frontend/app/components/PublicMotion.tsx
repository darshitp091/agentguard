"use client";

import { animate, motion, useInView, useReducedMotion, type HTMLMotionProps } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";

export function RevealSection({ className = "", children, ...props }: HTMLMotionProps<"section">) {
  const reducedMotion = useReducedMotion();
  return (
    <motion.section
      {...props}
      className={`scroll-reveal ${className}`}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: reducedMotion ? 0 : 0.45, ease: "easeOut" }}
    >
      {children}
    </motion.section>
  );
}

export function AuthEntrance({ className, children }: { className: string; children: ReactNode }) {
  const reducedMotion = useReducedMotion();
  return (
    <motion.div
      className={`auth-entrance ${className}`}
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.3, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}

export function FlowConnector({ className }: { className: string }) {
  const reducedMotion = useReducedMotion();
  return (
    <span className={`public-flow-connector ${className}`} aria-hidden="true">
      <motion.span
        className="public-flow-spark"
        initial={false}
        whileInView={reducedMotion === false ? { x: ["-100%", "220%"], opacity: [0, 1, 0] } : undefined}
        viewport={{ once: true, amount: 0.5 }}
        transition={{ duration: 2, ease: "easeInOut", repeat: 1 }}
      />
    </span>
  );
}

export function CountUp({ value, decimals = 0, prefix = "" }: { value: number; decimals?: number; prefix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reducedMotion = useReducedMotion();
  const [current, setCurrent] = useState(value);
  const format = (number: number) => prefix + number.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  useEffect(() => {
    if (!inView || reducedMotion) return;
    const controls = animate(0, value, { duration: 1.2, ease: "easeOut", onUpdate: setCurrent });
    return () => controls.stop();
  }, [inView, reducedMotion, value]);

  return <span ref={ref}><span className="sr-only">{format(value)}</span><span aria-hidden="true">{format(current)}</span></span>;
}
