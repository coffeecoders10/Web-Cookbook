import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RecipeReader } from "@/components/recipe-reader";
import { requireUser } from "@/lib/auth/session";
import { getRecipe } from "@/lib/recipes/repository";

export async function generateMetadata({ params }: PageProps<"/recipes/[id]">): Promise<Metadata> {
  const { id } = await params;
  const user = await requireUser();
  const recipe = await getRecipe(user.userId, id);
  return { title: recipe?.title ?? "Recipe not found" };
}

async function Recipe({ params }: Pick<PageProps<"/recipes/[id]">, "params">) {
  const { id } = await params;
  const user = await requireUser();
  const recipe = await getRecipe(user.userId, id);
  if (!recipe) notFound();
  // Keyed so view, servings and crossed-off lines never carry between recipes.
  return <RecipeReader key={recipe.id} recipe={recipe} />;
}

export default function RecipePage({ params }: PageProps<"/recipes/[id]">) {
  return (
    <Suspense fallback={<p className="muted" role="status">Finding the recipe…</p>}>
      <Recipe params={params} />
    </Suspense>
  );
}
