/** The canonical recipe: a directed graph of ingredients, actions and preparations. No UI types here. */

export type Quantity = { amount: number | null; unit: string; qualifier: string };

export type IngredientNode = {
  id: string;
  kind: "ingredient";
  /** Library id, "" for a custom ingredient. */
  ref: string;
  name: string;
  /** The TOTAL quantity in the recipe. What one action uses is on the edge. */
  quantity: Quantity;
  prep: string;
  note: string;
};

export type RatioBasis = "weight" | "volume" | "count";

export type ActionNode = {
  id: string;
  kind: "action";
  action: string;
  params: Record<string, string>;
  ratioBasis: RatioBasis;
  note: string;
  /** The part (pan or bowl) this step cooks in; "" is the main dish. Unset for prep work and diagram-made steps. */
  section?: string;
};

export type PrepNode = {
  id: string;
  kind: "prep";
  /** Empty means "name it for me". */
  name: string;
  final: boolean;
  note: string;
};

export type GraphNode = IngredientNode | ActionNode | PrepNode;

/** How much of a material one action takes. Unit "%" is a share of the whole. */
export type Portion = { amount: number; unit: string };

export type Edge = {
  id: string;
  from: string;
  to: string;
  portion: Portion | null;
  /** This input's share in the action's ratio. */
  part: number | null;
};

export type Graph = {
  nodes: GraphNode[];
  /** Array order is meaningful: it is the order inputs are read in. */
  edges: Edge[];
  /** Preferred order of actions, where dependencies allow a choice. */
  order: string[];
};

export const emptyGraph = (): Graph => ({ nodes: [], edges: [], order: [] });

export const GRAPH_LIMITS = { nodes: 250, edges: 500 } as const;
