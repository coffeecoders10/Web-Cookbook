import { GRAPH_LIMITS, type Edge, type Graph, type GraphNode, type RatioBasis } from "./types.ts";

/** Turning untrusted data (client submissions, stored JSON) into a typed graph. */

type Loose = Record<string, unknown>;
const isObject = (v: unknown): v is Loose => typeof v === "object" && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const number = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 1e6 ? v : null);
const positive = (v: unknown) => { const n = number(v); return n !== null && n > 0 ? n : null; };

function toNode(v: unknown): GraphNode | null {
  if (!isObject(v)) return null;
  const id = text(v.id, 64);
  const note = text(v.note, 2000);
  if (!id) return null;
  if (v.kind === "ingredient") {
    const q = isObject(v.quantity) ? v.quantity : {};
    const name = text(v.name, 80).trim();
    return name
      ? { id, kind: "ingredient", ref: text(v.ref, 80), name, note, prep: text(v.prep, 200),
          quantity: { amount: number(q.amount), unit: text(q.unit, 20), qualifier: text(q.qualifier, 40) } }
      : null;
  }
  if (v.kind === "action") {
    const params = Object.entries(isObject(v.params) ? v.params : {})
      .slice(0, 10)
      .map(([k, value]) => [k.slice(0, 30), text(value, 120)]);
    const basis: RatioBasis = v.ratioBasis === "volume" || v.ratioBasis === "count" ? v.ratioBasis : "weight";
    const action = text(v.action, 40);
    const section = typeof v.section === "string" ? { section: v.section.slice(0, 80) } : {};
    return action ? { id, kind: "action", action, params: Object.fromEntries(params), ratioBasis: basis, note, ...section } : null;
  }
  if (v.kind === "prep") return { id, kind: "prep", name: text(v.name, 80), final: v.final === true, note };
  return null;
}

export function toGraph(v: unknown): Graph {
  const g = isObject(v) ? v : {};
  const nodes = new Map<string, GraphNode>();
  for (const raw of list(g.nodes).slice(0, GRAPH_LIMITS.nodes)) {
    const node = toNode(raw);
    if (node) nodes.set(node.id, node);
  }
  const edges = list(g.edges).slice(0, GRAPH_LIMITS.edges).flatMap((raw): Edge[] => {
    if (!isObject(raw)) return [];
    const from = text(raw.from, 64);
    const to = text(raw.to, 64);
    const source = nodes.get(from);
    const target = nodes.get(to);
    // Material → action, or action → preparation. Nothing else means anything.
    const valid = source && target && (source.kind === "action" ? target.kind === "prep" : target.kind === "action");
    if (!valid) return [];
    const amount = isObject(raw.portion) ? positive(raw.portion.amount) : null;
    const portion = amount === null ? null : { amount, unit: text((raw.portion as Loose).unit, 20) };
    return [{ id: text(raw.id, 64) || `${from}-${to}`, from, to, portion, part: positive(raw.part) }];
  });
  return {
    nodes: [...nodes.values()],
    edges,
    order: list(g.order).flatMap((id) => (typeof id === "string" && nodes.has(id) ? [id] : [])),
  };
}
