import { INGREDIENT_BY_ID } from "../library/ingredients.ts";
import type { Edge, Graph, GraphNode } from "./types.ts";

/** Egg-free tiramisu for six: the worked example, and the architecture's test case. */

const ingredient = (ref: string, amount: number | null, unit: string, extra: { qualifier?: string; prep?: string } = {}): GraphNode => ({
  id: ref, kind: "ingredient", ref, name: INGREDIENT_BY_ID.get(ref)!.name,
  quantity: { amount, unit, qualifier: extra.qualifier ?? "" }, prep: extra.prep ?? "", note: "",
});
const action = (id: string, type: string, params: Record<string, string> = {}, note = ""): GraphNode => ({
  id, kind: "action", action: type, params, ratioBasis: "weight", note,
});
const prep = (id: string, name: string, final = false): GraphNode => ({ id, kind: "prep", name, final, note: "" });

export function tiramisu(): Graph {
  const links: [string, string][] = [
    ["heavy-cream", "whip"], ["sugar", "whip"], ["whip", "cream"],
    ["cream", "fold"], ["mascarpone", "fold"], ["fold", "filling"],
    ["ladyfingers", "dip"], ["espresso", "dip"], ["dip", "soaked"],
    ["filling", "layer"], ["soaked", "layer"], ["layer", "assembled"],
    ["assembled", "chill"], ["chill", "chilled"],
    ["chilled", "dust"], ["cocoa-powder", "dust"], ["dust", "dish"],
  ];
  return {
    nodes: [
      ingredient("heavy-cream", 300, "ml", { prep: "cold" }),
      ingredient("sugar", 60, "g"),
      ingredient("mascarpone", 250, "g", { prep: "at room temperature" }),
      ingredient("ladyfingers", 24, ""),
      ingredient("espresso", 240, "ml", { prep: "cooled" }),
      ingredient("cocoa-powder", null, "", { qualifier: "for dusting" }),
      action("whip", "whip", { until: "soft peaks form" }),
      prep("cream", "Whipped cream"),
      action("fold", "fold", { until: "smooth" }),
      prep("filling", "Mascarpone cream"),
      action("dip", "dip", { duration: "2 seconds" }, "Dip quickly so they don't turn soggy"),
      prep("soaked", "Soaked ladyfingers"),
      action("layer", "layer", { layers: "2", first: "the ladyfingers" }),
      prep("assembled", "Assembled tiramisu"),
      action("chill", "refrigerate", { duration: "4 hours" }),
      prep("chilled", "Chilled tiramisu"),
      action("dust", "dust"),
      prep("dish", "Tiramisu", true),
    ],
    edges: links.map(([from, to], i): Edge => ({ id: `e${i}`, from, to, portion: null, part: null })),
    order: [],
  };
}
