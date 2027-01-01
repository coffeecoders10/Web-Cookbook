import { actionDef, type ActionDef } from "../library/actions.ts";
import { INGREDIENT_BY_ID } from "../library/ingredients.ts";
import { consolidate, formatAmount, measure, type Measures } from "./measure.ts";
import { finalPrep, indexGraph, producer, schedule, type Index } from "./traverse.ts";
import type { ActionNode, Edge, Graph, IngredientNode, PrepNode } from "./types.ts";

/**
 * Graph → written recipe. Pure and deterministic: the same graph, title and
 * factor always give the same words, and nothing is said that the graph does not.
 */

export type Line = { id: string; name: string; quantity: string; prep: string };
export type WrittenStep = { id: string; text: string };
export type Written = {
  ingredients: Line[];
  ratios: string[];
  quick: WrittenStep[];
  detailed: WrittenStep[];
  notes: string[];
};

/** Categories that season a mixture rather than give it its name. */
const ADDITIVE = new Set(["Spices", "Sweeteners", "Oils and fats", "Herbs", "Baking ingredients", "Beverages"]);

export const capital = (s: string) => s.replace(/^./u, (c) => c.toUpperCase());

/** "Heavy cream" reads lower case mid sentence; "BBQ sauce" stays as written. */
const lower = (s: string) => (/^\p{Lu}\p{Ll}/u.test(s) ? s.replace(/^./u, (c) => c.toLowerCase()) : s);

export const joinList = (items: string[]) =>
  items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

/** How many steps went into making a preparation. */
function stepsBehind(index: Index, id: string, seen = new Set<string>()): number {
  const action = producer(index, id);
  if (!action || seen.has(action.id)) return 0;
  seen.add(action.id);
  return (index.into.get(action.id) ?? []).reduce((sum, e) => sum + stepsBehind(index, e.from, seen), 1);
}

/**
 * The pan a step carries on with. A step written into a part knows it: the result
 * of an earlier step of the same part. Otherwise only "add" has one, and it is the
 * preparation with the most work already in it.
 */
function panOf(index: Index, action: ActionNode, edges: Edge[]): Edge | undefined {
  const preps = edges.filter((e) => index.byId.get(e.from)!.kind === "prep");
  if (action.section !== undefined) {
    return preps.find((e) => (producer(index, e.from)?.section ?? (action.section ? null : "")) === action.section);
  }
  if (actionDef(action.action).pattern !== "add") return undefined;
  return preps.toSorted((a, b) => stepsBehind(index, b.from) - stepsBehind(index, a.from))[0];
}

/** What a step puts in: every input except the pan. With nothing else, the pan stays. */
function additions(index: Index, action: ActionNode, edges: Edge[]): Edge[] {
  const pan = panOf(index, action, edges);
  return edges.length > 1 ? edges.filter((e) => e !== pan) : edges;
}

/** The ingredient a node is mostly made of, for automatic names. */
function mainInput(index: Index, id: string, seen = new Set<string>()): string {
  const node = index.byId.get(id);
  if (!node || seen.has(id)) return "";
  seen.add(id);
  if (node.kind === "ingredient") return lower(node.name);
  if (node.kind === "prep") {
    if (node.name) return lower(node.name);
    const action = producer(index, id);
    return action ? mainInput(index, action.id, seen) : "";
  }
  const edges = index.into.get(id) ?? [];
  // A pan is known by what went in last, so it can be told apart from a moment ago.
  const inputs = additions(index, node, edges).map((e) => index.byId.get(e.from)!);
  const main = inputs.find(
    (n) => n.kind !== "ingredient" || !ADDITIVE.has(INGREDIENT_BY_ID.get(n.ref)?.category ?? ""),
  ) ?? inputs[0];
  return main ? mainInput(index, main.id, seen) : "";
}

/** What a preparation is called: the cook's name for it, or one made from how it was made. */
export function prepName(index: Index, prep: PrepNode): string {
  if (prep.name) return prep.name;
  const action = producer(index, prep.id);
  const main = action && mainInput(index, action.id);
  if (!action || !main) return "Result";
  const template = actionDef(action.action).output;
  // "cream mixture mixture" reads badly.
  const word = template.replace("{}", "").trim();
  return capital(word && main.includes(word) ? main : template.replace("{}", main));
}

const liquid = (node: IngredientNode) => INGREDIENT_BY_ID.get(node.ref)?.liquid ?? false;

const plural = (name: string) =>
  /s$/i.test(name) ? name : /(o|ch|sh|x|chilli)$/i.test(name) ? `${name}es` : `${name}s`;

