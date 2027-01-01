/**
 * The recipe form's view of a graph: prep work first, then parts, each one pan or
 * bowl whose steps follow one another. A finished part can go into another.
 * Every change is made to the graph itself, so form and diagram never disagree.
 */
import { actionDef } from "../library/actions.ts";
import { connect, newId, removeNodes } from "./ops.ts";
import { indexGraph, producer, reaches, schedule, type Index } from "./traverse.ts";
import type { ActionNode, Edge, Graph, PrepNode } from "./types.ts";
import { prepName } from "./write.ts";

export type Part = { name: string; steps: ActionNode[] };
export type Material = { id: string; name: string; part: boolean };
/** `name` is what the cook calls a new ingredient, like "Masala paste". */
export type StepDraft = { action: string; items: string[]; params: Record<string, string>; name?: string };

const isPrepVerb = (action: string) => actionDef(action).category === "Preparation";

/** Jobs for a bowl rather than the pan: what comes out is a new ingredient. */
const BOWL = new Set(["whisk", "beat", "whip", "mix", "blend", "knead"]);

/** Is this an ingredient, or something made from ingredients without any cooking? */
function uncooked(index: Index, id: string): boolean {
  if (index.byId.get(id)?.kind === "ingredient") return true;
  const step = producer(index, id);
  return step !== null && isPrepWork(index, step);
}

/**
 * Work done before the pan: washing, chopping, soaking, whisking. Its result is
 * picked in later steps like any other ingredient.
 */
export function isPrepWork(index: Index, step: ActionNode): boolean {
  if (step.section !== undefined) return false;
  return isPrepVerb(step.action)
    || (BOWL.has(step.action) && (index.into.get(step.id) ?? []).every((e) => uncooked(index, e.from)));
}

/** Would this step make a new ingredient, instead of happening in a part's pan? */
export function makesIngredient(graph: Graph, draft: StepDraft): boolean {
  if (isPrepVerb(draft.action)) return true;
  const index = indexGraph(graph);
  // With nothing named, "mix" means stir what is already in the pan.
  return BOWL.has(draft.action) && draft.items.length > 0 && draft.items.every((id) => uncooked(index, id));
}

/** The preparation a step produces. */
export const resultOf = (index: Index, stepId: string) => index.from.get(stepId)?.[0]?.to ?? "";

/** A part comes after every part it takes in; otherwise the order written, unnamed last. */
function stacked(index: Index, parts: Part[]): Part[] {
  const owner = new Map(parts.flatMap((p) => p.steps.map((s) => [s.id, p] as const)));
  const placed = new Set<Part>();
  const result: Part[] = [];
  const place = (part: Part) => {
    if (placed.has(part)) return;
    placed.add(part);
    for (const step of part.steps) {
      for (const e of index.into.get(step.id) ?? []) {
        const source = owner.get(producer(index, e.from)?.id ?? "");
        if (source) place(source);
      }
    }
    result.push(part);
  };
  parts.forEach(place);
  return result;
}

/** Named parts and the unnamed one (name ""), in the order they are cooked. */
export function outline(graph: Graph): { prep: ActionNode[]; parts: Part[] } {
  const index = indexGraph(graph);
  const steps = schedule(graph, index);
  const byName = new Map<string, ActionNode[]>();
  for (const step of steps) {
    if (isPrepWork(index, step)) continue;
    const name = step.section ?? "";
    byName.set(name, [...(byName.get(name) ?? []), step]);
  }
  const named = [...byName].filter(([name]) => name).map(([name, list]) => ({ name, steps: list }));
  const parts = stacked(index, [...named, { name: "", steps: byName.get("") ?? [] }]);
  return { prep: steps.filter((s) => isPrepWork(index, s)), parts };
}

