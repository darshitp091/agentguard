"use client";

import { useEffect } from "react";
import Lenis from "lenis";

export function PublicSmoothScroll() {
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let lenis: Lenis | undefined;

    function updateMotion() {
      lenis?.destroy();
      lenis = preference.matches ? undefined : new Lenis({ autoRaf: true });
    }

    updateMotion();
    preference.addEventListener("change", updateMotion);
    return () => {
      preference.removeEventListener("change", updateMotion);
      lenis?.destroy();
    };
  }, []);

  return null;
}
