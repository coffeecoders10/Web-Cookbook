import { Suspense } from "react";
import type { Metadata } from "next";
import { CookbookIndex } from "@/components/cookbook-index";
import { requireUser } from "@/lib/auth/session";
import { listRecipes } from "@/lib/recipes/repository";
import { summarize } from "@/lib/recipes/search";

export const metadata: Metadata = { title: { absolute: "Cookbook" } };

async function Cookbook() {
  const user = await requireUser();
  const recipes = await listRecipes(user.userId);
  return <CookbookIndex owner={user.fullName.split(" ")[0]} recipes={recipes.map(summarize)} />;
}

export default function HomePage() {
  return (
    <Suspense fallback={<p className="muted" role="status">Opening your cookbook…</p>}>
      <Cookbook />
    </Suspense>
  );
}
