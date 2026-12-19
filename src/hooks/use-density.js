"use client";

import { useSyncExternalStore } from "react";

// Table density (DESIGN.md 2.3): compact 36px, balanced 44px,
// spacious 52px, balanced default, persisted. One hook, shared by
// every table in phase-4, so the choice is made once.
//
// localStorage is an external store, so it is read through
// useSyncExternalStore instead of an effect: the server snapshot is
// the balanced default, and the client snapshot takes over on
// hydration with no cascading render.
const DENSITIES = { compact: "h-9", balanced: "h-11", spacious: "h-13" };
const KEY = "ll-density";

const listeners = new Set();
// Set only when the localStorage write fails, so the choice still
// holds for the session instead of snapping back to balanced.
let memory = null;

function read() {
  if (memory) return memory;
  try {
    const saved = window.localStorage.getItem(KEY);
    return saved && DENSITIES[saved] ? saved : "balanced";
  } catch {
    // storage unavailable: balanced stays the default
    return "balanced";
  }
}

function subscribe(onChange) {
  listeners.add(onChange);
  // Another tab changing the choice should move this one too.
  const onStorage = () => {
    memory = null;
    onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

function setDensity(next) {
  try {
    window.localStorage.setItem(KEY, next);
    memory = null;
  } catch {
    memory = next;
  }
  listeners.forEach((notify) => notify());
}

export function useDensity() {
  const density = useSyncExternalStore(subscribe, read, () => "balanced");
  return { density, setDensity, rowClass: DENSITIES[density], densities: Object.keys(DENSITIES) };
}
