import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Builder } from "@/components/builder/builder";
import { requireUser } from "@/lib/auth/session";
import { autoLayout, placeNew } from "@/lib/graph/layout";
import { starterGraph } from "@/lib/recipes/legacy";
import { sharedLibrary } from "@/lib/library/shared";
import { listRecipes } from "@/lib/recipes/repository";

export const metadata: Metadata = { title: "Edit recipe" };

async function EditRecipe({ params }: Pick<PageProps<"/recipes/[id]/edit">, "params">) {
  const { id } = await params;
  const user = await requireUser();
  const recipes = await listRecipes(user.userId);
  const recipe = recipes.find((r) => r.id === id);
  if (!recipe?.mine) notFound();
  const graph = recipe.graph ?? starterGraph(recipe);
  const manual = Object.keys(recipe.positions).length > 0;
  return (
    <Builder
      key={recipe.id}
      saved={{ id: recipe.id, updatedAt: recipe.updatedAt }}
      custom={await sharedLibrary()}
      original={recipe.original}
      initial={{
        title: recipe.title,
        servings: recipe.servings,
        notes: recipe.notes,
        tags: recipe.tags.join(", "),
        graph,
        positions: manual ? placeNew(graph, recipe.positions) : autoLayout(graph),
        manual,
      }}
    />
  );
}

export default function EditRecipePage({ params }: PageProps<"/recipes/[id]/edit">) {
  return (
    <Suspense fallback={<p className="muted" role="status">Opening the recipe…</p>}>
      <EditRecipe params={params} />
    </Suspense>
  );
}
