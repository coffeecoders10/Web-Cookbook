import type { Positions } from "../graph/layout.ts";
import type { Graph } from "../graph/types.ts";

/** A recipe written before the graph builder: kept, readable, convertible. */
export type Ingredient = {
  id: string;
  name: string;
  /** Quantity for ONE serving. `null` when the ingredient has no number. */
  amount: number | null;
  amountMax: number | null;
  unit: string;
  qualifier: string;
  prep: string;
  substitute: string;
};
export type Step = { id: string; text: string; detail: string };
export type Original = { ingredients: Ingredient[]; steps: Step[] };

export type Recipe = {
  id: string;
  title: string;
  /** The serving count the quantities are written for. */
  servings: number;
  notes: string;
  tags: string[];
  /** Whether the viewer has favorited it. */
  favorite: boolean;
  /** Whether the viewer added it, and so may edit or delete it. */
  mine: boolean;
  createdAt: string;
  updatedAt: string;
  /** The recipe itself. `null` only for recipes not yet rebuilt as a graph. */
  graph: Graph | null;
  positions: Positions;
  /** Text of a pre-graph recipe. Never overwritten. */
  original: Original | null;
};

/** What the builder saves. */
export type RecipeDraft = {
  title: string;
  servings: number;
  notes: string;
  tags: string[];
  graph: Graph;
  positions: Positions;
};

export const LIMITS = {
  title: 120,
  line: 200,
  short: 500,
  long: 2000,
  notes: 4000,
  tags: 12,
  tag: 30,
  recipes: 1000,
  servings: 100,
} as const;
