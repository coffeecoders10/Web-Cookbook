import type { Positions } from "../graph/layout.ts";
import { toGraph } from "../graph/parse.ts";
import { GRAPH_LIMITS } from "../graph/types.ts";
import { LIMITS, type Ingredient, type Recipe, type RecipeDraft, type Step } from "./types.ts";

/** Turning untrusted data (client submissions, stored JSON) into typed recipes. */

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

function toPositions(v: unknown): Positions {
  if (!isObject(v)) return {};
  return Object.fromEntries(
    Object.entries(v).slice(0, GRAPH_LIMITS.nodes).flatMap(([id, p]) =>
      isObject(p) && Number.isFinite(p.x) && Number.isFinite(p.y)
        ? [[id, { x: p.x as number, y: p.y as number }] as const]
        : [],
    ),
  );
}

const toIngredient = (raw: unknown, i: number): Ingredient[] => {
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
};

const toStep = (v: unknown, i: number): Step[] => {
  if (!isObject(v)) return [];
  const short = text(v.text, LIMITS.short);
  return short ? [{ id: text(v.id, 64) || `s${i}`, text: short, detail: text(v.detail, LIMITS.long) }] : [];
};

/**
 * Read one stored recipe, as seen by `viewerId` (null for a visitor).
 * Returns null if it is not recognisably a recipe.
 */
export function toRecipe(v: unknown, viewerId: string | null = null): Recipe | null {
  if (!isObject(v)) return null;
  const id = text(v.id, 64);
  const title = text(v.title, LIMITS.title);
  if (!id || !title) return null;
  const original = {
    ingredients: list(v.ingredients).flatMap(toIngredient),
    steps: list(v.steps).flatMap(toStep),
  };
  return {
    id,
    title,
    servings: clampServings(v.servings),
    notes: text(v.notes, LIMITS.notes),
    tags: cleanTags(v.tags),
    favorite: viewerId !== null && list(v.favoritedBy).includes(viewerId),
    mine: viewerId !== null && v.ownerId === viewerId,
    createdAt: text(v.createdAt, 40),
    updatedAt: text(v.updatedAt, 40),
    graph: isObject(v.graph) ? toGraph(v.graph) : null,
    positions: toPositions(v.positions),
    original: original.ingredients.length || original.steps.length ? original : null,
  };
}

/** Validate what the builder submitted. Incomplete graphs are fine: they are drafts. */
export function fromDraft(draft: unknown): { content: RecipeDraft } | { error: string } {
  if (!isObject(draft)) return { error: "That recipe could not be read. Reload and try again." };
  const title = text(draft.title, LIMITS.title);
  if (!title) return { error: "Give the recipe a name." };
  const raw = isObject(draft.graph) ? draft.graph : {};
  if (list(raw.nodes).length > GRAPH_LIMITS.nodes || list(raw.edges).length > GRAPH_LIMITS.edges) {
    return { error: "This recipe is too large to save. Split it into two recipes." };
  }
  return {
    content: {
      title,
      servings: clampServings(draft.servings),
      notes: text(draft.notes, LIMITS.notes),
      tags: cleanTags(draft.tags),
      graph: toGraph(raw),
      positions: toPositions(draft.positions),
    },
  };
}
