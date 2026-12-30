import Link from "next/link";
import { Heart } from "lucide-react";
import type { RecipeSummary } from "@/lib/recipes/search";
import { CardArt } from "./card-art";
import styles from "./recipe-card.module.css";

export function CardList({ children }: { children: React.ReactNode }) {
  return <ul className={styles.list}>{children}</ul>;
}

/** One index card: name over the red rule, then a ruled line or two about it. */
export function RecipeCard({ recipe, line, note }: { recipe: RecipeSummary; line: string; note?: string }) {
  return (
    <li className={styles.item}>
      <Link href={`/recipes/${recipe.id}`} className={`card ${styles.entry}`}>
        <span className={styles.head}>
          <span className={styles.name}>
            {recipe.title}
            {recipe.favorite && <Heart className={styles.heart} size={16} fill="currentColor" aria-label="Favorite" role="img" />}
          </span>
          <CardArt title={recipe.title} tags={recipe.tags} className={styles.art} />
        </span>
        <span className={styles.line}>{line || "No ingredients yet"}</span>
        <span className={styles.foot}>
          {[note, recipe.status && (recipe.status === "Draft" ? "Not finished" : "Written only"), ...recipe.tags].filter(Boolean).join(" · ")}
        </span>
      </Link>
    </li>
  );
}
