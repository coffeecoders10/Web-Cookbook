import { Suspense } from "react";
import type { Metadata } from "next";
import { RandomFeed } from "@/components/random-feed";
import { getUser } from "@/lib/auth/session";
import { listRecipes } from "@/lib/recipes/repository";
import { shuffle, summarize } from "@/lib/recipes/search";

export const metadata: Metadata = { title: "Random" };

async function Feed() {
  // Reading the session first makes this a per-request render, so the order can be random.
  const user = await getUser();
  const recipes = await listRecipes(user?.userId ?? null);
  return <RandomFeed recipes={shuffle(recipes.map(summarize))} />;
}

export default function RandomPage() {
  return (
    <Suspense fallback={<p role="status">Picking some recipes…</p>}>
      <Feed />
    </Suspense>
  );
}
