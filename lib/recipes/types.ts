export type Ingredient = {
  id: string;
  name: string;
  /** Quantity for ONE serving. `null` when the ingredient has no number. */
  amount: number | null;
  /** Upper end of a range ("2–3 cloves"), also for one serving. */
  amountMax: number | null;
  unit: string;
  /** A wording that never scales: "to taste", "as needed". */
  qualifier: string;
  /** Detailed view only. */
  prep: string;
  substitute: string;
};

export type Step = {
  id: string;
  /** The short instruction. Both views show it. */
  text: string;
  /** Extra guidance, detailed view only. */
  detail: string;
};

export type Recipe = {
  id: string;
  title: string;
  /** The serving count the recipe was written for. */
  servings: number;
  ingredients: Ingredient[];
  steps: Step[];
  notes: string;
  tags: string[];
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
};

/** What the editor sends: ingredients as typed, parsed on the server. */
export type RecipeDraft = {
  title: string;
  servings: number;
  ingredients: { id: string; line: string; prep: string; substitute: string }[];
  steps: Step[];
  notes: string;
  tags: string[];
};

export const LIMITS = {
  title: 120,
  line: 200,
  short: 500,
  long: 2000,
  notes: 4000,
  rows: 100,
  tags: 12,
  tag: 30,
  recipes: 1000,
  servings: 100,
} as const;
