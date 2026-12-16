import { Suspense } from "react";
import type { Metadata } from "next";
import { Builder } from "@/components/builder/builder";
import { requireUser } from "@/lib/auth/session";
import { customIngredients, listRecipes } from "@/lib/recipes/repository";

export const metadata: Metadata = { title: "New recipe" };

async function NewRecipe({ searchParams }: Pick<PageProps<"/recipes/new">, "searchParams">) {
  const { example } = await searchParams;
  const user = await requireUser();
  const recipes = await listRecipes(user.userId);
  // Each request for the example is its own builder, even from this same route.
  return <Builder key={String(example)} custom={customIngredients(recipes)} example={example !== undefined} />;
}

export default function NewRecipePage({ searchParams }: PageProps<"/recipes/new">) {
  return (
    <Suspense fallback={<p className="muted" role="status">Setting out the board…</p>}>
      <NewRecipe searchParams={searchParams} />
    </Suspense>
  );
}
