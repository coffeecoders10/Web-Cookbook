import { Suspense } from "react";
import type { Metadata } from "next";
import { CookbookIndex } from "@/components/cookbook-index";
import { getUser } from "@/lib/auth/session";
import { listRecipes } from "@/lib/recipes/repository";
import { summarize } from "@/lib/recipes/search";

export const metadata: Metadata = { title: { absolute: "Cookbook" } };

async function Cookbook() {
  const user = await getUser();
  const recipes = await listRecipes(user?.userId ?? null);
  return <CookbookIndex recipes={recipes.map(summarize)} />;
}

export default function HomePage() {
  return (
    <Suspense fallback={<p role="status">Opening the cookbook…</p>}>
      <Cookbook />
    </Suspense>
  );
}
