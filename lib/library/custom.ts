import { ACTIONS } from "./actions.ts";
import { INGREDIENTS } from "./ingredients.ts";

/** Words cooks add to the libraries, shared by everyone. */

export type Kind = "ingredient" | "action";
export type Custom = { ingredients: string[]; actions: string[] };

export const CUSTOM_LIMIT = 500;

const capital = (s: string) => s.replace(/^./u, (c) => c.toUpperCase());

/** A tidy name, or null if it is not one: letters first, 2 to 40 characters. */
export function cleanName(kind: Kind, value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim().replace(/\s+/g, " ");
  const allowed = kind === "action" ? /^\p{L}[\p{L}\p{M} '-]{1,39}$/u : /^\p{L}[\p{L}\p{M}\p{N} '&(),.%-]{1,39}$/u;
  return allowed.test(name) ? capital(name) : null;
}

/** What a recipe stores for an action. `actionDef` can turn it back into the name. */
export const actionId = (name: string) => name.trim().toLowerCase().replace(/[\s-]+/g, "-");

/** Whether the built-in library or the shared one already has this word. */
export function isKnown(kind: Kind, name: string, custom: Custom): boolean {
  if (kind === "action") {
    const id = actionId(name);
    return ACTIONS.some((a) => a.id === id) || custom.actions.some((a) => actionId(a) === id);
  }
  const wanted = name.trim().toLowerCase();
  return (
    INGREDIENTS.some((i) => i.name.toLowerCase() === wanted || i.aliases.some((a) => a.toLowerCase() === wanted))
    || custom.ingredients.some((i) => i.toLowerCase() === wanted)
  );
}
