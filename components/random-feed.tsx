"use client";

import { useState } from "react";
import Link from "next/link";
import { Shuffle } from "lucide-react";
import { shuffle, type RecipeSummary } from "@/lib/recipes/search";
import { CardList, RecipeCard } from "./recipe-card";
import styles from "./random-feed.module.css";

const PAGE = 8;

/** For when nothing is in mind: recipes in no particular order. */
export function RandomFeed({ recipes }: { recipes: RecipeSummary[] }) {
  const [order, setOrder] = useState(recipes);
  const [count, setCount] = useState(PAGE);
  // What was favorited or edited since the shuffle still shows.
  const current = new Map(recipes.map((r) => [r.id, r]));

  return (
    <div className={styles.column}>
      <div className={styles.head}>
        <h1>Something random</h1>
        {recipes.length > 1 && (
          <button className="button" onClick={() => { setOrder(shuffle(recipes)); setCount(PAGE); }}>
            <Shuffle size={18} aria-hidden /> Shuffle again
          </button>
        )}
      </div>
      {recipes.length === 0 && (
        <p className={`card ${styles.empty}`}>No recipes yet. <Link href="/recipes/new">Add the first recipe</Link>.</p>
      )}
      <CardList>
        {order.slice(0, count).flatMap((r) => {
          const recipe = current.get(r.id);
          return recipe ? [<RecipeCard key={recipe.id} recipe={recipe} line={recipe.ingredients.join(", ")} />] : [];
        })}
      </CardList>
      {count < order.length && (
        <button className={`button-quiet ${styles.more}`} onClick={() => setCount(count + PAGE)}>Show more</button>
      )}
    </div>
  );
}
