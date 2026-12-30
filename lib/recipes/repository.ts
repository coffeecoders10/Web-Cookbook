import "server-only";
import { cache } from "react";
import { createDocument, readDocument, writeDocument, type Document } from "../backbone/documents";
import { toRecipe } from "./model";
import type { Recipe } from "./types";

/**
 * Everyone's recipes live in one shared document: `{ version: 2, recipes: [...] }`.
 * Each entry records its `ownerId` and who has `favoritedBy` it.
 * Version 2 entries hold a `graph`; version 1 (text) entries are still read as they are.
 * Writes replace the whole document, so entries are edited in their stored form:
 * anything this version does not understand is carried over, never dropped.
 */

/** Row id of the shared cookbook. User ids are UUIDs, so it cannot collide with one. */
const SHARED = "shared-cookbook";

function rawRecipes(doc: Document | null): unknown[] {
  if (!doc || doc.recipes === undefined) return [];
  // Refuse to write over a document whose shape we do not recognise.
  if (!Array.isArray(doc.recipes)) throw new Error("The stored cookbook is not in the expected format.");
  return doc.recipes;
}

/** Deduplicated per request. */
export const listRecipes = cache(async (viewerId: string | null): Promise<Recipe[]> =>
  rawRecipes(await readDocument(SHARED)).flatMap((r) => toRecipe(r, viewerId) ?? []),
);

export async function getRecipe(viewerId: string | null, recipeId: string) {
  return (await listRecipes(viewerId)).find((r) => r.id === recipeId) ?? null;
}

// One write at a time per document, so two quick actions cannot overwrite each other.
// Holds within one server instance; Backbone itself has no locking.
const queues = new Map<string, Promise<unknown>>();

function serialized<T>(key: string, task: () => Promise<T>): Promise<T> {
  const run = (queues.get(key) ?? Promise.resolve()).then(task, task);
  const settled = run.then(() => {}, () => {});
  queues.set(key, settled);
  settled.then(() => {
    if (queues.get(key) === settled) queues.delete(key);
  });
  return run;
}

export type Entry = Record<string, unknown> & { id: string };

/** Read, apply `change` to the stored entries, write back. */
export function updateRecipes(change: (entries: Entry[]) => Entry[]) {
  return serialized(SHARED, async () => {
    const doc = await readDocument(SHARED);
    const recipes = change(rawRecipes(doc) as Entry[]);
    const next = { ...doc, version: 2, recipes };
    await (doc ? writeDocument(SHARED, next) : createDocument(SHARED, next));
  });
}

/**
 * Copy a cook's recipes from their old private document into the shared cookbook.
 * Runs once: the private document is kept, and marked so deleted recipes stay deleted.
 */
export function shareRecipes(userId: string) {
  return serialized(userId, async () => {
    const doc = await readDocument(userId);
    if (!doc || doc.sharedAt) return;
    const own = (rawRecipes(doc) as (Entry | null)[]).filter((e) => e !== null);
    if (own.length) {
      await updateRecipes((entries) => {
        const present = new Set(entries.map((e) => e?.id));
        const added = own
          .filter((e) => !present.has(e.id))
          .map(({ favorite, ...e }) => ({ ...e, ownerId: userId, favoritedBy: favorite === true ? [userId] : [] }));
        return [...entries, ...added];
      });
    }
    await writeDocument(userId, { ...doc, sharedAt: new Date().toISOString() });
  });
}

/** Read one shared document, apply `change`, write it back. `null` means leave it alone. */
export function updateDocument(id: string, change: (doc: Document | null) => Document | null) {
  return serialized(id, async () => {
    const doc = await readDocument(id);
    const next = change(doc);
    if (next) await (doc ? writeDocument(id, next) : createDocument(id, next));
  });
}

/** Ingredients written into recipes that the built-in library does not have. */
export function customIngredients(recipes: Recipe[]): string[] {
  const names = recipes.flatMap((r) =>
    (r.graph?.nodes ?? []).flatMap((n) => (n.kind === "ingredient" && !n.ref ? [n.name] : [])),
  );
  return [...new Map(names.map((n) => [n.toLowerCase(), n])).values()].sort((a, b) => a.localeCompare(b));
}
