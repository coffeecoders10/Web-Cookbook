"use client";

import { Minus, Plus } from "lucide-react";
import { LIMITS } from "@/lib/recipes/types";
import styles from "./servings.module.css";

export function Servings({ value, onChange }: { value: number; onChange: (next: number) => void }) {
  return (
    <div className={styles.stepper} role="group" aria-label="Servings">
      <button type="button" className="icon-button" onClick={() => onChange(value - 1)} disabled={value <= 1} aria-label="Fewer servings">
        <Minus size={18} aria-hidden />
      </button>
      <output className={styles.value} aria-live="polite">
        {value} {value === 1 ? "serving" : "servings"}
      </output>
      <button type="button" className="icon-button" onClick={() => onChange(value + 1)} disabled={value >= LIMITS.servings} aria-label="More servings">
        <Plus size={18} aria-hidden />
      </button>
    </div>
  );
}
