import { test } from "node:test";
import assert from "node:assert/strict";
import { addStep, itemsOf, materials, outline, removeStep, renamePart, swapSteps, updateStep } from "../lib/graph/form.ts";
import { addIngredient, makeIngredient } from "../lib/graph/ops.ts";
import { toGraph } from "../lib/graph/parse.ts";
import { readIngredient, readStep } from "../lib/graph/typed.ts";
import { emptyGraph, type Graph } from "../lib/graph/types.ts";
import { validate } from "../lib/graph/validate.ts";
import { writeRecipe } from "../lib/graph/write.ts";

const basket = (...names: string[]) =>
  names.reduce((g, name) => addIngredient(g, { ...makeIngredient(name), id: name }), emptyGraph());
const step = (g: Graph, part: string, action: string, items: string[] = [], after?: string | null) =>
  addStep(g, part, { action, items, params: {} }, after);
const said = (g: Graph) => writeRecipe(g, { group: false }).quick.map((s) => s.text);
const main = (g: Graph) => outline(g).parts.at(-1)!.steps;
const result = (g: Graph, part: string) => materials(g, "").find((m) => m.part && m.name === part)!.id;

function friedRice(): Graph {
  let g = basket("Oil", "Garlic", "Onion", "Rice", "Egg", "Soy sauce");
  g = step(g, "", "chop", ["Onion"]);
  g = step(g, "", "heat", ["Oil"]);
  g = step(g, "", "add", ["Garlic"]);
  g = step(g, "", "add", [materials(g, "").find((m) => m.name === "Chopped onion")!.id]);
  g = step(g, "Scrambled egg", "heat", ["Oil"]);
  g = step(g, "Scrambled egg", "fry", ["Egg"]);
  g = step(g, "", "add", ["Rice"]);
  return step(g, "", "add", [result(g, "Scrambled egg")]);
}

test("parts are cooked in turn and one goes into another", () => {
  const g = friedRice();
  assert.deepEqual(said(g), [
    "Chop onion.",
    "Heat half the oil.",
    "Add egg, then fry.",
    "Heat half the oil.",
    "Add garlic.",
    "Add onion.",
    "Add rice.",
    "Add the scrambled egg.",
  ]);
  assert.deepEqual(validate(g).filter((p) => p.level === "error"), []);
  assert.deepEqual(toGraph(JSON.parse(JSON.stringify(g))), g);
});

test("a step can go in between, and the steps after it follow on", () => {
  let g = friedRice();
  g = step(g, "", "add", ["Soy sauce"], main(g)[1].id);
  assert.deepEqual(said(g).slice(3), ["Heat half the oil.", "Add garlic.", "Add soy sauce.", "Add onion.", "Add rice.", "Add the scrambled egg."]);
  g = step(g, "", "toast", ["Rice"]);
  g = step(g, "", "simmer", [], null);
  assert.equal(main(g)[0].action, "simmer");
  assert.equal(main(g)[1].action, "heat");
});

test("adding to a part that is already used keeps it flowing into the dish", () => {
  let g = friedRice();
  g = step(g, "Scrambled egg", "rest");
  assert.equal(said(g)[3], "Rest.");
  assert.equal(said(g).at(-1), "Add the scrambled egg.");
  g = renamePart(g, "Scrambled egg", "Omelette");
  assert.equal(said(g).at(-1), "Add the omelette.");
});

test("steps can be changed, swapped and removed", () => {
  let g = friedRice();
  const [, garlic, onion] = main(g);
  g = swapSteps(g, garlic.id, onion.id);
  assert.deepEqual(said(g).slice(4, 6), ["Add onion.", "Add garlic."]);
  g = updateStep(g, garlic.id, { action: "add", items: ["Soy sauce"], params: { duration: "2" } });
  assert.deepEqual(itemsOf(g, garlic.id), ["Soy sauce"]);
  g = removeStep(g, garlic.id);
  assert.deepEqual(said(g).slice(3), ["Heat half the oil.", "Add garlic.", "Add rice.", "Add the scrambled egg."]);
  // Undoing the chopping leaves the raw onion where the chopped one was.
  const fresh = friedRice();
  g = removeStep(fresh, outline(fresh).prep[0].id);
  assert.ok(said(g).includes("Add onion."));
  assert.ok(!said(g).includes("Chop onion."));
});

test("a typed sentence fills in a step", () => {
  const have = materials(basket("Olive oil", "Onion", "Tomato"), "");
  assert.deepEqual(readStep("Add the onions and cook till soft", have), { action: "add", items: ["Onion"], params: { until: "soft" } });
  assert.deepEqual(readStep("fry tomatoes in oil on medium heat for 2 mins", have), {
    action: "fry", items: ["Olive oil", "Tomato"], params: { duration: "2 mins", heat: "medium" },
  });
});

