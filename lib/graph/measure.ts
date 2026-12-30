import { formatNumber } from "../recipes/quantity.ts";
import { indexGraph, type Index } from "./traverse.ts";
import type { Edge, Graph, IngredientNode, Portion, RatioBasis } from "./types.ts";

/** Units, ratios, splitting and scaling. Nothing here knows how a graph is drawn. */

type Dimension = "weight" | "volume" | "count" | "parts" | "share" | `other:${string}`;

const WEIGHT: Record<string, number> = { mg: 0.001, g: 1, kg: 1000, oz: 28.3495, lb: 453.592 };
const VOLUME: Record<string, number> = { ml: 1, l: 1000, tsp: 5, tbsp: 15, cup: 240, "fl oz": 29.5735 };

/** Units offered in the editor. "" is a plain count ("2 eggs"). */
export const UNIT_OPTIONS = ["", "g", "kg", "ml", "l", "tsp", "tbsp", "cup", "part", "oz", "lb", "fl oz",
  "pinch", "dash", "clove", "slice", "piece", "sprig", "handful", "bunch", "can", "stick", "packet", "cm"];
export const QUALIFIERS = ["to taste", "as needed", "for dusting", "for garnish", "to serve", "optional"];

export function dimension(unit: string): Dimension {
  if (unit in WEIGHT) return "weight";
  if (unit in VOLUME) return "volume";
  if (unit === "") return "count";
  if (unit === "part") return "parts";
  if (unit === "%") return "share";
  return `other:${unit}`;
}

const factorOf = (unit: string) => WEIGHT[unit] ?? VOLUME[unit] ?? 1;

/** `value` of `unit` expressed in `target`, or null when they measure different things. */
export function convert(value: number, unit: string, target: string): number | null {
  return dimension(unit) === dimension(target) ? (value * factorOf(unit)) / factorOf(target) : null;
}

const BASE_UNIT: Record<RatioBasis, string> = { weight: "g", volume: "ml", count: "" };

const PLURAL: Record<string, string> = {
  cup: "cups", clove: "cloves", slice: "slices", piece: "pieces", sprig: "sprigs", handful: "handfuls",
  bunch: "bunches", can: "cans", stick: "sticks", packet: "packets", part: "parts", pinch: "pinches", dash: "dashes",
};

export function formatAmount(amount: number, unit: string): string {
  if (unit === "%") return `${formatNumber(amount, "")}%`;
  const number = formatNumber(amount, unit);
  if (!unit) return number;
  return `${number} ${amount > 1 ? (PLURAL[unit] ?? unit) : unit}`;
}

export type Use = {
  /** What this action takes. `null` when unknown or simply "all of it". */
  portion: Portion | null;
  /** True when it is only some of the material. */
  split: boolean;
  /** Worked out from a ratio, not typed. */
  derived: boolean;
  /** An even share, because the cook did not say how much. */
  even?: boolean;
};

export type Problem = { level: "error" | "warn"; nodeId: string; message: string };

export type Measures = {
  uses: Map<string, Use>;
  /** Total per ingredient node, typed or worked out from ratios. */
  totals: Map<string, Portion>;
  problems: Problem[];
};

const label = (index: Index, id: string) => {
  const node = index.byId.get(id);
  return node?.kind === "ingredient" ? node.name : (node?.kind === "prep" && node.name) || "This preparation";
};

