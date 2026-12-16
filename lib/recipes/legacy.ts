import { makeIngredient } from "../graph/ops.ts";
import { emptyGraph, type Graph } from "../graph/types.ts";
import { INGREDIENTS } from "../library/ingredients.ts";
import type { Recipe } from "./types.ts";

/**
 * A starting graph for a recipe written as text. Ingredients carry over; steps are
 * free text that cannot be turned into actions reliably, so the cook rebuilds
 * them with the original beside the canvas.
 */
export function starterGraph(recipe: Recipe): Graph {
  const known = new Map(INGREDIENTS.flatMap((i) => [i.name, ...i.aliases].map((n) => [n.toLowerCase(), i] as const)));
  const total = (perServing: number) => Number((perServing * recipe.servings).toFixed(3));
  return {
    ...emptyGraph(),
    nodes: (recipe.original?.ingredients ?? []).map((i) => ({
      ...makeIngredient(i.name.slice(0, 80), known.get(i.name.toLowerCase())?.id),
      quantity: { amount: i.amount === null ? null : total(i.amount), unit: i.unit, qualifier: i.qualifier },
      prep: i.prep,
      note: [i.amountMax === null ? "" : `Up to ${total(i.amountMax)}`, i.substitute && `Instead: ${i.substitute}`]
        .filter(Boolean)
        .join(". "),
    })),
  };
}
