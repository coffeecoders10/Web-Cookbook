"use client";

import { useState } from "react";
import type { Written } from "@/lib/graph/write";
import styles from "./written-recipe.module.css";

/** Both written views. Lines can be crossed off while cooking. */
export function WrittenRecipe({ written, detailed, controls, notes }: {
  written: Written;
  detailed: boolean;
  controls?: React.ReactNode;
  notes?: string;
}) {
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const toggle = (key: string) =>
    setDone((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const steps = detailed ? written.detailed : written.quick;
  const allNotes = detailed ? [notes, ...written.notes].filter(Boolean) : [];

  return (
    <div className={styles.wrap}>
      <div className={styles.body}>
        <section className={styles.ingredients} aria-label="Ingredients">
          <div className={styles.head}>
            <h2 className={styles.heading}>Ingredients</h2>
            {controls}
          </div>
          {written.ingredients.length === 0 && <p className="muted">None yet.</p>}
          <ul>
            {written.ingredients.map((line) => (
              <li key={line.id}>
                <button type="button" className={styles.ingredient} aria-pressed={done.has(`i${line.id}`)} onClick={() => toggle(`i${line.id}`)}>
                  <span className={styles.quantity}>{line.quantity}</span>
                  <span className={styles.strike}>
                    {line.name}
                    {detailed && line.prep && `, ${line.prep}`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {written.ratios.map((ratio) => <p key={ratio} className={styles.ratio}>{ratio}</p>)}
        </section>

        <section className={styles.method} aria-label="Steps">
          <h2 className={styles.heading}>Steps</h2>
          {steps.length === 0 && <p className="muted">Steps appear as actions are added to the graph.</p>}
          <ol>
            {steps.map((step, index) => (
              <li key={step.id}>
                <button type="button" className={styles.step} aria-pressed={done.has(`s${step.id}`)} onClick={() => toggle(`s${step.id}`)}>
                  <span className={styles.number} aria-hidden>{index + 1}</span>
                  <span className={styles.strike}>{step.text}</span>
                </button>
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
