import type { Written } from "@/lib/graph/write";
import styles from "./written-recipe.module.css";

/** Both written views: a card to read from, not a list to work through. */
export function WrittenRecipe({ written, detailed, notes }: {
  written: Written;
  detailed: boolean;
  notes?: string;
}) {
  const steps = detailed ? written.detailed : written.quick;
  const allNotes = detailed ? [notes, ...written.notes].filter(Boolean) : [];

  return (
    <div className={styles.wrap}>
      <div className={styles.body}>
        <section aria-label="Ingredients">
          <h2 className={styles.heading}>Ingredients</h2>
          {written.ingredients.length === 0 && <p className="muted">None yet.</p>}
          <ul>
            {written.ingredients.map((line) => (
              <li key={line.id} className={styles.ingredient}>
                <span className={styles.quantity}>{line.quantity}</span>
                <span>
                  {line.name}
                  {detailed && line.prep && `, ${line.prep}`}
                </span>
              </li>
            ))}
          </ul>
          {written.ratios.map((ratio) => <p key={ratio} className={styles.ratio}>{ratio}</p>)}
        </section>

        <section aria-label="Method">
          <h2 className={styles.heading}>Method</h2>
          {steps.length === 0 && <p className="muted">No steps yet.</p>}
          <ol className={styles.steps}>
            {steps.map((step, index) => (
              <li key={step.id} className={styles.step}>
                <span className={styles.number} aria-hidden>{index + 1}</span>
                <span>{step.text}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {allNotes.length > 0 && (
        <section className={styles.notes}>
          <h2 className={styles.heading}>Notes</h2>
          {allNotes.map((n) => <p key={n}>{n}</p>)}
        </section>
      )}
    </div>
  );
}
