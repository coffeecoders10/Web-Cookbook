"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { requireUser } from "../auth/session";
import { fromDraft } from "../recipes/model";
import { updateRecipes, type Entry } from "../recipes/repository";
import { LIMITS, type RecipeDraft } from "../recipes/types";

/** Reachable by direct POST: each action authenticates and validates for itself. */

export type ActionError = { error: string };

class UserError extends Error {}

async function change(apply: (entries: Entry[], userId: string) => Entry[]): Promise<ActionError | null> {
  const { userId } = await requireUser();
  try {
    await updateRecipes((entries) => apply(entries, userId));
  } catch (error) {
    if (error instanceof UserError) return { error: error.message };
    console.error(error);
    return { error: "Couldn't reach your cookbook. Nothing was changed; try again." };
  }
  revalidatePath("/", "layout");
  return null;
}

function find(entries: Entry[], id: string) {
  const index = entries.findIndex((e) => e?.id === id);
  if (index < 0) throw new UserError("This recipe no longer exists.");
  return index;
}

/** Only the cook who added a recipe may change or remove it. */
function findOwn(entries: Entry[], id: string, userId: string) {
  const index = find(entries, id);
  if (entries[index].ownerId !== userId) throw new UserError("Only the cook who added this recipe can change it.");
  return index;
}

export type Saved = { id: string; updatedAt: string };

/** Saves without leaving the builder, so the cook can carry on. */
export async function saveRecipe(draft: RecipeDraft, existing?: Saved): Promise<ActionError | Saved> {
  const result = fromDraft(draft);
  if ("error" in result) return result;

  const id = existing ? String(existing.id) : randomUUID();
  const now = new Date().toISOString();

  const failure = await change((entries, userId) => {
    if (!existing) {
      if (entries.length >= LIMITS.recipes) throw new UserError("Your cookbook is full.");
      return [...entries, { ...result.content, id, ownerId: userId, favoritedBy: [], createdAt: now, updatedAt: now }];
    }
    const index = findOwn(entries, id, userId);
    if (String(entries[index].updatedAt ?? "") !== existing.updatedAt) {
      throw new UserError(
        "This recipe was changed somewhere else. Open it again in a new tab before saving over it.",
      );
    }
    // The spread keeps a text recipe's original ingredients and steps beside its graph.
    return entries.with(index, { ...entries[index], ...result.content, updatedAt: now });
  });

  return failure ?? { id, updatedAt: now };
}

export async function deleteRecipe(id: string): Promise<ActionError> {
  const failure = await change((entries, userId) =>
    entries.toSpliced(findOwn(entries, String(id), userId), 1),
  );
  if (failure) return failure;
  redirect("/", RedirectType.replace);
}

/** Favoriting is not an edit, so `updatedAt` stays put. */
export async function setFavorite(id: string, favorite: boolean): Promise<ActionError | null> {
  return change((entries, userId) => {
    const index = find(entries, String(id));
    const others = [entries[index].favoritedBy].flat().filter((u) => typeof u === "string" && u !== userId);
    const favoritedBy = favorite === true ? [...others, userId] : others;
    return entries.with(index, { ...entries[index], favoritedBy });
  });
}
