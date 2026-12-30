import { Suspense } from "react";
import type { Metadata } from "next";
import { Pantry } from "@/components/pantry";
import { getUser } from "@/lib/auth/session";
import { listRecipes } from "@/lib/recipes/repository";
import { summarize } from "@/lib/recipes/search";

export const metadata: Metadata = { title: "By ingredient" };

async function Search() {
  const user = await getUser();
  const recipes = await listRecipes(user?.userId ?? null);
  return <Pantry recipes={recipes.map(summarize)} />;
}

export default function SearchPage() {
  return (
    <Suspense fallback={<p role="status">Opening the pantry…</p>}>
      <Search />
    </Suspense>
  );
}
