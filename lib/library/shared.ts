import "server-only";
import { readDocument, type Document } from "../backbone/documents";
import { customIngredients, listRecipes, updateDocument } from "../recipes/repository";
import { cleanName, CUSTOM_LIMIT, isKnown, type Custom, type Kind } from "./custom";

/** Row id of the shared word list, beside the shared cookbook. */
const ROW = "shared-library";

function toCustom(doc: Document | null): Custom {
  const names = (kind: Kind, value: unknown) =>
    (Array.isArray(value) ? value : []).flatMap((v) => cleanName(kind, v) ?? []);
  return { ingredients: names("ingredient", doc?.ingredients), actions: names("action", doc?.actions) };
}

const sorted = (names: string[]) =>
  [...new Map(names.map((n) => [n.toLowerCase(), n])).values()].sort((a, b) => a.localeCompare(b));

/** Everything cooks have added, including ingredients already written into recipes. */
export async function sharedLibrary(): Promise<Custom> {
  const [doc, recipes] = await Promise.all([readDocument(ROW), listRecipes(null)]);
  const added = toCustom(doc);
  return {
    ingredients: sorted([...added.ingredients, ...customIngredients(recipes)]),
    actions: sorted(added.actions),
  };
}

/** Add a word for everyone. Adding one that exists does nothing. Returns false when full. */
export async function addWord(kind: Kind, name: string): Promise<boolean> {
  const key = kind === "action" ? "actions" : "ingredients";
  let full = false;
  await updateDocument(ROW, (doc) => {
    const custom = toCustom(doc);
    if (isKnown(kind, name, custom)) return null;
    full = custom[key].length >= CUSTOM_LIMIT;
    return full ? null : { ...doc, [key]: [...custom[key], name] };
  });
  return !full;
}
