import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RecipeEditor } from "@/components/recipe-editor";
import { requireUser } from "@/lib/auth/session";
import { listRecipes } from "@/lib/recipes/repository";
import { allTags } from "@/lib/recipes/search";

export const metadata: Metadata = { title: "Edit recipe" };

async function Editor({ params }: Pick<PageProps<"/recipes/[id]/edit">, "params">) {
  const { id } = await params;
  const user = await requireUser();
  const recipes = await listRecipes(user.userId);
  const recipe = recipes.find((r) => r.id === id);
  if (!recipe) notFound();
  return <RecipeEditor recipe={recipe} knownTags={allTags(recipes)} />;
}

export default function EditRecipePage({ params }: PageProps<"/recipes/[id]/edit">) {
  return (
    <Suspense fallback={<p className="muted" role="status">Opening the recipe…</p>}>
      <Editor params={params} />
    </Suspense>
  );
}
