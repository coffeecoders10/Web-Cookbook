import { actionDef } from "../library/actions.ts";
import { measure, type Problem } from "./measure.ts";
import { cyclicNodes, finalPrep, indexGraph } from "./traverse.ts";
import type { Graph } from "./types.ts";
import { prepName } from "./write.ts";

/**
 * Structural checks only: whether the graph describes a process that can be
 * followed. Whether it tastes good or is safe to eat cannot be known from here.
 * Errors are contradictions; warnings are things still unfinished.
 */
export function validate(graph: Graph): Problem[] {
  if (!graph.nodes.length) return [];
  const index = indexGraph(graph);
  const problems: Problem[] = [...measure(graph, index).problems];
  const add = (level: Problem["level"], nodeId: string, message: string) => problems.push({ level, nodeId, message });
  const dish = finalPrep(graph, index);

  const loop = cyclicNodes(graph, index);
  if (loop.length) add("error", loop[0], "These steps feed into each other in a circle. Remove one connection.");

  for (const node of graph.nodes) {
    const inputs = index.into.get(node.id)?.length ?? 0;
    const outputs = index.from.get(node.id)?.length ?? 0;
    if (node.kind === "action") {
      const def = actionDef(node.action);
      if (!inputs) add("error", node.id, `${def.name} has nothing going into it.`);
      else if (inputs < def.minInputs) add("warn", node.id, `${def.name} usually needs at least ${def.minInputs} inputs.`);
    } else if (node.kind === "ingredient") {
      if (!outputs) add("warn", node.id, `${node.name} isn't used in any step yet.`);
      const { amount, unit, qualifier } = node.quantity;
      if (amount !== null && !(amount > 0)) add("error", node.id, `${node.name} has an amount that isn't above zero.`);
      if (unit === "part" && !qualifier && !(index.from.get(node.id) ?? []).some((e) => e.part)) {
        add("warn", node.id, `${node.name} is measured in parts. Add a ratio where it is used.`);
      }
    } else if (!outputs && dish && node.id !== dish.id) {
      add("warn", node.id, `${prepName(index, node)} doesn't lead into the finished dish.`);
    }
  }
  if (!dish) {
    const open = graph.nodes.find((n) => n.kind === "prep" && !index.from.get(n.id)?.length);
    add("warn", open?.id ?? "", open
      ? "Several branches don't meet yet. Combine them, or mark one as the finished dish."
      : "Nothing is being made yet. Pick ingredients and apply an action.");
  }
  return problems;
}
