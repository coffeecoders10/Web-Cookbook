"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { AlertDialog, ToggleGroup } from "radix-ui";
import { ChevronLeft, Heart, Pencil, Trash2 } from "lucide-react";
import { deleteRecipe, setFavorite } from "@/lib/actions/recipes";
import { autoLayout } from "@/lib/graph/layout";
import { writeRecipe, type Written } from "@/lib/graph/write";
import { formatQuantity } from "@/lib/recipes/quantity";
import type { Original, Recipe } from "@/lib/recipes/types";
import { Servings } from "./servings";
import { WrittenRecipe } from "./written-recipe";
import styles from "./recipe-reader.module.css";

const Canvas = dynamic(() => import("./graph/canvas"), {
  ssr: false,
  loading: () => <p className="muted" role="status">Drawing the graph…</p>,
});

type View = "quick" | "detailed" | "graph";

/** A recipe written as text, shaped like a generated one. */
function fromOriginal({ ingredients, steps }: Original, servings: number): Written {
  return {
    ingredients: ingredients.map((i) => ({
      id: i.id,
      name: i.name,
      quantity: [formatQuantity(i, servings), i.qualifier].filter(Boolean).join(", "),
      prep: [i.prep, i.substitute && `or ${i.substitute}`].filter(Boolean).join(", "),
    })),
    ratios: [],
    quick: steps.map((s) => ({ id: s.id, text: s.text })),
    detailed: steps.map((s) => ({ id: s.id, text: [s.text, s.detail].filter(Boolean).join(" ") })),
    notes: [],
  };
}

export function RecipeReader({ recipe }: { recipe: Recipe }) {
  const [view, setView] = useState<View>("quick");
  const [servings, setServings] = useState(recipe.servings);
  const [favorite, setOptimisticFavorite] = useOptimistic(recipe.favorite);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const { graph } = recipe;
  const written = useMemo(
    () => (graph
      ? writeRecipe(graph, { title: recipe.title, factor: servings / recipe.servings })
      : fromOriginal(recipe.original ?? { ingredients: [], steps: [] }, servings)),
    [graph, recipe, servings],
  );
  const positions = useMemo(
    () => (graph && graph.nodes.some((n) => !recipe.positions[n.id]) ? autoLayout(graph) : recipe.positions),
    [graph, recipe.positions],
  );
  const editHref = `/recipes/${recipe.id}/edit`;

  const run = (task: () => Promise<{ error: string } | null>) =>
    startTransition(async () => {
      setError("");
      try {
        const failure = await task();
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
          <button
            className="icon-button"
            onClick={() => run(async () => { setOptimisticFavorite(!favorite); return setFavorite(recipe.id, !favorite); })}
            aria-pressed={favorite}
            aria-label="Favorite"
          >
            <Heart size={20} fill={favorite ? "currentColor" : "none"} aria-hidden />
          </button>
          <Link href={editHref} className="icon-button" aria-label="Edit in the builder"><Pencil size={20} aria-hidden /></Link>
          <AlertDialog.Root>
            <AlertDialog.Trigger className="icon-button" aria-label="Delete recipe" disabled={pending}>
              <Trash2 size={20} aria-hidden />
            </AlertDialog.Trigger>
            <AlertDialog.Portal>
              <AlertDialog.Overlay className="overlay" />
              <AlertDialog.Content className="dialog">
                <AlertDialog.Title asChild><h2>Delete “{recipe.title}”?</h2></AlertDialog.Title>
                <AlertDialog.Description>This can’t be undone.</AlertDialog.Description>
                <div className="dialog-actions">
                  <AlertDialog.Cancel className="button-quiet">Keep it</AlertDialog.Cancel>
                  <AlertDialog.Action className="button-danger" onClick={() => run(() => deleteRecipe(recipe.id))}>Delete</AlertDialog.Action>
                </div>
              </AlertDialog.Content>
            </AlertDialog.Portal>
          </AlertDialog.Root>
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      <header className={styles.header}>
        <h1 className={styles.title}>{recipe.title}</h1>
        {recipe.tags.length > 0 && <p className="muted">{recipe.tags.join(", ")}</p>}
      </header>

      <div className={`${styles.controls} no-print`}>
        <ToggleGroup.Root type="single" value={view} onValueChange={(v) => v && setView(v as View)} className={styles.views} aria-label="Recipe view">
          <ToggleGroup.Item value="quick" className={styles.view}>Quick</ToggleGroup.Item>
          <ToggleGroup.Item value="detailed" className={styles.view}>Detailed</ToggleGroup.Item>
          {graph && <ToggleGroup.Item value="graph" className={styles.view}>Graph</ToggleGroup.Item>}
        </ToggleGroup.Root>
      </div>

      {!graph && (
        <p className={styles.notice}>
          Written before the graph builder. <Link href={editHref}>Rebuild it as a graph</Link>; this text is kept.
        </p>
      )}

      <div className={styles.body}>
        {view === "graph" && graph ? (
          <div className={styles.graph}>
            <Canvas graph={graph} positions={positions} factor={servings / recipe.servings} />
          </div>
        ) : (
          <WrittenRecipe
            written={written}
            detailed={view === "detailed"}
            notes={recipe.notes}
            controls={<div className="no-print"><Servings value={servings} onChange={setServings} /></div>}
          />
        )}
      </div>
    </article>
  );
}