test("a typed ingredient carries its amount", () => {
  assert.deepEqual(readIngredient("2 cups rice"), { name: "rice", amount: 2, unit: "cup" });
  assert.deepEqual(readIngredient("200g of paneer"), { name: "paneer", amount: 200, unit: "g" });
  assert.deepEqual(readIngredient("3 eggs"), { name: "eggs", amount: 3, unit: "" });
  assert.deepEqual(readIngredient("salt"), { name: "salt", amount: null, unit: "" });
});

/** An egg fry: several things chopped in one go. */
function chopped(): Graph {
  let g = basket("Onion", "Red chilli", "Garlic");
  g = { ...g, nodes: g.nodes.map((n) => (n.kind === "ingredient" && n.name === "Red chilli" ? { ...n, quantity: { ...n.quantity, amount: 2 } } : n)) };
  return step(g, "", "chop", ["Onion", "Red chilli"]);
}
const measured = (g: Graph) => writeRecipe(g, { group: false, amounts: true }).quick.map((s) => s.text);

test("things chopped together are used one by one, and whole", () => {
  let g = chopped();
  assert.deepEqual(measured(g), ["Chop onion.", "Chop 2 red chillies."]);
  const chilli = materials(g, "").find((m) => m.name === "Chopped red chilli")!;
  g = step(g, "", "add", [chilli.id]);
  // No share of it: the step takes all the chopped chilli.
  assert.equal(measured(g).at(-1), "Add red chilli.");
  assert.ok(!said(g).join().includes("1 red chilli"));
  assert.deepEqual(validate(g).filter((p) => p.level === "error"), []);
  // Brief words for a reader still read as one step.
  assert.equal(writeRecipe(g).quick[0].text, "Chop onion and red chilli.");
});

test("chopping after a step was written gives that step the chopped one", () => {
  let g = basket("Garlic");
  g = step(g, "", "add", ["Garlic"]);
  g = step(g, "", "chop", ["Garlic"]);
  assert.deepEqual(said(g), ["Chop garlic.", "Add garlic."]);
  assert.equal(g.edges.filter((e) => e.from === "Garlic").length, 1);
});

test("whisking makes a new ingredient, so all of it can go in the pan", () => {
  let g = basket("Oil", "Eggs", "Salt");
  g = addIngredient(g, makeIngredient("unused"));
  g = step(g, "", "whisk", ["Eggs"]);
  const whisked = materials(g, "").find((m) => m.name === "Whisked eggs")!.id;
  assert.ok(!materials(g, "").some((m) => m.id === "Eggs"));
  g = step(g, "", "heat", ["Oil"]);
  g = step(g, "", "fry", [whisked]);
  assert.deepEqual(said(g), ["Whisk eggs.", "Heat oil.", "Add the whisked eggs, then fry."]);
  assert.equal(outline(g).prep.length, 1);

  // Taking the whisking out hands everything that went in to the next step.
  let mixed = step(basket("Eggs", "Salt"), "", "whisk", ["Eggs", "Salt"]);
  mixed = step(mixed, "", "fry", [materials(mixed, "").find((m) => m.name === "Whisked eggs")!.id]);
  mixed = removeStep(mixed, outline(mixed).prep[0].id);
  assert.deepEqual(said(mixed), ["Fry eggs and salt."]);
});

test("named cards build on one another, however deep", () => {
  let g = basket("Eggs", "Rice", "Peas", "Onion", "Chilli");
  g = addStep(g, "", { action: "mix", items: ["Onion", "Chilli"], params: {}, name: "Masala paste" });
  const paste = materials(g, "").find((m) => m.name === "Masala paste")!.id;
  g = step(g, "Fried rice", "fry", [paste]);
  g = step(g, "Scramble", "fry", ["Eggs"]);
  g = step(g, "Steamed rice", "steam", ["Rice"]);
  const card = (name: string, from: string) => materials(g, from).find((m) => m.part && m.name === name)!.id;
  g = step(g, "Egg rice", "mix", [card("Scramble", "Egg rice"), card("Steamed rice", "Egg rice")]);
  g = step(g, "Fried rice", "add", [card("Egg rice", "Fried rice")]);
  // Each card comes after everything it takes in.
  assert.deepEqual(outline(g).parts.map((p) => p.name).filter(Boolean), ["Scramble", "Steamed rice", "Egg rice", "Fried rice"]);
  assert.deepEqual(said(g), [
    "Mix onion and chilli.", "Fry eggs.", "Steam rice.", "Mix the scramble and the steamed rice.",
    "Fry the masala paste.", "Add the egg rice.",
  ]);
  // What a card was made from cannot take it back in.
  assert.ok(!materials(g, "Scramble").some((m) => m.name === "Fried rice"));
  assert.deepEqual(validate(g).filter((p) => p.level === "error"), []);
});
