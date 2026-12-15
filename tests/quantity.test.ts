import { test } from "node:test";
import assert from "node:assert/strict";
import { formatQuantity, parseLine, toLine } from "../lib/recipes/quantity.ts";
import type { Ingredient } from "../lib/recipes/types.ts";

/** What the server stores: the typed line, divided down to one serving. */
function stored(line: string, servings: number): Ingredient {
  const p = parseLine(line);
  return {
    ...p,
    id: "x",
    prep: "",
    substitute: "",
    amount: p.amount === null ? null : p.amount / servings,
    amountMax: p.amountMax === null ? null : p.amountMax / servings,
  };
}

test("reads quantity, unit and name", () => {
  const cases: [string, number | null, string, string, string][] = [
    ["60 g mascarpone", 60, "g", "mascarpone", ""],
    ["60g mascarpone", 60, "g", "mascarpone", ""],
    ["Mascarpone — 60 g", 60, "g", "Mascarpone", ""],
    ["2 tablespoons of olive oil", 2, "tbsp", "olive oil", ""],
    ["1 1/2 cups flour", 1.5, "cup", "flour", ""],
    ["½ tsp salt", 0.5, "tsp", "salt", ""],
    ["3 ladyfingers", 3, "", "ladyfingers", ""],
    ["- 2 cloves garlic", 2, "clove", "garlic", ""],
    ["salt, to taste", null, "", "salt", "to taste"],
    ["Cocoa powder — as needed", null, "", "Cocoa powder", "as needed"],
    ["2% milk", null, "", "2% milk", ""],
    ["a pinch of saffron", null, "", "a pinch of saffron", ""],
  ];
  for (const [line, amount, unit, name, qualifier] of cases) {
    const p = parseLine(line);
    assert.deepEqual([p.amount, p.unit, p.name, p.qualifier], [amount, unit, name, qualifier], line);
  }
});

test("scales from one serving", () => {
  const show = (line: string, from: number, to: number) => formatQuantity(stored(line, from), to);
  assert.equal(show("60 g mascarpone", 1, 3), "180 g");
  assert.equal(show("3 ladyfingers", 2, 1), "1 ½");
  assert.equal(show("1 cup rice", 3, 1), "⅓ cup");
  assert.equal(show("1 cup rice", 3, 6), "2 cups");
  assert.equal(show("2-3 cloves garlic", 2, 4), "4–6 cloves");
  assert.equal(show("1 tsp salt", 4, 1), "¼ tsp");
  assert.equal(show("250 ml stock", 4, 3), "188 ml");
  assert.equal(show("cocoa, as needed", 2, 8), "");
});

test("editing never changes a saved quantity", () => {
  const lines = ["60 g mascarpone", "1 cup rice", "2/3 cup milk", "1 1/8 tsp salt", "2-3 cloves garlic",
    "0.7 kg potatoes", "7 eggs", "salt, to taste", "2 sprigs thyme, for garnish", "1 can tomatoes"];
  for (const line of lines) {
    for (const servings of [1, 2, 3, 7, 12]) {
      const first = stored(line, servings);
      const again = stored(toLine(first, servings), servings);
      assert.equal(again.name, first.name, line);
      assert.equal(again.unit, first.unit, line);
      assert.equal(again.qualifier, first.qualifier, line);
      assert.ok(Math.abs((again.amount ?? 0) - (first.amount ?? 0)) < 1e-4, `${line} @ ${servings}`);
    }
  }
});
