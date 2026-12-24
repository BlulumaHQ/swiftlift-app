import { useSyncExternalStore } from "react";

/**
 * What the visitor picked in "What do you need?" / "Build Your Price".
 * The picker presets the builder, and the intake form sends the pick along with the lead.
 */
export type VersionKey = "preview-access" | "launch-ready";
export interface Quote {
  version: VersionKey;
  /** English one-liner for the lead record, e.g. "Growth Facelift, 2 extra pages, SEO setup · US$796 one-time · Care Plan US$135/yr" */
  summary: string;
  oneTime: number;
}

let quote: Quote | null = null;
let wanted: { version: VersionKey; n: number } | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

export const setQuote = (q: Quote) => { quote = q; emit(); };
export const requestVersion = (version: VersionKey) => { wanted = { version, n: (wanted?.n ?? 0) + 1 }; emit(); };
export const useQuote = () => useSyncExternalStore(subscribe, () => quote, () => null);
export const useWantedVersion = () => useSyncExternalStore(subscribe, () => wanted, () => null);
