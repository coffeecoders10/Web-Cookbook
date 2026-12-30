import { indexGraph, reaches, schedule } from "./traverse.ts";
import type { ActionNode, Edge, Graph, GraphNode, IngredientNode, PrepNode } from "./types.ts";

/** Every change to a recipe. Each returns a new graph and never mutates. */

export const newId = () => Math.random().toString(36).slice(2, 10);

export const makeEdge = (from: string, to: string): Edge => ({ id: newId(), from, to, portion: null, part: null });

export const makeIngredient = (name: string, ref = ""): IngredientNode => ({
  id: newId(), kind: "ingredient", ref, name, quantity: { amount: null, unit: "", qualifier: "" }, prep: "", note: "",
});

const makeAction = (action: string): ActionNode => ({
  id: newId(), kind: "action", action, params: {}, ratioBasis: "weight", note: "",
});

const makePrep = (): PrepNode => ({ id: newId(), kind: "prep", name: "", final: false, note: "" });

export function addIngredient(graph: Graph, node: IngredientNode, intoAction?: string): Graph {
  return {
    ...graph,
    nodes: [...graph.nodes, node],
    edges: intoAction ? [...graph.edges, makeEdge(node.id, intoAction)] : graph.edges,
  };
}

/** A new action fed by `inputs`, with the preparation it produces. */
export function applyAction(graph: Graph, actionId: string, inputs: string[]) {
  const action = makeAction(actionId);
  const prep = makePrep();
  const materials = inputs.filter((id) => graph.nodes.some((n) => n.id === id && n.kind !== "action"));
  const next: Graph = {
    ...graph,
    nodes: [...graph.nodes, action, prep],
    edges: [...graph.edges, ...materials.map((id) => makeEdge(id, action.id)), makeEdge(action.id, prep.id)],
  };
  return { actionNodeId: action.id, prepId: prep.id, graph: next };
}

/** Why a connection is not allowed, or `null` if it is. */
export function connectionError(graph: Graph, from: string, to: string): string | null {
  const index = indexGraph(graph);
  const source = index.byId.get(from);
  const target = index.byId.get(to);
  if (!source || !target) return "That item is gone.";
  if (source.kind === "action" || target.kind !== "action") return "Connect an ingredient or preparation into an action.";
  if (index.from.get(from)?.some((e) => e.to === to)) return "Those are already connected.";
  if (reaches(index, to, from)) return "That would make the recipe go in a circle.";
  return null;
}

export const connect = (graph: Graph, from: string, to: string): Graph =>
  connectionError(graph, from, to) ? graph : { ...graph, edges: [...graph.edges, makeEdge(from, to)] };

export const disconnect = (graph: Graph, edgeId: string): Graph => ({
  ...graph, edges: graph.edges.filter((e) => e.id !== edgeId),
});

/** An action and the preparation it produces are removed together. */
export function removeNodes(graph: Graph, ids: Iterable<string>): Graph {
  const gone = new Set(ids);
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  for (const e of graph.edges) {
    if (byId.get(e.from)?.kind !== "action") continue;
    if (gone.has(e.from)) gone.add(e.to);
    if (gone.has(e.to)) gone.add(e.from);
  }
  return {
    nodes: graph.nodes.filter((n) => !gone.has(n.id)),
    edges: graph.edges.filter((e) => !gone.has(e.from) && !gone.has(e.to)),
    order: graph.order.filter((id) => !gone.has(id)),
  };
}

/**
 * Remove one step without stranding what came after it: whatever used its result
 * now takes the step's own inputs.
 */
export function dropStep(graph: Graph, actionId: string): Graph {
  const index = indexGraph(graph);
  const inputs = (index.into.get(actionId) ?? []).map((e) => e.from);
  const users = (index.from.get(actionId) ?? []).flatMap((e) => index.from.get(e.to) ?? []).map((e) => e.to);
  const next = users.reduce(
    (joined, user) => inputs.reduce((g, input) => connect(g, input, user), joined),
    removeNodes(graph, [actionId]),
  );
  // The remaining steps stay in the order the cook last saw them.
  return { ...next, order: schedule(graph, index).map((s) => s.id).filter((id) => id !== actionId) };
}

/** Copy ingredients as they are; copy an action with the same inputs and a fresh result. */
export function duplicate(graph: Graph, ids: string[]) {
  let next = graph;
  const created: string[] = [];
  const index = indexGraph(graph);
  const actions = new Set<string>();
  for (const id of ids) {
    const node = index.byId.get(id);
    if (node?.kind === "ingredient") {
      const copy = { ...node, id: newId() };
      next = { ...next, nodes: [...next.nodes, copy] };
      created.push(copy.id);
    } else if (node?.kind === "action") actions.add(node.id);
    else if (node) index.into.get(node.id)?.forEach((e) => actions.add(e.from));
  }
  for (const id of actions) {
    const source = index.byId.get(id) as ActionNode;
    const action = { ...source, id: newId(), params: { ...source.params } };
    const prep = makePrep();
    next = {
      ...next,
      nodes: [...next.nodes, action, prep],
      edges: [
        ...next.edges,
        ...(index.into.get(id) ?? []).map((e) => ({ ...e, id: newId(), to: action.id, portion: null })),
        makeEdge(action.id, prep.id),
      ],
    };
    created.push(action.id);
  }
  return { graph: next, created };
}

export function updateNode<T extends GraphNode>(graph: Graph, id: string, patch: Partial<T>): Graph {
  return { ...graph, nodes: graph.nodes.map((n) => (n.id === id ? ({ ...n, ...patch } as GraphNode) : n)) };
}

export const updateEdge = (graph: Graph, id: string, patch: Partial<Edge>): Graph => ({
  ...graph, edges: graph.edges.map((e) => (e.id === id ? { ...e, ...patch } : e)),
});

/** Only one preparation can be the finished dish. */
export const setFinal = (graph: Graph, id: string, final: boolean): Graph => ({
  ...graph,
  nodes: graph.nodes.map((n) => (n.kind === "prep" ? { ...n, final: final && n.id === id } : n)),
});