/** The input that is the step's own pan, if it carries on from an earlier step. */
function panInput(index: Index, step: ActionNode, parts: Part[]): string | undefined {
  const own = parts.find((p) => p.name === (step.section ?? ""));
  if (isPrepWork(index, step) || !own) return undefined;
  const results = new Set(own.steps.filter((s) => s.id !== step.id).map((s) => resultOf(index, s.id)));
  return index.into.get(step.id)?.find((e) => results.has(e.from))?.from;
}

/** What the cook put into a step, leaving out the pan. */
export function itemsOf(graph: Graph, stepId: string): string[] {
  const index = indexGraph(graph);
  const step = index.byId.get(stepId) as ActionNode;
  const pan = panInput(index, step, outline(graph).parts);
  return (index.into.get(stepId) ?? []).map((e) => e.from).filter((id) => id !== pan);
}

export function itemName(index: Index, id: string): string {
  const node = index.byId.get(id);
  return node?.kind === "ingredient" ? node.name : node?.kind === "prep" ? prepName(index, node) : "";
}

/** What can go into a step of `part`: ingredients as they are now, and other parts. */
export function materials(graph: Graph, part: string | null): Material[] {
  const index = indexGraph(graph);
  const { prep, parts } = outline(graph);
  const prepared = new Set(prep.map((s) => s.id));
  /** Follow "chop", then "soak", to what the ingredient has become. */
  const latest = (id: string): string => {
    const next = index.from.get(id)?.find((e) => prepared.has(e.to) && index.into.get(e.to)!.length === 1);
    return next ? latest(resultOf(index, next.to)) : id;
  };
  const items = graph.nodes.flatMap((n) => (n.kind === "ingredient" ? [latest(n.id)] : []));
  const mixed = prep.filter((s) => (index.into.get(s.id)?.length ?? 0) > 1).map((s) => latest(resultOf(index, s.id)));
  const own = parts.find((p) => p.name === part)?.steps.at(-1);
  const others = part === null ? [] : parts.flatMap((p) => {
    const last = p.steps.at(-1);
    const id = last && resultOf(index, last.id);
    // A part cannot take in something that was made from it.
    if (!id || p.name === part || (own && reaches(index, resultOf(index, own.id), id))) return [];
    return [{ id, name: p.name || "Main dish", part: true }];
  });
  return [...others, ...[...new Set([...items, ...mixed])].map((id) => ({ id, name: itemName(index, id), part: false }))];
}

const setPrep = (graph: Graph, id: string, patch: Partial<PrepNode>): Graph => ({
  ...graph, nodes: graph.nodes.map((n) => (n.id === id && n.kind === "prep" ? { ...n, ...patch } : n)),
});

/** Hand a preparation's name and "finished dish" mark to another. */
function handOver(graph: Graph, from: string, to: string): Graph {
  const source = graph.nodes.find((n): n is PrepNode => n.id === from && n.kind === "prep");
  if (!source) return graph;
  return setPrep(setPrep(graph, to, { name: source.name, final: source.final }), from, { name: "", final: false });
}

/** "Chop the onion and chilli" is two pieces of work, so each can be used on its own. */
function separate(graph: Graph): Graph {
  let next = graph;
  for (const step of outline(graph).prep) {
    const index = indexGraph(next);
    const inputs = index.into.get(step.id) ?? [];
    const result = index.byId.get(resultOf(index, step.id)) as PrepNode | undefined;
    // Only work done to each thing alone; a marinade stays together, as does anything the cook named.
    if (inputs.length < 2 || BOWL.has(step.action) || actionDef(step.action).pattern !== "list" || !result || result.name || result.note || result.final) continue;
    const users = index.from.get(result.id) ?? [];
    const copies = inputs.slice(1).map((input) => ({
      input, action: { ...step, id: newId() }, result: { ...result, id: newId() },
    }));
    const order = schedule(next, index).map((s) => s.id);
    order.splice(order.indexOf(step.id) + 1, 0, ...copies.map((c) => c.action.id));
    next = {
      nodes: [...next.nodes, ...copies.flatMap((c) => [c.action, c.result])],
      edges: [
        ...next.edges.filter((e) => !copies.some((c) => c.input === e)),
        ...copies.flatMap((c) => [
          { ...c.input, to: c.action.id },
          edge(c.action.id, c.result.id),
          // Whatever took the lot now takes each of them.
          ...users.map((u) => edge(c.result.id, u.to)),
        ]),
      ],
      order,
    };
  }
  return next;
}

