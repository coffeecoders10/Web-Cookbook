"use client";

import { useState } from "react";
import Link from "next/link";
import { Heart, Plus, Search, X } from "lucide-react";
import { allTags, filterRecipes, fold, groupByInitial, type RecipeSummary } from "@/lib/recipes/search";
import styles from "./cookbook-index.module.css";

/** The home screen: the cookbook's A–Z index. */
export function CookbookIndex({ owner, recipes }: { owner: string; recipes: RecipeSummary[] }) {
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

  const heading = <h1 className={styles.title}>{owner}’s cookbook</h1>;

  if (recipes.length === 0) {
    return (
      <div className={styles.column}>
        {heading}
        <p className={styles.empty}>No recipes yet. Build one from its ingredients, or start from the Tiramisu example.</p>
        <p className={styles.start}>
          <Link href="/recipes/new" className="button">Build your first recipe</Link>
          <Link href="/recipes/new?example=tiramisu" className="button-quiet">Open the example</Link>
        </p>
      </div>
    );
  }

  return (
    <div className={styles.column}>
      {heading}

      <div className={styles.search} role="search">
        <Search size={20} aria-hidden />
        <input
          className={styles.input}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Name, ingredient or tag"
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

      {(hasFavorites || tags.length > 0) && (
        <div className={styles.filters} role="group" aria-label="Filter">
          <button
            className={styles.filter}
            aria-pressed={!activeFavorites && !activeTag}
            onClick={() => { setFavorites(false); setTag(null); }}
          >
            All
          </button>
          {hasFavorites && (
            <button className={styles.filter} aria-pressed={activeFavorites} onClick={() => setFavorites(!activeFavorites)}>
              Favorites
            </button>
          )}
          {tags.map((t) => {
            const on = activeTag?.toLowerCase() === t.toLowerCase();
            return (
              <button key={t} className={styles.filter} aria-pressed={on} onClick={() => setTag(on ? null : t)}>
                {t}
              </button>
            );
          })}
        </div>
      )}

      <p className="visually-hidden" role="status">
        {filtered ? `${shown.length} of ${recipes.length} recipes` : ""}
      </p>

      {shown.length === 0 ? (
        <div className={styles.none}>
          <p>Nothing matches{query.trim() ? ` “${query.trim()}”` : " that filter"}.</p>
          <button className="button-quiet" onClick={clear}>Show all recipes</button>
        </div>
      ) : (
        groupByInitial(shown).map(([letter, group]) => (
          <section key={letter} className={styles.group} aria-label={letter === "#" ? "Other" : letter}>
            <h2 className={styles.letter} aria-hidden>{letter}</h2>
            <ul>
              {group.map((r) => {
                // While searching, lead with the ingredients that matched.
                const hits = r.ingredients.filter((i) => words.some((w) => fold(i).includes(w)));
                const line = [...hits, ...r.ingredients.filter((i) => !hits.includes(i))].join(", ");
                return (
                  <li key={r.id}>
                    <Link href={`/recipes/${r.id}`} className={styles.entry}>
                      <span className={styles.name}>
                        {r.title}
                        {r.favorite && (
                          <Heart className={styles.heart} size={16} fill="currentColor" aria-label="Favorite" role="img" />
                        )}
                        {r.status && <span className={styles.status}>{r.status}</span>}
                      </span>
                      {line && <span className={styles.line}>{line}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      <Link href="/recipes/new" className={`button ${styles.fab}`}>
        <Plus size={20} aria-hidden /> New recipe
      </Link>
    </div>
  );
}
