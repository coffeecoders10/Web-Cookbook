import { Suspense } from "react";
import type { Metadata } from "next";
import { Builder } from "@/components/builder/builder";
import { getUser, requireUser } from "@/lib/auth/session";
import { sharedLibrary } from "@/lib/library/shared";

export const metadata: Metadata = { title: "New recipe" };

async function NewRecipe({ searchParams }: Pick<PageProps<"/recipes/new">, "searchParams">) {
  const { example } = await searchParams;
  // Visitors may try the example; a blank recipe needs an account.
  const user = example === undefined ? await requireUser() : await getUser();
  // Each request for the example is its own builder, even from this same route.
  return <Builder key={String(example)} custom={await sharedLibrary()} example={example !== undefined} visitor={!user} />;
}

export default function NewRecipePage({ searchParams }: PageProps<"/recipes/new">) {
  return (
    <Suspense fallback={<p className="muted" role="status">Setting out the board…</p>}>
      <NewRecipe searchParams={searchParams} />
    </Suspense>
  );
}