/** Once prepared, an ingredient is used prepared, all of it, unless the cook gave an amount. */
function takePrepared(graph: Graph): Graph {
  let next = graph;
  for (const step of outline(graph).prep) {
    const index = indexGraph(next);
    const inputs = index.into.get(step.id) ?? [];
    if (inputs.length !== 1) continue;
    const prepWork = (id: string) => isPrepWork(index, index.byId.get(id) as ActionNode);
    const uses = index.from.get(inputs[0].from)!;
    // Half chopped and half grated: which one a later step means cannot be guessed.
    if (uses.filter((e) => prepWork(e.to)).length > 1) continue;
    const result = resultOf(index, step.id);
    const late = new Set(uses.filter((e) => !prepWork(e.to) && !e.portion));
    const taking = new Set((index.from.get(result) ?? []).map((e) => e.to));
    next = {
      ...next,
      edges: next.edges.flatMap((e) => (!late.has(e) ? [e] : taking.has(e.to) ? [] : [{ ...e, from: result }])),
    };
  }
  return next;
}

/** Cooking order follows the form; a named part's last result carries its name. */
function arrange(changed: Graph): Graph {
  const graph = takePrepared(separate(changed));
  const { prep, parts } = outline(graph);
  const index = indexGraph(graph);
  let next: Graph = { ...graph, order: [...prep, ...parts.flatMap((p) => p.steps)].map((s) => s.id) };
  for (const { name, steps } of parts) {
    if (!name) continue;
    steps.forEach((s, i) => {
      const id = resultOf(index, s.id);
      const node = index.byId.get(id) as PrepNode | undefined;
      if (i === steps.length - 1) next = setPrep(next, id, { name });
      else if (node?.name === name) next = setPrep(next, id, { name: "" });
    });
  }
  return next;
}

const edge = (from: string, to: string): Edge => ({ id: newId(), from, to, portion: null, part: null });

/**
 * Write a new step into `part`: at the end, after the step `after`, or first when
 * `after` is null. Whatever used the pan before now gets it after this step.
 */
export function addStep(graph: Graph, part: string, draft: StepDraft, after?: string | null): Graph {
  const prepWork = makesIngredient(graph, draft);
  const action: ActionNode = {
    id: newId(), kind: "action", action: draft.action, params: draft.params, ratioBasis: "weight", note: "",
    ...(prepWork ? {} : { section: part }),
  };
  const result: PrepNode = { id: newId(), kind: "prep", name: prepWork ? (draft.name ?? "") : "", final: false, note: "" };
  const index = indexGraph(graph);
  const steps = prepWork ? [] : (outline(graph).parts.find((p) => p.name === part)?.steps ?? []);
  const at = after === undefined ? steps.length : after === null ? 0 : steps.findIndex((s) => s.id === after) + 1;
  const previous = at > 0 ? resultOf(index, steps[at - 1].id) : "";
  const following = previous ? undefined : steps[at];

  const moved = graph.edges.map((e) => (previous && e.from === previous ? { ...e, from: result.id } : e));
  const items = draft.items.filter((id) => id !== previous && index.byId.has(id));
  let next: Graph = {
    ...graph,
    nodes: [...graph.nodes, action, result],
    edges: [...moved, ...[previous, ...items].filter(Boolean).map((id) => edge(id, action.id)), edge(action.id, result.id)],
  };
  if (following) next = connect(next, result.id, following.id);
  if (previous && at === steps.length) next = handOver(next, previous, result.id);
  // Its place among the other steps, so the part reads in the order written.
  const order = schedule(graph).map((s) => s.id);
  const before = steps[at] ? order.indexOf(steps[at].id) : order.length;
  order.splice(before, 0, action.id);
  return arrange({ ...next, order });
}

