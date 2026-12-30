import { test } from "node:test";
import assert from "node:assert/strict";
import { applyAction, addIngredient, makeIngredient } from "../lib/graph/ops.ts";
import { emptyGraph } from "../lib/graph/types.ts";
import { writeRecipe } from "../lib/graph/write.ts";
import { actionId, cleanName, isKnown } from "../lib/library/custom.ts";

const none = { ingredients: [], actions: [] };

test("added words are tidied, checked and not duplicated", () => {
  assert.equal(cleanName("action", "  double   boil "), "Double boil");
  assert.equal(cleanName("action", "<b>"), null);
  assert.equal(cleanName("ingredient", "x"), null);
  assert.ok(isKnown("action", "whisk", none));
  assert.ok(isKnown("ingredient", "pyaz", none));
  assert.ok(isKnown("action", "Double-boil", { ...none, actions: ["Double boil"] }));
  assert.ok(!isKnown("action", "Deglaze", none));
});

test("a recipe using an added action reads by its name", () => {
  const onion = makeIngredient("Onion", "onion");
  const { graph } = applyAction(addIngredient(emptyGraph(), onion), actionId("Double boil"), [onion.id]);
  assert.equal(writeRecipe(graph).quick[0].text, "Double boil onion.");
});
