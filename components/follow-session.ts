import { useMemo, useSyncExternalStore } from "react";

/**
 * Where one cook has got to. It lives in this browser tab only: a reload keeps
 * it, closing the tab forgets it, and nothing is sent anywhere.
 */
export type Session = { on: boolean; ticks: string[]; card: number; servings?: number };

const BLANK: Session = { on: false, ticks: [], card: 0 };
const listeners = new Set<() => void>();
/** Keeps the session working where the browser refuses storage. */
const memory = new Map<string, string>();

const read = (key: string) => {
  try {
    return sessionStorage.getItem(key) ?? memory.get(key) ?? "";
  } catch {
    return memory.get(key) ?? "";
  }
};

const subscribe = (changed: () => void) => {
  listeners.add(changed);
  return () => listeners.delete(changed);
};

export function useSession(recipeId: string) {
  const key = `follow:${recipeId}`;
  const raw = useSyncExternalStore(subscribe, () => read(key), () => "");
  const session = useMemo<Session>(() => {
    try {
      return { ...BLANK, ...JSON.parse(raw || "{}") };
    } catch {
      return BLANK;
    }
  }, [raw]);

  const update = (change: Partial<Session>) => {
    const next = JSON.stringify({ ...session, ...change });
    memory.set(key, next);
    try {
      sessionStorage.setItem(key, next);
    } catch {
      // Private browsing can refuse; memory still has it.
    }
    listeners.forEach((changed) => changed());
  };

  return [session, update] as const;
}
