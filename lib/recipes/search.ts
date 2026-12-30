import { validate } from "../graph/validate.ts";
import type { Recipe } from "./types.ts";

/** The slice of a recipe the index needs. */
export type RecipeSummary = Pick<Recipe, "id" | "title" | "tags" | "favorite"> & {
  ingredients: string[];
  /** "" when finished. */
  status: "" | "Draft" | "Text only";
};

export const summarize = (r: Recipe): RecipeSummary => ({
  id: r.id,
  title: r.title,
  tags: r.tags,
  favorite: r.favorite,
  ingredients: r.graph
    ? [...new Set(r.graph.nodes.flatMap((n) => (n.kind === "ingredient" ? [n.name] : [])))]
    : (r.original?.ingredients.map((i) => i.name) ?? []),
  status: !r.graph ? "Text only" : !r.graph.nodes.length || validate(r.graph).length ? "Draft" : "",
});

/** Each tag once, case-insensitively, in alphabetical order. */
export function allTags(recipes: { tags: string[] }[]) {
  return [...new Map(recipes.flatMap((r) => r.tags).map((t) => [t.toLowerCase(), t])).values()].sort(
    (a, b) => a.localeCompare(b),
  );
}

/** Case- and accent-insensitive form used for matching. */
export const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function filterRecipes(
  recipes: RecipeSummary[],
  { query, favorites, tag }: { query: string; favorites: boolean; tag: string | null },
) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const wanted = tag?.toLowerCase();
  return recipes.filter((r) => {
    if (favorites && !r.favorite) return false;
    if (wanted && !r.tags.some((t) => t.toLowerCase() === wanted)) return false;
    const haystack = fold([r.title, ...r.ingredients, ...r.tags].join("\n"));
    return words.every((w) => haystack.includes(w));
  });
}

/** Alphabetical groups for the index. Non-letters file under "#". */
export function groupByInitial(recipes: RecipeSummary[]) {
  const groups = new Map<string, RecipeSummary[]>();
  for (const r of recipes.toSorted((a, b) => a.title.localeCompare(b.title, "en", { sensitivity: "base" }))) {
    const first = fold(r.title).charAt(0).toUpperCase();
    const key = /\p{L}/u.test(first) ? first : "#";
    const group = groups.get(key);
    if (group) group.push(r);
    else groups.set(key, [r]);
  }
  return [...groups];
}

/**
 * "What have I got?": recipes using any of the chosen ingredients, those using the
 * most of them first, then those needing the least besides.
 */
export function matchIngredients(recipes: RecipeSummary[], have: string[]) {
  const wanted = new Set(have.map(fold));
  if (!wanted.size) return [];
  return recipes
    .map((recipe) => {
      const used = recipe.ingredients.filter((i) => wanted.has(fold(i)));
      return { recipe, used, missing: recipe.ingredients.filter((i) => !wanted.has(fold(i))) };
    })
    .filter((m) => m.used.length)
    .sort((a, b) => b.used.length - a.used.length || a.missing.length - b.missing.length || a.recipe.title.localeCompare(b.recipe.title));
}

/** A tag keeps one divider colour everywhere it appears. */
export const toneOf = (tag: string) => [...fold(tag)].reduce((sum, c) => sum + c.codePointAt(0)!, 0) % 6;

/** A shuffled copy. `random` returns [0, 1). */
export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
