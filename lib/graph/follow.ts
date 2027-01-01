/** Cooking order as cards: everything that can be worked on at the same time shares one. */
import { autoLayout, NODE_SIZE, type Positions } from "./layout.ts";
import { indexGraph, producer, schedule } from "./traverse.ts";
import type { ActionNode, Graph } from "./types.ts";
import { isPrepWork } from "./form.ts";

export type Stage = { ready: boolean; steps: ActionNode[] };

/**
 * All the prep work first, as "get ready". Then the cook cards in their
 * hierarchy: a card is not started until every card it takes in is finished.
 * Cards that do not depend on each other run side by side, a step at a time.
 */
export function stages(graph: Graph): Stage[] {
  const index = indexGraph(graph);
  const level = new Map<string, number>();
  const needs = (step: ActionNode) => (index.into.get(step.id) ?? []).flatMap((e) => producer(index, e.from)?.id ?? []);

  const prep: ActionNode[] = [];
  const cooking: ActionNode[] = [];
  // Scheduled order puts every step after the ones it needs.
  for (const step of schedule(graph, index)) {
    if (!index.into.get(step.id)?.length) continue;
    // Chopping something already cooked has to wait for it.
    if (isPrepWork(index, step) && needs(step).every((id) => level.get(id) === 0)) {
      level.set(step.id, 0);
      prep.push(step);
    } else cooking.push(step);
  }

  // Which cards each card takes in.
  const card = new Map(cooking.map((s) => [s.id, s.section ?? ""]));
  const uses = new Map<string, Set<string>>();
  for (const step of cooking) {
    const own = card.get(step.id)!;
    const used = uses.get(own) ?? new Set<string>();
    uses.set(own, used);
    for (const id of needs(step)) {
      const other = card.get(id);
      if (other !== undefined && other !== own) used.add(other);
    }
  }
  /** What a step really needs, and everything on the cards its card takes in. */
  const waits = (step: ActionNode) => [
    ...needs(step),
    ...cooking.filter((s) => uses.get(card.get(step.id)!)!.has(card.get(s.id)!)).map((s) => s.id),
  ];

  const cards: ActionNode[][] = [];
  let waiting = cooking;
  while (waiting.length) {
    // Cards drawn in the diagram can take from each other; then only true needs count.
    const strict = waiting.find((s) => waits(s).every((id) => level.has(id)));
    const next = strict ?? waiting.find((s) => needs(s).every((id) => level.has(id)))!;
    const at = 1 + Math.max(0, ...(strict ? waits(next) : needs(next)).map((id) => level.get(id)!));
    level.set(next.id, at);
    (cards[at - 1] ??= []).push(next);
    waiting = waiting.filter((s) => s !== next);
  }
  return [
    ...(prep.length ? [{ ready: true, steps: prep }] : []),
    // A card that fell back to true needs can leave a gap in the numbering.
    ...cards.filter(Boolean).map((steps) => ({ ready: false, steps })),
  ];
}

const GAP = 24;

/**
 * The part of the graph one card works on: its steps, what goes into them and
 * what comes out. Pieces that do not touch are set side by side, two across, so
 * a card of many small jobs does not become one very wide strip.
 */
export function cardDiagram(graph: Graph, steps: ActionNode[]): { positions: Positions; width: number; height: number } {
  const index = indexGraph(graph);
  const pieces: Set<string>[] = [];
  for (const step of steps) {
    const ids = new Set([
      step.id,
      ...(index.into.get(step.id) ?? []).map((e) => e.from),
      ...(index.from.get(step.id) ?? []).map((e) => e.to),
    ]);
    // Steps that share anything are drawn as one.
    for (let i = pieces.length - 1; i >= 0; i--) {
      if ([...ids].some((id) => pieces[i].has(id))) pieces.splice(i, 1)[0].forEach((id) => ids.add(id));
    }
    pieces.push(ids);
  }

  const positions: Positions = {};
  let width = 0;
  let top = 0;
  let left = 0;
  let row = 0;
  pieces.forEach((ids, i) => {
    if (i && i % 2 === 0) {
      top += row + GAP;
      left = row = 0;
    }
    const nodes = graph.nodes.filter((n) => ids.has(n.id));
    const placed = autoLayout({ nodes, edges: graph.edges.filter((e) => ids.has(e.from) && ids.has(e.to)), order: [] });
    const minX = Math.min(...nodes.map((n) => placed[n.id].x));
    const minY = Math.min(...nodes.map((n) => placed[n.id].y));
    let right = 0;
    for (const node of nodes) {
      const x = placed[node.id].x - minX;
      const y = placed[node.id].y - minY;
      positions[node.id] = { x: left + x, y: top + y };
      right = Math.max(right, x + NODE_SIZE[node.kind].width);
      row = Math.max(row, y + NODE_SIZE[node.kind].height);
    }
    left += right + GAP;
    width = Math.max(width, left - GAP);
  });
  return { positions, width, height: top + row };
}

/** What to grey out: everything whose steps on this card are all ticked. */
export function finishedNodes(graph: Graph, steps: ActionNode[], ticked: Set<string>): string[] {
  const index = indexGraph(graph);
  const open = new Map<string, boolean>();
  for (const step of steps) {
    for (const id of [
      step.id,
      ...(index.into.get(step.id) ?? []).map((e) => e.from),
      ...(index.from.get(step.id) ?? []).map((e) => e.to),
    ]) open.set(id, (open.get(id) ?? false) || !ticked.has(step.id));
  }
  return [...open].filter(([, waiting]) => !waiting).map(([id]) => id);
}