export function measure(graph: Graph, index = indexGraph(graph)): Measures {
  const uses = new Map<string, Use>();
  const totals = new Map<string, Portion>();
  const problems: Problem[] = [];

  // 1. Splitting: what each edge takes out of its source.
  for (const node of graph.nodes) {
    if (node.kind === "action") continue;
    const out = index.from.get(node.id) ?? [];
    const quantity = node.kind === "ingredient" ? node.quantity : null;
    const total = quantity?.amount != null ? { amount: quantity.amount, unit: quantity.unit } : null;
    if (total) totals.set(node.id, total);

    const whole = total?.amount ?? 100; // without a total, shares are percentages
    let taken = 0; // in the total's unit
    let comparable = true;
    const rest: Edge[] = [];
    for (const edge of out) {
      const p = edge.portion;
      if (!p) { rest.push(edge); continue; }
      uses.set(edge.id, { portion: p, split: true, derived: false });
      const value = p.unit === "%" ? (p.amount / 100) * whole : convert(p.amount, p.unit, total?.unit ?? "%");
      if (value === null) {
        comparable = false;
        if (total) problems.push({ level: "error", nodeId: edge.to, message: `${label(index, node.id)}: ${formatAmount(p.amount, p.unit)} can't be taken from ${formatAmount(total.amount, total.unit)}. Use the same kind of unit.` });
      } else taken += value;
    }
    const some = out.length > rest.length;
    if (comparable && taken > whole * 1.001) {
      problems.push({ level: "error", nodeId: node.id, message: `More ${label(index, node.id).toLowerCase()} is used than there is.` });
    }
    const split = out.length > 1;
    if (rest.length === 1 && comparable && some) {
      const left = whole - taken;
      const portion = left > whole * 0.001 ? { amount: left, unit: total?.unit ?? "%" } : null;
      if (!portion) problems.push({ level: "error", nodeId: node.id, message: `Nothing is left of ${label(index, node.id).toLowerCase()} for every step that uses it.` });
      uses.set(rest[0].id, { portion, split: true, derived: false });
    } else if (split && rest.length > 1 && comparable && rest.every((e) => !e.part)) {
      // Unless the cook says otherwise, what is left is shared equally.
      const each = (whole - taken) / rest.length;
      const portion = each > whole * 0.001 ? { amount: each, unit: total?.unit ?? "%" } : null;
      if (!portion) problems.push({ level: "error", nodeId: node.id, message: `Nothing is left of ${label(index, node.id).toLowerCase()} for every step that uses it.` });
      for (const edge of rest) uses.set(edge.id, { portion, split: true, derived: false, even: true });
    } else {
      for (const edge of rest) uses.set(edge.id, { portion: !split && total ? total : null, split, derived: false });
      // Shares in a ratio are worked out below; a mix of the two cannot be guessed.
      if (split && rest.length > 1 && !rest.every((e) => e.part)) {
        problems.push({ level: "warn", nodeId: node.id, message: `${label(index, node.id)} goes into ${out.length} steps. Say how much each one takes.` });
      }
    }
    if (some && !rest.length && comparable && taken < whole * 0.999) {
      problems.push({ level: "warn", nodeId: node.id, message: `Some ${label(index, node.id).toLowerCase()} is left over.` });
    }
  }

  // 2. Ratios: fill in missing portions from any one known input.
  for (const node of graph.nodes) {
    if (node.kind !== "action") continue;
    const inputs = (index.into.get(node.id) ?? []).filter((e) => e.part !== null && e.part > 0);
    if (!inputs.length) continue;
    if (inputs.length < 2) {
      problems.push({ level: "warn", nodeId: node.id, message: "A ratio needs at least two inputs with parts." });
      continue;
    }
    const unit = BASE_UNIT[node.ratioBasis];
    let perPart: number | null = null;
    for (const edge of inputs) {
      const known = uses.get(edge.id)?.portion;
      if (!known || known.unit === "%" || known.unit === "part") continue;
      const value = convert(known.amount, known.unit, unit);
      if (value === null) {
        problems.push({ level: "error", nodeId: node.id, message: `The ratio is by ${node.ratioBasis}, but ${label(index, edge.from).toLowerCase()} is measured in ${known.unit || "pieces"}.` });
      } else if (perPart === null) perPart = value / edge.part!;
      else if (Math.abs(value / edge.part! - perPart) > perPart * 0.02) {
        problems.push({ level: "warn", nodeId: node.id, message: `The amounts don't match the ratio (${label(index, edge.from).toLowerCase()}).` });
      }
    }
    if (perPart === null) continue;
    for (const edge of inputs) {
      const current = uses.get(edge.id);
      // "2 parts" typed on the ingredient becomes a real amount once there is a reference.
      if (current?.portion && current.portion.unit !== "part") continue;
      uses.set(edge.id, { portion: { amount: perPart * edge.part!, unit }, split: current?.split ?? false, derived: true });
    }
  }

  // 3. An ingredient with no typed amount totals what the ratios worked out.
  for (const node of graph.nodes) {
    if (node.kind !== "ingredient" || (totals.has(node.id) && totals.get(node.id)!.unit !== "part")) continue;
    const portions = (index.from.get(node.id) ?? []).map((e) => uses.get(e.id));
    const first = portions[0]?.portion;
    if (first && portions.every((u) => u?.derived && u.portion!.unit === first.unit)) {
      totals.set(node.id, { amount: portions.reduce((sum, u) => sum + u!.portion!.amount, 0), unit: first.unit });
    }
  }

  return { uses, totals, problems };
}

/** The quantity column of a consolidated ingredient, adding what can be added. */
export function consolidate(nodes: IngredientNode[], totals: Measures["totals"], factor: number): string {
  const sums: Portion[] = [];
  const words = new Set<string>();
  for (const node of nodes) {
    if (node.quantity.qualifier) words.add(node.quantity.qualifier);
    const total = totals.get(node.id);
    if (!total) continue;
    const amount = total.amount * (total.unit === "part" ? 1 : factor); // parts are relative
    const same = sums.find((s) => dimension(s.unit) === dimension(total.unit));
    if (same) same.amount += convert(amount, total.unit, same.unit)!;
    else sums.push({ amount, unit: total.unit });
  }
  const numbers = sums.map((s) => formatAmount(s.amount, s.unit)).join(" + ");
  return [numbers, [...words].join(", ")].filter(Boolean).join(", ");
}
