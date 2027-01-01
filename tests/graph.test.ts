import { test } from "node:test";
import assert from "node:assert/strict";
import { tiramisu } from "../lib/graph/example.ts";
import { measure } from "../lib/graph/measure.ts";
import { addIngredient, applyAction, connect, connectionError, dropStep, makeIngredient, removeNodes, updateEdge, updateNode } from "../lib/graph/ops.ts";
import { toGraph } from "../lib/graph/parse.ts";
import { reorder, schedule, simplify } from "../lib/graph/traverse.ts";
import { emptyGraph, type Graph, type IngredientNode } from "../lib/graph/types.ts";
import { validate } from "../lib/graph/validate.ts";
import { writeRecipe } from "../lib/graph/write.ts";

const item = (name: string, amount: number | null = null, unit = ""): IngredientNode => ({
  ...makeIngredient(name, name.toLowerCase().replace(/ /g, "-")),
  id: name,
  quantity: { amount, unit, qualifier: "" },
});
const withItems = (...items: IngredientNode[]) => items.reduce((g, i) => addIngredient(g, i), emptyGraph());

test("the tiramisu example is valid and reads in a sensible order", () => {
  const graph = tiramisu();
  assert.deepEqual(validate(graph), []);
  assert.deepEqual(schedule(graph).map((a) => a.action), ["whip", "fold", "dip", "layer", "refrigerate", "dust"]);
  const written = writeRecipe(graph, { title: "Tiramisu" });
  assert.equal(written.ingredients.length, 6);
  for (const s of [...written.quick, ...written.detailed]) console.log(s.text);
  assert.equal(written.quick[1].text, "Fold the whipped cream into mascarpone until smooth.");
});

test("the same graph gives the same words, also after a storage round trip", () => {
  const graph = tiramisu();
  const stored = toGraph(JSON.parse(JSON.stringify(graph)));
  assert.deepEqual(stored, graph);
  assert.deepEqual(writeRecipe(stored), writeRecipe(graph));
});

test("scaling changes amounts, not parts or times", () => {
  const written = writeRecipe(tiramisu(), { factor: 2 });
  assert.equal(written.ingredients[0].quantity, "600 ml");
  assert.match(written.detailed.at(-2)!.text, /4 hours/);
});

test("the minimalist recipe reads like a recipe", () => {
  let graph = withItems(item("Onion", 1), item("Garlic", 3, "clove"), item("Olive oil", 1, "tbsp"), item("Tomato", 200, "g"));
  const onion = applyAction(graph, "chop", ["Onion"]);
  const garlic = applyAction(onion.graph, "chop", ["Garlic"]);
  const saute = applyAction(garlic.graph, "saute", [onion.prepId, garlic.prepId, "Olive oil"]);
  graph = applyAction(saute.graph, "simmer", [saute.prepId, "Tomato"]).graph;
  assert.deepEqual(writeRecipe(graph).quick.map((s) => s.text), [
    "Chop onion and garlic.",
    "Sauté onion and garlic in olive oil.",
    "Simmer the sautéed onion and tomato.",
  ]);
});

test("one ingredient split between two actions", () => {
  const start = withItems(item("Sugar", 100, "g"), item("Flour", 200, "g"), item("Butter", 50, "g"));
  const batter = applyAction(start, "mix", ["Sugar", "Flour"]);
  const frosting = applyAction(batter.graph, "whip", ["Sugar", "Butter"]);
  let graph: Graph = frosting.graph;
  // Nothing said: the sugar is shared equally.
  assert.ok(!validate(graph).some((p) => /how much/.test(p.message)));
  assert.match(writeRecipe(graph).quick.map((s) => s.text).join(" "), /50 g sugar.*50 g sugar/);
  assert.match(writeRecipe(graph, { factor: 2 }).quick.map((s) => s.text).join(" "), /100 g sugar.*100 g sugar/);

  const [first, second] = graph.edges.filter((e) => e.from === "Sugar");
  graph = updateEdge(graph, first.id, { portion: { amount: 60, unit: "g" } });
  assert.deepEqual(measure(graph).uses.get(second.id)?.portion, { amount: 40, unit: "g" });
  const written = writeRecipe(graph);
  assert.equal(written.ingredients.find((i) => i.name === "Sugar")!.quantity, "100 g");
  assert.match(written.quick.map((s) => s.text).join(" "), /60 g sugar.*40 g sugar/);

  graph = updateEdge(graph, second.id, { portion: { amount: 60, unit: "g" } });
  assert.ok(validate(graph).some((p) => p.level === "error" && /More sugar/.test(p.message)));
});

