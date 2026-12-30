"use client";

import { useState } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { fold, matchIngredients, type RecipeSummary } from "@/lib/recipes/search";
import { CardList, RecipeCard } from "./recipe-card";
import styles from "./pantry.module.css";

/** Start from what is in the kitchen. */
export function Pantry({ recipes }: { recipes: RecipeSummary[] }) {
  const [query, setQuery] = useState("");
  const [have, setHave] = useState<string[]>([]);

  // Every ingredient the book uses, the most used first.
  const counts = new Map<string, number>();
  for (const name of recipes.flatMap((r) => r.ingredients)) counts.set(name, (counts.get(name) ?? 0) + 1);
  const all = [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)! || a.localeCompare(b));
  const offered = all.filter((n) => !have.includes(n) && fold(n).includes(fold(query.trim()))).slice(0, 18);
  const found = matchIngredients(recipes, have);

  const add = (name: string) => {
    setHave([...have, name]);
    setQuery("");
  };

  return (
    <div className={styles.layout}>
      <section className={`card ${styles.picker}`}>
        <h1 className="card-head">What have you got?</h1>
        {all.length === 0 ? (
          <p className="muted">There are no recipes to search yet. <Link href="/recipes/new">Add the first one</Link>.</p>
        ) : (
          <>
            <form
              className={styles.search}
              role="search"
              onSubmit={(e) => { e.preventDefault(); if (offered[0]) add(offered[0]); }}
            >
              <Search size={20} aria-hidden />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Type an ingredient" aria-label="Ingredient" autoComplete="off" />
            </form>
            {have.length > 0 && (
              <ul className={styles.chips} aria-label="Chosen ingredients">
                {have.map((n) => (
                  <li key={n}>
                    <button className={styles.chosen} onClick={() => setHave(have.filter((h) => h !== n))} aria-label={`Remove ${n}`}>
                      {n} <X size={16} aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <ul className={styles.chips} aria-label="Ingredients to choose">
              {offered.map((n) => <li key={n}><button className={styles.chip} onClick={() => add(n)}>{n}</button></li>)}
            </ul>
            {offered.length === 0 && <p className="muted">No recipe uses “{query.trim()}”.</p>}
          </>
        )}
      </section>

      <section aria-label="Matching recipes">
        <p className={styles.count} role="status">
          {!have.length ? "Choose an ingredient to see what you can cook." : `${found.length} ${found.length === 1 ? "recipe" : "recipes"}`}
        </p>
        <CardList>
          {found.map(({ recipe, used, missing }) => (
            <RecipeCard
              key={recipe.id}
              recipe={recipe}
              line={missing.length ? `Also needs ${missing.join(", ")}` : "You have everything it lists"}
              note={`Uses ${used.length} of yours`}
            />
          ))}
        </CardList>
      </section>
    </div>
  );
}
