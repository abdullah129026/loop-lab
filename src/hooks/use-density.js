"use client";

import { useEffect, useState } from "react";

// Table density (DESIGN.md 2.3): compact 36px, balanced 44px,
// spacious 52px, balanced default, persisted. One hook, shared by
// every table in phase-4, so the choice is made once.
const DENSITIES = { compact: "h-9", balanced: "h-11", spacious: "h-13" };
const KEY = "ll-density";

export function useDensity() {
  const [density, setDensityState] = useState("balanced");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(KEY);
      if (saved && DENSITIES[saved]) setDensityState(saved);
    } catch {
      // storage unavailable: balanced stays the default
    }
  }, []);

  function setDensity(next) {
    setDensityState(next);
    try {
      window.localStorage.setItem(KEY, next);
    } catch {
      // storage unavailable: the choice just does not persist
    }
  }

  return { density, setDensity, rowClass: DENSITIES[density], densities: Object.keys(DENSITIES) };
}
