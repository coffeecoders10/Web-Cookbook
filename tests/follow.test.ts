import { test } from "node:test";
import assert from "node:assert/strict";
import { tiramisu } from "../lib/graph/example.ts";
import { cardDiagram, finishedNodes, stages } from "../lib/graph/follow.ts";
import { addStep, materials } from "../lib/graph/form.ts";
import { addIngredient, makeIngredient } from "../lib/graph/ops.ts";
import { emptyGraph, type Graph } from "../lib/graph/types.ts";

const basket = (...names: string[]) =>
  names.reduce((g, name) => addIngredient(g, { ...makeIngredient(name), id: name }), emptyGraph());
const step = (g: Graph, part: string, action: string, items: string[]) => addStep(g, part, { action, items, params: {} });
const cards = (g: Graph) => stages(g).map((s) => s.steps.map((a) => a.action).sort());

test("a card holds everything that can be worked on at once", () => {
  let g = basket("Oil", "Eggs", "Rice", "Onion");
  g = step(g, "", "chop", ["Onion"]);
  g = step(g, "Scramble", "heat", ["Oil"]);
  g = step(g, "Scramble", "add", ["Eggs"]);
  g = step(g, "Steamed rice", "steam", ["Rice"]);
  const part = (name: string) => materials(g, "Mix").find((m) => m.part && m.name === name)!.id;
  g = step(g, "Mix", "mix", [part("Scramble"), part("Steamed rice")]);
  assert.deepEqual(cards(g), [["chop"], ["heat", "steam"], ["add"], ["mix"]]);
  assert.equal(stages(g)[0].ready, true);
});

test("steps with nothing in them make no card", () => {
  assert.deepEqual(stages(emptyGraph()), []);
  assert.deepEqual(cards(tiramisu()), [["whip"], ["dip", "fold"], ["layer"], ["refrigerate"], ["dust"]]);
});

test("a card draws only its own part of the graph, and fades what is ticked", () => {
  let g = basket("Oil", "Garlic", "Onion");
  g = step(g, "", "chop", ["Garlic"]);
  g = step(g, "", "chop", ["Onion"]);
  g = step(g, "", "heat", ["Oil"]);
  const [ready] = stages(g);
  const drawing = cardDiagram(g, ready.steps);
  // Two ingredients, two actions, two results; nothing from the pan.
  assert.equal(Object.keys(drawing.positions).length, 6);
  assert.ok(!drawing.positions.Oil);
  const [first] = ready.steps;
  assert.equal(finishedNodes(g, ready.steps, new Set([first.id])).length, 3);
  assert.equal(finishedNodes(g, ready.steps, new Set()).length, 0);
});

test("a dish is not started until what goes into it is made", () => {
  let g = basket("Oil", "Eggs", "Rice", "Garlic");
  g = step(g, "Steam rice", "steam", ["Rice"]);
  g = step(g, "Scrambled eggs", "heat", ["Oil"]);
  g = step(g, "Scrambled eggs", "add", ["Eggs"]);
  g = step(g, "Fried rice", "heat", ["Oil"]);
  g = step(g, "Fried rice", "add", ["Garlic"]);
  const part = (name: string) => materials(g, "Fried rice").find((m) => m.part && m.name === name)!.id;
  g = step(g, "Fried rice", "add", [part("Steam rice")]);
  g = step(g, "Fried rice", "add", [part("Scrambled eggs")]);
  assert.deepEqual(stages(g).map((s) => s.steps.map((a) => `${a.section}: ${a.action}`).sort()), [
    ["Scrambled eggs: heat", "Steam rice: steam"],
    ["Scrambled eggs: add"],
    ["Fried rice: heat"],
    ["Fried rice: add"],
    ["Fried rice: add"],
    ["Fried rice: add"],
  ]);
});
