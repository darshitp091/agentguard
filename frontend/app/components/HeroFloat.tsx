"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";

export function HeroFloat({ children }: { children: ReactNode }) {
  return (
    <motion.div
      className="hero-preview-stack"
      animate={{ y: [0, -5, 0] }}
      transition={{ duration: 5, ease: "easeInOut", repeat: Infinity }}
    >
      {children}
    </motion.div>
  );
}
