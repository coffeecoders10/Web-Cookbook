import type { ActionNode, Edge, Graph, GraphNode, PrepNode } from "./types.ts";

export type Index = {
  byId: Map<string, GraphNode>;
  into: Map<string, Edge[]>;
  from: Map<string, Edge[]>;
};

export function indexGraph(graph: Graph): Index {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const into = new Map<string, Edge[]>();
  const from = new Map<string, Edge[]>();
  const push = (map: Map<string, Edge[]>, key: string, edge: Edge) => {
    const found = map.get(key);
    if (found) found.push(edge);
    else map.set(key, [edge]);
  };
  for (const edge of graph.edges) {
    if (!byId.has(edge.from) || !byId.has(edge.to)) continue;
    push(into, edge.to, edge);
    push(from, edge.from, edge);
  }
  return { byId, into, from };
}

/** Is `target` downstream of (or equal to) `start`? */
export function reaches(index: Index, start: string, target: string): boolean {
  const stack = [start];
  const seen = new Set<string>();
  while (stack.length) {
    const id = stack.pop()!;
    if (id === target) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const e of index.from.get(id) ?? []) stack.push(e.to);
  }
  return false;
}

/** Ids of nodes that sit on a cycle. */
export function cyclicNodes(graph: Graph, index = indexGraph(graph)): string[] {
  return graph.nodes
    .filter((n) => (index.from.get(n.id) ?? []).some((e) => reaches(index, e.to, n.id)))
    .map((n) => n.id);
}

/**
 * The finished dish: the preparation marked as such, otherwise the only
 * preparation that nothing else uses.
 */
export function finalPrep(graph: Graph, index = indexGraph(graph)): PrepNode | null {
  const preps = graph.nodes.filter((n): n is PrepNode => n.kind === "prep");
  const marked = preps.find((p) => p.final);
  if (marked) return marked;
  const sinks = preps.filter((p) => !index.from.get(p.id)?.length && index.into.get(p.id)?.length);
  return sinks.length === 1 ? sinks[0] : null;
}

/** The action that produces a preparation. */
export const producer = (index: Index, prepId: string): ActionNode | null => {
  const edge = index.into.get(prepId)?.[0];
  const node = edge && index.byId.get(edge.from);
  return node?.kind === "action" ? node : null;
};

/** The actions that must finish before this one can start. */
function before(index: Index, actionId: string): string[] {
  return (index.into.get(actionId) ?? []).flatMap((e) => producer(index, e.from)?.id ?? []);
}

/**
 * A deterministic order to cook in. By default each branch is finished before the
 * next begins (depth first from the dish); `graph.order` overrides that choice
 * wherever dependencies allow. Actions caught in a cycle are left out.
 */
export function schedule(graph: Graph, index = indexGraph(graph)): ActionNode[] {
  const actions = graph.nodes.filter((n): n is ActionNode => n.kind === "action");
  const rank = new Map<string, number>();
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    before(index, id).forEach(visit);
    rank.set(id, rank.size);
  };

  const dish = finalPrep(graph, index);
  const last = dish && producer(index, dish.id);
  // Everything that feeds the dish first, then side branches in the order they were made.
  if (last) visit(last.id);
  actions.forEach((a) => visit(a.id));

  const preferred = new Map(graph.order.map((id, i) => [id, i]));
  const key = (id: string) => preferred.get(id) ?? preferred.size + rank.get(id)!;

  const done = new Set<string>();
  const result: ActionNode[] = [];
  let waiting = actions.toSorted((a, b) => key(a.id) - key(b.id));
  while (waiting.length) {
    const next = waiting.find((a) => before(index, a.id).every((id) => done.has(id)));
    if (!next) break;
    done.add(next.id);
    result.push(next);
    waiting = waiting.filter((a) => a !== next);
  }
  return result;
}

/** Move one action earlier or later, or `null` if its inputs do not allow it. */
export function reorder(graph: Graph, actionId: string, step: -1 | 1): string[] | null {
  const index = indexGraph(graph);
  const ids = schedule(graph, index).map((a) => a.id);
  const at = ids.indexOf(actionId);
  const other = at + step;
  if (at < 0 || other < 0 || other >= ids.length) return null;
  const [first, second] = step < 0 ? [ids[other], actionId] : [actionId, ids[other]];
  if (before(index, second).includes(first)) return null;
  const next = [...ids];
  [next[at], next[other]] = [next[other], next[at]];
  return next;
}

/**
 * The same recipe without its in-between preparations: an action leads straight
 * to whatever used its result. The finished dish stays. For display only.
 */
export function simplify(graph: Graph): Graph {
  const index = indexGraph(graph);
  const dish = finalPrep(graph, index);
  const hidden = new Set(graph.nodes.filter((n) => n.kind === "prep" && n.id !== dish?.id).map((n) => n.id));
  const edges = graph.edges.flatMap((e) => {
    if (hidden.has(e.from)) return [];
    if (!hidden.has(e.to)) return [e];
    return (index.from.get(e.to) ?? []).map((next) => ({ ...next, id: `${e.id}>${next.id}`, from: e.from, portion: null, part: null }));
  });
  return { ...graph, nodes: graph.nodes.filter((n) => !hidden.has(n.id)), edges };
}
