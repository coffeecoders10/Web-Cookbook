"use client";

import { useCallback, useMemo, useOptimistic, useState, useSyncExternalStore, useTransition } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { AlertDialog, ToggleGroup } from "radix-ui";
import { ChevronLeft, CookingPot, Heart, Pencil, Trash2 } from "lucide-react";
import { deleteRecipe, setFavorite } from "@/lib/actions/recipes";
import { fitZoom, spine, widen, type Level } from "@/lib/graph/spine";
import { writeRecipe, type Written } from "@/lib/graph/write";
import { formatQuantity } from "@/lib/recipes/quantity";
import type { Original, Recipe } from "@/lib/recipes/types";
import { CardArt } from "./card-art";
import { dragScroll } from "./drag-scroll";
import { FollowRecipe } from "./follow-recipe";
import { useSession } from "./follow-session";
import { Servings } from "./servings";
import { WrittenRecipe } from "./written-recipe";
import styles from "./recipe-reader.module.css";

const Canvas = dynamic(() => import("./graph/canvas"), {
  ssr: false,
  loading: () => <p className="muted" role="status">Drawing the graph…</p>,
});

const LEVELS: Record<Level, string> = { 1: "Short", 2: "Normal", 3: "Detailed" };

type View = "written" | "diagram" | "both";
const VIEWS: Record<View, string> = { written: "Written", diagram: "Diagram", both: "Side by side" };
const WIDE = "(min-width: 64rem)";

/** Whether there is room to lay the written card and the diagram next to each other. */
const useWide = () =>
  useSyncExternalStore(
    (changed) => {
      const query = window.matchMedia(WIDE);
      query.addEventListener("change", changed);
      return () => query.removeEventListener("change", changed);
    },
    () => window.matchMedia(WIDE).matches,
    () => false,
  );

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

