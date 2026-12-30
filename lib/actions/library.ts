"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "../auth/session";
import { cleanName, type Kind } from "../library/custom";
import { addWord } from "../library/shared";

/** Reachable by direct POST, so it authenticates and validates for itself. */
export async function addToLibrary(kind: Kind, name: string): Promise<{ error: string } | null> {
  await requireUser();
  if (kind !== "ingredient" && kind !== "action") return { error: "That could not be added." };
  const clean = cleanName(kind, name);
  if (!clean) return { error: "Use 2 to 40 letters for the name." };
  try {
    if (!(await addWord(kind, clean))) return { error: "The shared list is full." };
  } catch (error) {
    console.error(error);
    return { error: `Couldn't save “${clean}” for everyone. Check your connection and try again.` };
  }
  revalidatePath("/", "layout");
  return null;
}
