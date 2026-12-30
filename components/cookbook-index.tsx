"use client";

import { useState } from "react";
import Link from "next/link";
import { Heart, Plus, Search, X } from "lucide-react";
import { allTags, filterRecipes, fold, groupByInitial, toneOf, type RecipeSummary } from "@/lib/recipes/search";
import { CardList, RecipeCard } from "./recipe-card";
import styles from "./cookbook-index.module.css";

/** The home screen: filters, then every recipe filed A to Z. */
export function CookbookIndex({ recipes }: { recipes: RecipeSummary[] }) {
  const [query, setQuery] = useState("");
  const [favorites, setFavorites] = useState(false);
  const [tag, setTag] = useState<string | null>(null);

  const tags = allTags(recipes);
  // A filter whose tag or favorites have since disappeared stops applying.
  const activeTag = tag && tags.some((t) => t.toLowerCase() === tag.toLowerCase()) ? tag : null;
  const hasFavorites = recipes.some((r) => r.favorite);
  const activeFavorites = favorites && hasFavorites;

  const shown = filterRecipes(recipes, { query, favorites: activeFavorites, tag: activeTag });
  const filtered = Boolean(query.trim() || activeFavorites || activeTag);
  const words = fold(query).split(/\s+/).filter(Boolean);

  const clear = () => {
    setQuery("");
    setFavorites(false);
    setTag(null);
  };

  if (recipes.length === 0) {
    return (
      <div className={`card ${styles.blank}`}>
        <h1 className="card-head">All recipes</h1>
        <p>No recipes yet. Build one from its ingredients, or start from the Tiramisu example.</p>
        <p className={styles.start}>
          <Link href="/recipes/new" className="button">Add the first recipe</Link>
          <Link href="/recipes/new?example=tiramisu" className="button-quiet">Open the example</Link>
        </p>
      </div>
    );
  }

  return (
    <div className={styles.column}>
      <h1 className="visually-hidden">All recipes</h1>

      <div className={`card ${styles.search}`} role="search">
        <Search size={22} aria-hidden />
        <input
          className={styles.input}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a dish"
          aria-label="Search recipes"
          enterKeyHint="search"
          autoComplete="off"
        />
        {query && (
          <button className="icon-button" onClick={() => setQuery("")} aria-label="Clear search">
            <X size={18} aria-hidden />
          </button>
        )}
      </div>

      <div className={styles.dividers} role="group" aria-label="Filter">
        <button className="tab" aria-pressed={!activeFavorites && !activeTag} onClick={() => { setFavorites(false); setTag(null); }}>
          All
        </button>
        {hasFavorites && (
          <button className="tab" data-tone={1} aria-pressed={activeFavorites} onClick={() => setFavorites(!activeFavorites)}>
            <Heart size={16} fill="currentColor" aria-hidden /> Favorites
          </button>
        )}
        {tags.map((t) => {
          const on = activeTag?.toLowerCase() === t.toLowerCase();
          return (
            <button key={t} className="tab" data-tone={toneOf(t)} aria-pressed={on} onClick={() => setTag(on ? null : t)}>
              {t}
            </button>
          );
        })}
      </div>

      <p className="visually-hidden" role="status">
        {filtered ? `${shown.length} of ${recipes.length} recipes` : ""}
      </p>

      {shown.length === 0 ? (
        <div className={`card ${styles.none}`}>
          <p>Nothing matches{query.trim() ? ` “${query.trim()}”` : " that filter"}.</p>
          <button className="button-quiet" onClick={clear}>Show all recipes</button>
        </div>
      ) : (
        <CardList>
          {groupByInitial(shown).flatMap(([, group]) => group).map((r) => {
            // While searching, lead with the ingredients that matched.
            const hits = r.ingredients.filter((i) => words.some((w) => fold(i).includes(w)));
            return <RecipeCard key={r.id} recipe={r} line={[...hits, ...r.ingredients.filter((i) => !hits.includes(i))].join(", ")} />;
          })}
        </CardList>
      )}

      <Link href="/recipes/new" className={`button ${styles.fab}`}>
        <Plus size={20} aria-hidden /> New recipe
      </Link>
    </div>
  );
}