export function RecipeReader({ recipe, signedIn }: { recipe: Recipe; signedIn: boolean }) {
  const [level, setLevel] = useState<Level>(2);
  const detailed = level === 3;
  const [picked, setServings] = useState(recipe.servings);
  const [session, updateSession] = useSession(recipe.id);
  // While following, the amounts are the ones cooking started with, even after a reload.
  const servings = session.on && session.servings ? session.servings : picked;
  const [favorite, setOptimisticFavorite] = useOptimistic(recipe.favorite);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const { graph } = recipe;
  const written = useMemo(
    () => (graph
      ? writeRecipe(graph, { title: recipe.title, factor: servings / recipe.servings, brief: level === 1, amounts: true })
      : fromOriginal(recipe.original ?? { ingredients: [], steps: [] }, servings)),
    [graph, recipe, servings, level],
  );
  // The room the diagram has, so it can fill it.
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const measureRoom = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const width = element.clientWidth;
      // A screenful: the panel scrolls into place and stays there.
      const height = Math.max(360, window.innerHeight - 32);
      setRoom((old) => (old.width === width && old.height === height ? old : { width, height }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const drawing = useMemo(() => {
    if (!graph || !room.width) return null;
    const layout = spine(graph, level);
    // Never smaller than can be read at the counter; a wider diagram scrolls in its panel.
    const zoom = Math.max(0.7, fitZoom({ width: layout.width + 48, height: layout.height + 48 }, room));
    const reading = { ...widen(layout, room.width / zoom - 48), level };
    return {
      reading,
      size: { width: Math.max(room.width, (reading.width + 48) * zoom), height: (reading.height + 48) * zoom },
    };
  }, [graph, level, room]);
  // Cooking along wants every step on its own, with its amounts.
  const along = useMemo(
    () => (session.on && graph ? writeRecipe(graph, { title: recipe.title, factor: servings / recipe.servings, group: false, amounts: true }) : written),
    [session.on, graph, recipe, servings, written],
  );
  const editHref = `/recipes/${recipe.id}/edit`;
  const wide = useWide();
  // Nothing chosen: both where they fit, the written card where they do not.
  const [chosen, setView] = useState<View | null>(null);
  const view = !graph ? "written" : !chosen || (chosen === "both" && !wide) ? (wide ? "both" : "written") : chosen;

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
    <article className={(session.on ? graph : view === "both") ? styles.spread : styles.single}>
      <div className={`${styles.top} no-print`}>
        <Link href="/" className={`button-quiet ${styles.back}`}>
          <ChevronLeft size={20} aria-hidden /> All recipes
        </Link>
        {signedIn && (
          <div className={styles.actions}>
            <button
              className="button-quiet"
              onClick={() => run(async () => { setOptimisticFavorite(!favorite); return setFavorite(recipe.id, !favorite); })}
              aria-pressed={favorite}
            >
              <Heart size={20} fill={favorite ? "currentColor" : "none"} aria-hidden /> {favorite ? "Favorited" : "Favorite"}
            </button>
            {recipe.mine && (
              <>
                <Link href={editHref} className="button-quiet"><Pencil size={20} aria-hidden /> Edit</Link>
                <AlertDialog.Root>
                  <AlertDialog.Trigger className="button-quiet" disabled={pending}>
                    <Trash2 size={20} aria-hidden /> Delete
                  </AlertDialog.Trigger>
                  <AlertDialog.Portal>
                    <AlertDialog.Overlay className="overlay" />
                    <AlertDialog.Content className="dialog card">
                      <AlertDialog.Title asChild><h2>Delete “{recipe.title}”?</h2></AlertDialog.Title>
                      <AlertDialog.Description>This can’t be undone.</AlertDialog.Description>
                      <div className="dialog-actions">
                        <AlertDialog.Cancel className="button-quiet">Keep it</AlertDialog.Cancel>
                        <AlertDialog.Action className="button-danger" onClick={() => run(() => deleteRecipe(recipe.id))}>Delete</AlertDialog.Action>
                      </div>
                    </AlertDialog.Content>
                  </AlertDialog.Portal>
                </AlertDialog.Root>
              </>
            )}
          </div>
        )}
      </div>
      {error && <p className={`card ${styles.alert} error`} role="alert">{error}</p>}

      {graph && !session.on && (
        <ToggleGroup.Root type="single" className={`${styles.tabs} no-print`} value={view} onValueChange={(v) => v && setView(v as View)} aria-label="How to show the recipe">
          {(Object.keys(VIEWS) as View[]).filter((v) => wide || v !== "both").map((v) => (
            <ToggleGroup.Item key={v} value={v} className="tab">{VIEWS[v]}</ToggleGroup.Item>
          ))}
        </ToggleGroup.Root>
      )}

      <div className={`card ${styles.sheet}`}>
        <header className={styles.head}>
          <div>
            <h1>{recipe.title}</h1>
            {recipe.tags.length > 0 && <p className="muted">{recipe.tags.join(" · ")}</p>}
          </div>
          <CardArt title={recipe.title} tags={recipe.tags} className={styles.art} />
        </header>

        {session.on ? (
          <FollowRecipe graph={graph} factor={servings / recipe.servings} written={along} session={session} update={updateSession} onClose={() => { setServings(servings); updateSession({ on: false }); }} />
        ) : (
        <>
        <div className={`${styles.controls} no-print`}>
          <Servings value={servings} onChange={setServings} />
          <ToggleGroup.Root type="single" className="segmented" value={String(level)} onValueChange={(v) => v && setLevel(Number(v) as Level)} aria-label="Detail">
            {(graph ? [1, 2, 3] as const : [2, 3] as const).map((l) => (
              <ToggleGroup.Item key={l} value={String(l)}>{LEVELS[l]}</ToggleGroup.Item>
            ))}
          </ToggleGroup.Root>
          <button type="button" className="button" disabled={!written.detailed.length} onClick={() => updateSession({ on: true, servings })}>
            <CookingPot size={20} aria-hidden /> {session.ticks.length ? "Continue cooking" : "Follow recipe"}
          </button>
        </div>

        {!graph && recipe.mine && (
          <p className={styles.notice}>
            This one is written as plain text. <Link href={editHref}>Turn it into steps</Link>; your text is kept.
          </p>
        )}

        <div className={styles.panes}>
          {/* Kept in the page when hidden, so printing always gives the written card. */}
          <div className={view === "diagram" ? styles.printOnly : styles.words}>
            <WrittenRecipe written={written} detailed={detailed} notes={recipe.notes} />
          </div>
          {graph && view !== "written" && (
            <section className={`${styles.board} no-print`} aria-label="Recipe diagram">
              <div className={styles.graph} ref={measureRoom} onPointerDown={dragScroll} tabIndex={0}>
                {drawing && (
                  <div style={drawing.size}>
                    <Canvas
                      key={`${level}-${room.width}-${room.height}`}
                      graph={graph}
                      positions={drawing.reading.positions}
                      reading={drawing.reading}
                      factor={servings / recipe.servings}
                      inPage
                    />
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
        </>
        )}
      </div>
    </article>
  );
}
