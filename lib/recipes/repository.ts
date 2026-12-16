import "server-only";
import { cache } from "react";
import { createDocument, readDocument, writeDocument, type Document } from "../backbone/documents";
import { toRecipe } from "./model";
import type { Recipe } from "./types";

/**
 * A user's cookbook is a single document: `{ version: 2, recipes: [...] }`.
 * Version 2 entries hold a `graph`; version 1 (text) entries are still read as they are.
 * Writes replace the whole document, so entries are edited in their stored form:
 * anything this version does not understand is carried over, never dropped.
 */

function rawRecipes(doc: Document | null): unknown[] {
  if (!doc || doc.recipes === undefined) return [];
  // Refuse to write over a document whose shape we do not recognise.
  if (!Array.isArray(doc.recipes)) throw new Error("The stored cookbook is not in the expected format.");
  return doc.recipes;
}

const parse = (raw: unknown[]) => raw.flatMap((r) => toRecipe(r) ?? []);

/** Deduplicated per request. */
export const listRecipes = cache(async (userId: string): Promise<Recipe[]> =>
  parse(rawRecipes(await readDocument(userId))),
);

export async function getRecipe(userId: string, recipeId: string) {
  return (await listRecipes(userId)).find((r) => r.id === recipeId) ?? null;
}

// One write at a time per user, so two quick actions cannot overwrite each other.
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
export function updateRecipes(userId: string, change: (entries: Entry[]) => Entry[]) {
  return serialized(userId, async () => {
    const doc = await readDocument(userId);
    const recipes = change(rawRecipes(doc) as Entry[]);
    const next = { ...doc, version: 2, recipes };
    await (doc ? writeDocument(userId, next) : createDocument(userId, next));
  });
}

/** Ingredients this cook has added that the library does not have. */
export function customIngredients(recipes: Recipe[]): string[] {
  const names = recipes.flatMap((r) =>
    (r.graph?.nodes ?? []).flatMap((n) => (n.kind === "ingredient" && !n.ref ? [n.name] : [])),
  );
  return [...new Map(names.map((n) => [n.toLowerCase(), n])).values()].sort((a, b) => a.localeCompare(b));
}
