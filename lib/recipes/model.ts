import { parseLine } from "./quantity";
import { LIMITS, type Ingredient, type Recipe, type RecipeDraft, type Step } from "./types";

/** Turning untrusted data (form input, stored JSON) into typed recipes. */

type Loose = Record<string, unknown>;

const isObject = (v: unknown): v is Loose => typeof v === "object" && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const positive = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);

export const clampServings = (v: unknown) =>
  Math.min(LIMITS.servings, Math.max(1, Math.round(Number(v)) || 1));

function cleanTags(v: unknown): string[] {
  const seen = new Map<string, string>();
  for (const raw of list(v)) {
    const tag = text(raw, LIMITS.tag).replace(/\s+/g, " ");
    if (tag && !seen.has(tag.toLowerCase())) seen.set(tag.toLowerCase(), tag);
  }
  return [...seen.values()].slice(0, LIMITS.tags);
}

function toStep(v: unknown, index: number): Step | null {
  if (!isObject(v)) return null;
  let short = text(v.text, LIMITS.short);
  let detail = text(v.detail, LIMITS.long);
  // Only a detail written: it is the instruction.
  if (!short) [short, detail] = [detail.slice(0, LIMITS.short), ""];
  return short ? { id: text(v.id, 64) || `s${index}`, text: short, detail } : null;
}

/** Read one stored recipe. Returns null if it is not recognisably a recipe. */
export function toRecipe(v: unknown): Recipe | null {
  if (!isObject(v)) return null;
  const id = text(v.id, 64);
  const title = text(v.title, LIMITS.title);
  if (!id || !title) return null;
  return {
    id,
    title,
    servings: clampServings(v.servings),
    ingredients: list(v.ingredients).flatMap((raw, i): Ingredient[] => {
      if (!isObject(raw)) return [];
      const name = text(raw.name, LIMITS.line);
      if (!name) return [];
      return [{
        id: text(raw.id, 64) || `i${i}`,
        name,
        amount: positive(raw.amount),
        amountMax: positive(raw.amountMax),
        unit: text(raw.unit, 20),
        qualifier: text(raw.qualifier, 40),
        prep: text(raw.prep, LIMITS.short),
        substitute: text(raw.substitute, LIMITS.short),
      }];
    }),
    steps: list(v.steps).flatMap((s, i) => toStep(s, i) ?? []),
    notes: text(v.notes, LIMITS.notes),
    tags: cleanTags(v.tags),
    favorite: v.favorite === true,
    createdAt: text(v.createdAt, 40),
    updatedAt: text(v.updatedAt, 40),
  };
}

export type RecipeContent = Pick<Recipe, "title" | "servings" | "ingredients" | "steps" | "notes" | "tags">;

/** Validate what the editor submitted and convert quantities to one serving. */
export function fromDraft(draft: unknown): { content: RecipeContent } | { error: string } {
  if (!isObject(draft)) return { error: "That recipe could not be read. Reload and try again." };
  const d = draft as Partial<Record<keyof RecipeDraft, unknown>>;
  const title = text(d.title, LIMITS.title);
  if (!title) return { error: "Give the recipe a name." };
  const rows = list(d.ingredients);
  const steps = list(d.steps);
  if (rows.length > LIMITS.rows || steps.length > LIMITS.rows) {
    return { error: `A recipe can have up to ${LIMITS.rows} ingredients and ${LIMITS.rows} steps.` };
  }
  const servings = clampServings(d.servings);

  const ingredients = rows.flatMap((raw, i): Ingredient[] => {
    if (!isObject(raw)) return [];
    const parsed = parseLine(text(raw.line, LIMITS.line));
    if (!parsed.name) return [];
    return [{
      id: text(raw.id, 64) || `i${i}`,
      name: parsed.name,
      amount: parsed.amount === null ? null : parsed.amount / servings,
      amountMax: parsed.amountMax === null ? null : parsed.amountMax / servings,
      unit: parsed.unit,
      qualifier: parsed.qualifier,
      prep: text(raw.prep, LIMITS.short),
      substitute: text(raw.substitute, LIMITS.short),
    }];
  });

  return {
    content: {
      title,
      servings,
      ingredients,
      steps: steps.flatMap((s, i) => toStep(s, i) ?? []),
      notes: text(d.notes, LIMITS.notes),
      tags: cleanTags(d.tags),
    },
  };
}