test("ratios work out missing amounts and reject mixed kinds", () => {
  const mixed = applyAction(withItems(item("Flour", 200, "g"), item("Water")), "knead", ["Flour", "Water"]);
  let graph = mixed.graph;
  const [flour, water] = graph.edges;
  graph = updateEdge(updateEdge(graph, flour.id, { part: 2 }), water.id, { part: 1 });
  assert.equal(writeRecipe(graph).ingredients.find((i) => i.name === "Water")!.quantity, "100 g");
  assert.deepEqual(writeRecipe(graph).ratios, ["Flour to water, 2 : 1 by weight"]);

  graph = updateNode(graph, mixed.actionNodeId, { ratioBasis: "volume" });
  assert.ok(validate(graph).some((p) => p.level === "error" && /by volume/.test(p.message)));
});

test("broken and unfinished graphs are reported, not fatal", () => {
  const start = withItems(item("Flour"), item("Water"), item("Salt"));
  const dough = applyAction(start, "mix", ["Flour", "Water"]);
  const knead = applyAction(dough.graph, "knead", [dough.prepId]);
  assert.ok(validate(knead.graph).some((p) => /Salt isn't used/.test(p.message)));

  assert.match(connectionError(knead.graph, knead.prepId, dough.actionNodeId)!, /circle/);
  assert.equal(connect(knead.graph, knead.prepId, dough.actionNodeId), knead.graph);
  const loop = { ...knead.graph, edges: [...knead.graph.edges, { id: "x", from: knead.prepId, to: dough.actionNodeId, portion: null, part: null }] };
  assert.ok(validate(loop).some((p) => /circle/.test(p.message)));
  writeRecipe(loop);

  assert.ok(validate(applyAction(emptyGraph(), "bake", []).graph).some((p) => /nothing going into it/.test(p.message)));

  // Removing an action takes its result with it.
  assert.deepEqual(removeNodes(dough.graph, [dough.actionNodeId]).nodes.map((n) => n.kind), ["ingredient", "ingredient", "ingredient"]);
});

test("independent branches can be reordered, dependent ones cannot", () => {
  const graph = tiramisu();
  const order = reorder(graph, "dip", -1)!;
  assert.deepEqual(schedule({ ...graph, order }).map((a) => a.id).slice(0, 3), ["whip", "dip", "fold"]);
  assert.equal(reorder(graph, "fold", -1), null);
});

test("removing a step hands its inputs to the step that used its result", () => {
  const graph = tiramisu();
  const next = dropStep(graph, "fold");
  assert.deepEqual(schedule(next).map((a) => a.action), ["whip", "dip", "layer", "refrigerate", "dust"]);
  assert.ok(next.edges.some((e) => e.from === "mascarpone" && e.to === "layer"));
  assert.ok(next.edges.some((e) => e.from === "cream" && e.to === "layer"));
});

test("steps can be written one per action", () => {
  const graph = tiramisu();
  assert.equal(writeRecipe(graph, { group: false }).quick.length, schedule(graph).length);
});

test("an ingredient with no amount is shared in words", () => {
  const start = withItems(item("Salt"), item("Flour"), item("Butter"));
  const first = applyAction(start, "mix", ["Salt", "Flour"]);
  const second = applyAction(first.graph, "whip", ["Salt", "Butter"]);
  assert.match(writeRecipe(second.graph).quick[0].text, /half the salt/i);
});

test("the simplified diagram drops in-between results but keeps the dish", () => {
  const shown = simplify(tiramisu());
  assert.deepEqual(shown.nodes.filter((n) => n.kind === "prep").map((n) => n.id), ["dish"]);
  assert.ok(shown.edges.some((e) => e.from === "whip" && e.to === "fold"));
});

test("things added to a pan one after another stay in that order", () => {
  const start = withItems(item("Oil"), item("Garlic"), item("Onion"), item("Rice"), item("Egg"));
  const oil = applyAction(start, "heat", ["Oil"]);
  const garlic = applyAction(oil.graph, "add", [oil.prepId, "Garlic"]);
  // Picked in either order, the pan is still the pan.
  const onion = applyAction(garlic.graph, "add", ["Onion", garlic.prepId]);
  const rice = applyAction(onion.graph, "add", [onion.prepId, "Rice"]);
  const egg = applyAction(rice.graph, "fry", ["Egg"]);
  const both = applyAction(egg.graph, "add", [rice.prepId, egg.prepId]);
  const graph = updateNode(both.graph, onion.actionNodeId, { params: { duration: "2", until: "soft" } });
  assert.deepEqual(writeRecipe(graph).quick.map((s) => s.text), [
    "Heat oil.",
    "Add garlic.",
    "Add onion, then cook for 2 minutes until soft.",
    "Add rice.",
    "Fry egg.",
    "Add the fried egg.",
  ]);
});
