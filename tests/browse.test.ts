import assert from "node:assert/strict";
import { test } from "node:test";
import { tiramisu } from "../lib/graph/example.ts";
import { writeRecipe } from "../lib/graph/write.ts";
import { matchIngredients, shuffle, type RecipeSummary } from "../lib/recipes/search.ts";

const recipe = (title: string, ...ingredients: string[]): RecipeSummary =>
  ({ id: title, title, tags: [], favorite: false, status: "", ingredients });

test("ingredient search ranks by what is used, then by what is missing", () => {
  const found = matchIngredients(
    [recipe("Toast", "Bread"), recipe("Omelette", "Egg", "Butter", "Chive"), recipe("Fried egg", "Egg", "Butter")],
    ["egg", "Butter"],
  );
  assert.deepEqual(found.map((m) => m.recipe.title), ["Fried egg", "Omelette"]);
  assert.deepEqual(found[1].missing, ["Chive"]);
  assert.deepEqual(matchIngredients([recipe("Toast", "Bread")], []), []);
});

test("shuffle keeps every item", () => {
  assert.deepEqual(shuffle([1, 2, 3, 4], () => 0).toSorted(), [1, 2, 3, 4]);
});

test("amounts can be written inside the steps", () => {
  const text = writeRecipe(tiramisu(), { amounts: true }).quick.map((s) => s.text).join(" ");
  assert.match(text, /300 ml heavy cream/);
  assert.doesNotMatch(writeRecipe(tiramisu()).quick.map((s) => s.text).join(" "), /300 ml/);
});