export function updateStep(graph: Graph, stepId: string, draft: StepDraft): Graph {
  const index = indexGraph(graph);
  const pan = panInput(index, index.byId.get(stepId) as ActionNode, outline(graph).parts);
  const kept = graph.edges.filter((e) => e.to !== stepId || e.from === pan || draft.items.includes(e.from));
  let next: Graph = {
    ...graph,
    nodes: graph.nodes.map((n) => (n.id === stepId && n.kind === "action" ? { ...n, action: draft.action, params: draft.params } : n)),
    edges: kept,
  };
  for (const id of draft.items) next = connect(next, id, stepId);
  if (draft.name !== undefined && isPrepWork(index, index.byId.get(stepId) as ActionNode)) {
    next = setPrep(next, resultOf(index, stepId), { name: draft.name });
  }
  return arrange(next);
}

/** Take a step out; the pan passes from the step before it to whatever came next. */
export function removeStep(graph: Graph, stepId: string): Graph {
  const index = indexGraph(graph);
  const step = index.byId.get(stepId) as ActionNode;
  const { parts } = outline(graph);
  const prepWork = isPrepWork(index, step);
  const steps = prepWork ? [] : parts.find((p) => p.name === (step.section ?? ""))!.steps;
  const at = steps.findIndex((s) => s.id === stepId);
  const result = resultOf(index, stepId);
  const previous = at > 0 ? resultOf(index, steps[at - 1].id) : "";
  // Prep work that is undone gives its ingredients back to whatever used it.
  const back = prepWork ? (index.into.get(stepId) ?? []).map((e) => e.from) : previous ? [previous] : [];
  let next = graph;
  for (const out of index.from.get(result) ?? []) for (const from of back) next = connect(next, from, out.to);
  if (at > 0 && at === steps.length - 1) next = handOver(next, result, previous);
  return arrange(removeNodes(next, [stepId]));
}

/** Two neighbouring steps can trade places only when one carries straight on to the other. */
export function canSwap(graph: Graph, first: string, second: string): boolean {
  const index = indexGraph(graph);
  return (index.into.get(second) ?? []).some((e) => e.from === resultOf(index, first));
}

export function swapSteps(graph: Graph, first: string, second: string): Graph {
  if (!canSwap(graph, first, second)) return graph;
  const index = indexGraph(graph);
  const a = index.byId.get(first) as ActionNode;
  const b = index.byId.get(second) as ActionNode;
  const itemsA = itemsOf(graph, first);
  const itemsB = itemsOf(graph, second);
  const give = (e: Edge): Edge =>
    e.to === first && itemsA.includes(e.from) ? { ...e, to: second }
      : e.to === second && itemsB.includes(e.from) ? { ...e, to: first } : e;
  const take = (to: ActionNode, from: ActionNode): ActionNode => ({ ...to, action: from.action, params: from.params, note: from.note });
  return arrange({
    ...graph,
    nodes: graph.nodes.map((n) => (n.id === first ? take(a, b) : n.id === second ? take(b, a) : n)),
    edges: graph.edges.map(give),
  });
}

export function renamePart(graph: Graph, from: string, to: string): Graph {
  const index = indexGraph(graph);
  const steps = outline(graph).parts.find((p) => p.name === from)?.steps ?? [];
  const ids = new Set(steps.map((s) => s.id));
  let next: Graph = { ...graph, nodes: graph.nodes.map((n) => (n.kind === "action" && ids.has(n.id) ? { ...n, section: to } : n)) };
  for (const s of steps) {
    const id = resultOf(index, s.id);
    if ((index.byId.get(id) as PrepNode | undefined)?.name === from) next = setPrep(next, id, { name: "" });
  }
  return arrange(next);
}

export const removePart = (graph: Graph, name: string): Graph =>
  arrange(removeNodes(graph, outline(graph).parts.find((p) => p.name === name)?.steps.map((s) => s.id) ?? []));
