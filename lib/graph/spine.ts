import { NODE_SIZE, type Positions } from "./layout.ts";
import { indexGraph, producer, schedule, simplify } from "./traverse.ts";
import type { Graph } from "./types.ts";

/**
 * The reading layout: a recipe top to bottom in cooking order. Each action sits
 * in a column with its result below and its ingredients stacked beside it.
 * A branch that has to wait for another gets a column of its own.
 */

/** 1 brief (no in-between results), 2 normal, 3 full. */
export type Level = 1 | 2 | 3;
export type Side = "left" | "right";
export type Spine = {
  graph: Graph;
  positions: Positions;
  /** Which side of its action an ingredient stands on. */
  sides: Record<string, Side>;
  width: number;
  height: number;
};

/**
 * Push the columns apart to fill `target` pixels. Boxes only move away from each
 * other, so nothing can start to overlap.
 */
export function widen(layout: Spine, target: number): Spine {
  const widest = NODE_SIZE.prep.width;
  if (target <= layout.width || layout.width <= widest) return layout;
  const stretch = Math.min(2.4, (target - widest) / (layout.width - NODE_SIZE.action.width));
  const positions: Positions = {};
  for (const node of layout.graph.nodes) {
    const half = NODE_SIZE[node.kind].width / 2;
    const { x, y } = layout.positions[node.id];
    positions[node.id] = { x: (x + half) * stretch - half, y };
  }
  const boxes = layout.graph.nodes.map((n) => ({ ...positions[n.id], ...NODE_SIZE[n.kind] }));
  const width = Math.max(...boxes.map((b) => b.x + b.width)) - Math.min(...boxes.map((b) => b.x));
  return { ...layout, positions, width };
}

/** Below this the words in the boxes are too small to take in at a glance. */
const READABLE = 0.45;

/**
 * How large to draw it in a panel: natural size at most, all on one screen if the
 * words stay readable, and never more than two screens tall.
 */
export function fitZoom(layout: { width: number; height: number }, room: { width: number; height: number }): number {
  const across = Math.min(1, room.width / layout.width);
  const oneScreen = room.height / layout.height;
  return oneScreen >= READABLE ? Math.min(across, oneScreen) : Math.min(across, 2 * oneScreen);
}

const LANE = 200;
const BESIDE = 204;
const ROW = 72;
const GAP = 24;
/** With no results between them, steps need more air to read as a column. */
const BRIEF_GAP = 40;

export function spine(full: Graph, level: Level): Spine {
  const fullIndex = indexGraph(full);
  const graph = level === 1 ? simplify(full) : full;
  const index = indexGraph(graph);
  const positions: Positions = {};
  const sides: Record<string, Side> = {};
  const centre = (id: string, lane: number, y: number) => {
    positions[id] = { x: lane * LANE - NODE_SIZE[index.byId.get(id)!.kind].width / 2, y };
  };

  // Results still waiting to be used, and the column each one holds.
  const open = new Map<string, { lane: number; uses: number }>();
  let y = 0;
  for (const { id } of schedule(full, fullIndex)) {
    if (!index.byId.has(id)) continue;
    const inputs = (index.into.get(id) ?? []).map((e) => index.byId.get(e.from)!);
    const from = inputs.flatMap((n) =>
      n.kind === "action" ? [n.id] : n.kind === "prep" ? (producer(index, n.id)?.id ?? []) : [],
    );
    const feeding = from.flatMap((a) => open.get(a) ?? []);
    const taken = new Set([...open.values()].map((o) => o.lane));
    let lane = 0;
    if (feeding.length) lane = Math.min(...feeding.map((o) => o.lane));
    else while (taken.has(lane)) lane++;
    for (const a of from) {
      const waiting = open.get(a);
      if (waiting && --waiting.uses <= 0) open.delete(a);
    }

    const fresh = inputs.filter((n) => n.kind === "ingredient" && !positions[n.id]);
    const side: Side = lane === 0 ? "left" : "right";
    const block = Math.max(NODE_SIZE.action.height, fresh.length * ROW - (ROW - NODE_SIZE.ingredient.height));
    fresh.forEach((n, i) => {
      centre(n.id, lane, y + i * ROW);
      positions[n.id].x += side === "left" ? -BESIDE : BESIDE;
      sides[n.id] = side;
    });
    centre(id, lane, y + (block - NODE_SIZE.action.height) / 2);
    y += block + (level === 1 ? BRIEF_GAP : GAP);

    const results = (index.from.get(id) ?? []).map((e) => index.byId.get(e.to)!).filter((n) => n.kind === "prep");
    for (const result of results) {
      centre(result.id, lane, y);
      y += NODE_SIZE.prep.height + GAP;
    }
    const uses = results.length
      ? results.reduce((sum, r) => sum + (index.from.get(r.id)?.length ?? 0), 0)
      : (index.from.get(id)?.length ?? 0);
    if (uses) open.set(id, { lane, uses });
  }

  // Anything not yet part of a step goes underneath.
  for (const node of graph.nodes) {
    if (positions[node.id]) continue;
    centre(node.id, 0, y);
    y += NODE_SIZE[node.kind].height + GAP;
  }

  const boxes = graph.nodes.map((n) => ({ ...positions[n.id], ...NODE_SIZE[n.kind] }));
  const width = boxes.length ? Math.max(...boxes.map((b) => b.x + b.width)) - Math.min(...boxes.map((b) => b.x)) : 0;
  const height = boxes.length ? Math.max(...boxes.map((b) => b.y + b.height)) - Math.min(...boxes.map((b) => b.y)) : 0;
  return { graph, positions, sides, width, height };
}
