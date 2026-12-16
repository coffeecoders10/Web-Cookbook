import dagre from "@dagrejs/dagre";
import type { Graph, GraphNode } from "./types.ts";

/** Where nodes sit on screen. Purely presentational: the recipe never reads it. */

export type Point = { x: number; y: number };
export type Positions = Record<string, Point>;

export const NODE_SIZE: Record<GraphNode["kind"], { width: number; height: number }> = {
  ingredient: { width: 176, height: 60 },
  action: { width: 148, height: 48 },
  prep: { width: 188, height: 68 },
};

export function autoLayout(graph: Graph): Positions {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: "TB", nodesep: 28, ranksep: 48 });
  g.setDefaultEdgeLabel(() => ({}));
  for (const node of graph.nodes) g.setNode(node.id, { ...NODE_SIZE[node.kind] });
  for (const edge of graph.edges) g.setEdge(edge.from, edge.to);
  dagre.layout(g);
  return Object.fromEntries(
    graph.nodes.map((n) => {
      const { x, y } = g.node(n.id);
      return [n.id, { x: Math.round(x! - NODE_SIZE[n.kind].width / 2), y: Math.round(y! - NODE_SIZE[n.kind].height / 2) }];
    }),
  );
}

/** Keep what the cook arranged; place only what is new, beside its neighbours. */
export function placeNew(graph: Graph, positions: Positions): Positions {
  const missing = graph.nodes.filter((n) => !positions[n.id]);
  if (!missing.length) return positions;
  const auto = autoLayout(graph);
  const next = { ...positions };
  for (const node of missing) {
    const neighbour = graph.edges
      .flatMap((e) => (e.to === node.id ? [e.from] : e.from === node.id ? [e.to] : []))
      .find((id) => next[id]);
    const at = auto[node.id];
    let point = neighbour
      ? { x: next[neighbour].x + at.x - auto[neighbour].x, y: next[neighbour].y + at.y - auto[neighbour].y }
      : at;
    while (Object.values(next).some((p) => Math.abs(p.x - point.x) < 180 && Math.abs(p.y - point.y) < 60)) {
      point = { x: point.x + 200, y: point.y };
    }
    next[node.id] = point;
  }
  return next;
}
