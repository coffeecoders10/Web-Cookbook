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

async function change(apply: (entries: Entry[]) => Entry[]): Promise<ActionError | null> {
  const { userId } = await requireUser();
  try {
    await updateRecipes(userId, apply);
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

export type Saved = { id: string; updatedAt: string };

/** Saves without leaving the builder, so the cook can carry on. */
export async function saveRecipe(draft: RecipeDraft, existing?: Saved): Promise<ActionError | Saved> {
  const result = fromDraft(draft);
  if ("error" in result) return result;

  const id = existing ? String(existing.id) : randomUUID();
  const now = new Date().toISOString();

  const failure = await change((entries) => {
    if (!existing) {
      if (entries.length >= LIMITS.recipes) throw new UserError("Your cookbook is full.");
      return [...entries, { ...result.content, id, favorite: false, createdAt: now, updatedAt: now }];
    }
    const index = find(entries, id);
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
  const failure = await change((entries) => entries.toSpliced(find(entries, String(id)), 1));
  if (failure) return failure;
  redirect("/", RedirectType.replace);
}

/** Favoriting is not an edit, so `updatedAt` stays put. */
export async function setFavorite(id: string, favorite: boolean): Promise<ActionError | null> {
  return change((entries) => {
    const index = find(entries, String(id));
    return entries.with(index, { ...entries[index], favorite: favorite === true });
  });
}