type Ctx = { index: Index; measures: Measures; factor: number; detailed: boolean; amounts: boolean };

/** An even share with no total reads better as words than as "33.3%". */
const SHARE: Record<number, string> = { 2: "half", 3: "a third", 4: "a quarter" };

/** How one input is referred to inside a sentence. */
function refer(ctx: Ctx, edge: Edge): string {
  const node = ctx.index.byId.get(edge.from)!;
  const use = ctx.measures.uses.get(edge.id);
  const portion = use?.portion;
  // The minimalist recipe only gives amounts where the list cannot: a split.
  const show = portion && portion.unit !== "part" && (ctx.detailed || ctx.amounts || use.split);
  const factor = portion?.unit === "%" ? 1 : ctx.factor;
  const share = show && use.even && portion.unit === "%" ? SHARE[Math.round(100 / portion.amount)] : undefined;
  const amount = show ? (share ?? formatAmount(portion.amount * factor, portion.unit)) : "";

  if (node.kind === "ingredient") {
    let name = lower(node.name);
    if (share === "half") return `half the ${name.replace(/^the /, "")}`;
    if (amount && portion!.unit === "%") return `${amount} of the ${name}`;
    if (amount && portion!.unit === "" && portion!.amount * factor > 1) name = plural(name);
    return amount ? `${amount} ${name}` : name;
  }

  const prep = node as PrepNode;
  const action = producer(ctx.index, prep.id);
  // Briefly, "chopped onion" is still just the onion.
  const simple = !ctx.detailed && !prep.name && action && actionDef(action.action).category === "Preparation"
    && ctx.index.into.get(action.id)?.length === 1;
  const source = simple ? ctx.index.byId.get(ctx.index.into.get(action.id)![0].from) : null;
  const name = source?.kind === "ingredient" ? lower(source.name) : `the ${lower(prepName(ctx.index, prep))}`;
  return amount ? `${amount} of ${name.startsWith("the ") ? name : `the ${name}`}` : name;
}

function phrase(ctx: Ctx, action: ActionNode, def: ActionDef, edges: Edge[]): string {
  const verb = def.name.split(" ")[0];
  const node = (e: Edge) => ctx.index.byId.get(e.from)!;
  const say = (list: Edge[]) => joinList(list.map((e) => refer(ctx, e)));
  if (!edges.length) return def.name;
  if (def.pattern === "add") return `${def.name} ${say(additions(ctx.index, action, edges))}`;
  // "Fry the fried oil and garlic" is better said as what goes in, then what is done.
  if (action.section !== undefined && (def.pattern === "list" || def.pattern === "in")) {
    const pan = panOf(ctx.index, action, edges);
    if (pan) {
      const rest = edges.filter((e) => e !== pan);
      return rest.length ? `Add ${say(rest)}, then ${lower(def.name)}` : def.name;
    }
  }

  if (def.pattern === "in") {
    const wet = edges.filter((e) => { const n = node(e); return n.kind === "ingredient" && liquid(n); });
    if (wet.length && wet.length < edges.length) {
      return `${def.name} ${say(edges.filter((e) => !wet.includes(e)))} in ${say(wet)}`;
    }
  }
  if (def.pattern === "into" && edges.length > 1) {
    // Fold the airy preparation into the rest.
    const first = edges.find((e) => node(e).kind === "prep") ?? edges[0];
    return `${verb} ${say([first])} into ${say(edges.filter((e) => e !== first))}`;
  }
  if (def.pattern === "onto") {
    const base = edges.filter((e) => node(e).kind === "prep");
    if (base.length && base.length < edges.length) {
      return `${def.name} ${say(base)} with ${say(edges.filter((e) => !base.includes(e)))}`;
    }
  }
  return `${def.name} ${say(edges)}`;
}

/** A bare number of "time" means minutes. */
export const paramValue = (id: string, value: string) =>
  id === "duration" && /^\d+(\.\d+)?$/.test(value.trim()) ? `${value.trim()} minutes` : value.trim();

function parameters(node: ActionNode, def: ActionDef, detailed: boolean): string {
  const said = def.params
    .filter((p) => detailed || p.quick)
    .flatMap((p) => {
      const value = node.params[p.id]?.trim();
      return value ? [p.phrase.replace("{}", paramValue(p.id, value))] : [];
    })
    .join(" ");
  // "Add garlic for 1 minute" would time the adding, not the cooking.
  return said && def.pattern === "add" ? `, then cook ${said}` : said;
}

