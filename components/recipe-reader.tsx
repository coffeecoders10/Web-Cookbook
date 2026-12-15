"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { ToggleGroup } from "radix-ui";
import { ChevronLeft, Heart, Pencil } from "lucide-react";
import { setFavorite } from "@/lib/actions/recipes";
import { formatQuantity } from "@/lib/recipes/quantity";
import type { Recipe } from "@/lib/recipes/types";
import { Servings } from "./servings";
import styles from "./recipe-reader.module.css";

type View = "quick" | "detailed";

/** Both views and every serving size are derived from the one recipe. */
export function RecipeReader({ recipe }: { recipe: Recipe }) {
  const [view, setView] = useState<View>("quick");
  const [servings, setServings] = useState(recipe.servings);
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const [favorite, setOptimisticFavorite] = useOptimistic(recipe.favorite);
  const [error, setError] = useState("");
  const [, startTransition] = useTransition();

  const detailed = view === "detailed";
  const editHref = `/recipes/${recipe.id}/edit`;
  const hasDetail =
    Boolean(recipe.notes) ||
    recipe.ingredients.some((i) => i.prep || i.substitute) ||
    recipe.steps.some((s) => s.detail);

  const toggle = (key: string) =>
    setDone((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const toggleFavorite = () =>
    startTransition(async () => {
      setError("");
      setOptimisticFavorite(!favorite);
      try {
        const failure = await setFavorite(recipe.id, !favorite);
        if (failure) setError(failure.error);
      } catch (e) {
        unstable_rethrow(e);
        setError("Couldn’t save that. Check your connection and try again.");
      }
    });

  return (
    <article>
      <div className={`${styles.top} no-print`}>
        <Link href="/" className={`button-quiet ${styles.back}`}>
          <ChevronLeft size={20} aria-hidden /> All recipes
        </Link>
        <div className={styles.actions}>
          <button className="icon-button" onClick={toggleFavorite} aria-pressed={favorite} aria-label="Favorite">
            <Heart size={20} fill={favorite ? "currentColor" : "none"} aria-hidden />
          </button>
          <Link href={editHref} className="icon-button" aria-label="Edit recipe">
            <Pencil size={20} aria-hidden />
          </Link>
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      <header className={styles.header}>
        <h1 className={styles.title}>{recipe.title}</h1>
        {recipe.tags.length > 0 && <p className="muted">{recipe.tags.join(", ")}</p>}
      </header>

      <div className={`${styles.controls} no-print`}>
        <ToggleGroup.Root
          type="single"
          value={view}
          onValueChange={(v) => v && setView(v as View)}
          className={styles.views}
          aria-label="Recipe view"
        >
          <ToggleGroup.Item value="quick" className={styles.view}>Quick</ToggleGroup.Item>
          <ToggleGroup.Item value="detailed" className={styles.view}>Detailed</ToggleGroup.Item>
        </ToggleGroup.Root>
      </div>

      {detailed && !hasDetail && (
        <p className={`muted ${styles.nodetail}`}>
          No extra detail written yet. <Link href={editHref}>Add some</Link>
        </p>
      )}

      <div className={styles.body}>
        {recipe.ingredients.length > 0 && (
          <section className={styles.ingredients} aria-labelledby={`in-${recipe.id}`}>
            <div className={styles.ingredientsHead}>
              <h2 id={`in-${recipe.id}`} className={styles.heading}>Ingredients</h2>
              {recipe.ingredients.some((i) => i.amount !== null) && (
                <div className="no-print">
                  <Servings value={servings} onChange={setServings} />
                </div>
              )}
            </div>
            <ul>
              {recipe.ingredients.map((ingredient) => {
                const key = `i:${ingredient.id}`;
                const quantity = formatQuantity(ingredient, servings);
                return (
                  <li key={ingredient.id}>
                    <button className={styles.ingredient} aria-pressed={done.has(key)} onClick={() => toggle(key)}>
                      <span className={styles.quantity}>{quantity || ingredient.qualifier}</span>
                      <span className={styles.what}>
                        <span className={styles.strike}>
                          {ingredient.name}
                          {detailed && ingredient.prep && `, ${ingredient.prep}`}
                        </span>
                        {quantity && ingredient.qualifier && <span className={styles.aside}>{ingredient.qualifier}</span>}
                        {detailed && ingredient.substitute && (
                          <span className={styles.aside}>Instead: {ingredient.substitute}</span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {recipe.steps.length > 0 && (
          <section className={styles.method} aria-labelledby={`st-${recipe.id}`}>
            <h2 id={`st-${recipe.id}`} className={styles.heading}>Steps</h2>
            <ol>
              {recipe.steps.map((step, index) => {
                const key = `s:${step.id}`;
                return (
                  <li key={step.id}>
                    <button className={styles.step} aria-pressed={done.has(key)} onClick={() => toggle(key)}>
                      <span className={styles.number} aria-hidden>{index + 1}</span>
                      <span>
                        <span className={`${styles.instruction} ${styles.strike}`}>{step.text}</span>
                        {detailed && step.detail && <span className={styles.detail}>{step.detail}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        )}
      </div>

      {detailed && recipe.notes && (
        <section className={styles.notes} aria-labelledby={`no-${recipe.id}`}>
          <h2 id={`no-${recipe.id}`} className={styles.heading}>Notes</h2>
          <p>{recipe.notes}</p>
        </section>
      )}

      {recipe.ingredients.length === 0 && recipe.steps.length === 0 && (
        <p className={`muted ${styles.nodetail}`}>
          Just a name so far. <Link href={editHref}>Add ingredients and steps</Link>
        </p>
      )}
    </article>
  );
}
