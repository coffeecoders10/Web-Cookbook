import { Suspense } from "react";
import type { Metadata } from "next";
import { RecipeEditor } from "@/components/recipe-editor";
import { requireUser } from "@/lib/auth/session";
import { listRecipes } from "@/lib/recipes/repository";
import { allTags } from "@/lib/recipes/search";

export const metadata: Metadata = { title: "New recipe" };

async function Editor() {
  const user = await requireUser();
  const recipes = await listRecipes(user.userId);
  return <RecipeEditor knownTags={allTags(recipes)} />;
}

export default function NewRecipePage() {
  return (
    <Suspense fallback={<p className="muted" role="status">Getting a blank page…</p>}>
      <Editor />
    </Suspense>
  );
}