const sentence = (s: string) => {
  const trimmed = s.trim();
  return trimmed && !/[.!?]$/.test(trimmed) ? `${trimmed}.` : trimmed;
};

/** Neighbouring "Chop the onion." and "Chop the garlic." become one step. */
function grouped(index: Index, actions: ActionNode[]): ActionNode[][] {
  const groups: ActionNode[][] = [];
  const key = (a: ActionNode) => JSON.stringify([a.action, a.params, a.note]);
  const simple = (a: ActionNode) =>
    actionDef(a.action).category === "Preparation" && actionDef(a.action).pattern === "list"
    && index.into.get(a.id)?.length === 1;
  for (const action of actions) {
    const group = groups.at(-1);
    if (group && simple(action) && simple(group[0]) && key(action) === key(group[0])) group.push(action);
    else groups.push([action]);
  }
  return groups;
}

/** `group: false` keeps one step per action, for editing them one at a time.
 * `amounts` states every known amount inside the steps, for cooking from them. */
export function writeRecipe(graph: Graph, { title = "", factor = 1, group: merge = true, brief = false, amounts = false } = {}): Written {
  const index = indexGraph(graph);
  const measures = measure(graph, index);
  const dish = finalPrep(graph, index);
  const actions = schedule(graph, index).filter((a) => index.into.get(a.id)?.length);
  const groups = merge ? grouped(index, actions) : actions.map((a) => [a]);
  const firstUse = (nodeId: string) => actions.find((a) => index.into.get(a.id)!.some((e) => e.from === nodeId));

  const steps = (detailed: boolean): WrittenStep[] =>
    groups.map((group) => {
      const [first] = group;
      const def = actionDef(first.action);
      const ctx: Ctx = { index, measures, factor, detailed, amounts };
      const edges = group.flatMap((a) => index.into.get(a.id)!);
      let text = [phrase(ctx, first, def, edges), brief && !detailed ? "" : parameters(first, def, detailed)].filter(Boolean).join(" ").replace(" , ", ", ");

      if (!detailed) return { id: first.id, text: sentence(text) };

      const outputs = group.flatMap((a) =>
        (index.from.get(a.id) ?? []).flatMap((e) => {
          const prep = index.byId.get(e.to);
          return prep?.kind === "prep" ? [prep] : [];
        }),
      );
      const [out] = outputs;
      const extra: string[] = [first.note];
      for (const id of new Set(edges.map((e) => e.from))) {
        const node = index.byId.get(id)!;
        // An ingredient's note is told once, at its first use.
        if (node.kind === "ingredient" && node.note && group.includes(firstUse(id)!)) extra.push(node.note);
      }
      if (out && outputs.length === 1) {
        if (out.id === dish?.id) text += `, to finish the ${lower(title.trim() || out.name || "dish")}`;
        else if (out.name) text += `, to make the ${lower(out.name)}`;
        extra.push(out.note);
      }
      return { id: first.id, text: [text, ...extra].map(sentence).filter(Boolean).join(" ") };
    });

  // Ingredients in the order they are first needed, then any not yet used.
  const used = actions.flatMap((a) => index.into.get(a.id)!.map((e) => index.byId.get(e.from)!));
  const all = [...new Set([...used, ...graph.nodes])].filter((n): n is IngredientNode => n.kind === "ingredient");
  const byName = new Map<string, IngredientNode[]>();
  for (const node of all) {
    const key = node.name.toLowerCase();
    byName.set(key, [...(byName.get(key) ?? []), node]);
  }

  const ratios = actions.flatMap((a) => {
    const inputs = index.into.get(a.id)!.filter((e) => e.part);
    if (inputs.length < 2) return [];
    const names = inputs.map((e) => {
      const node = index.byId.get(e.from)!;
      return lower(node.kind === "prep" ? prepName(index, node) : (node as IngredientNode).name);
    });
    return [`${capital(names.join(" to "))}, ${inputs.map((e) => e.part).join(" : ")} by ${a.ratioBasis}`];
  });

  return {
    ingredients: [...byName.values()].map((nodes) => ({
      id: nodes[0].id,
      name: nodes[0].name,
      quantity: consolidate(nodes, measures.totals, factor),
      prep: [...new Set(nodes.map((n) => n.prep).filter(Boolean))].join(", "),
    })),
    ratios,
    quick: steps(false),
    detailed: steps(true),
    // Notes on things no step mentions are not lost.
    notes: graph.nodes.flatMap((n) =>
      n.kind === "ingredient" && n.note && !index.from.get(n.id)?.length ? [`${n.name}: ${n.note}`] : [],
    ),
  };
}
