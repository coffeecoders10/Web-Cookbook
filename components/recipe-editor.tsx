"use client";

import { useEffect, useRef, useState, useTransition, type ClipboardEvent, type KeyboardEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { unstable_rethrow, useRouter } from "next/navigation";
import { AlertDialog } from "radix-ui";
import { ArrowDown, ArrowUp, Ellipsis, Plus, Trash2, X } from "lucide-react";
import { deleteRecipe, saveRecipe } from "@/lib/actions/recipes";
import { formatQuantity, parseLine, toLine } from "@/lib/recipes/quantity";
import { LIMITS, type Recipe, type RecipeDraft } from "@/lib/recipes/types";
import { Servings } from "./servings";
import styles from "./recipe-editor.module.css";

type IngredientRow = RecipeDraft["ingredients"][number];
type StepRow = RecipeDraft["steps"][number];
type Props = { recipe?: Recipe; knownTags: string[] };

// Row keys only. crypto.randomUUID is unavailable over plain HTTP (a phone on the LAN).
const newId = () => Math.random().toString(36).slice(2, 10);
const emptyIngredient = (id = newId()): IngredientRow => ({ id, line: "", prep: "", substitute: "" });
const emptyStep = (id = newId()): StepRow => ({ id, text: "", detail: "" });

function toDraft(recipe?: Recipe): RecipeDraft {
  if (!recipe) {
    return { title: "", servings: 2, ingredients: [emptyIngredient("first")], steps: [emptyStep("first")], notes: "", tags: [] };
  }
  const { title, servings, steps, notes, tags } = recipe;
  const ingredients = recipe.ingredients.map((i) => ({
    id: i.id,
    line: toLine(i, servings),
    prep: i.prep,
    substitute: i.substitute,
  }));
  return {
    title,
    servings,
    notes,
    tags,
    ingredients: ingredients.length ? ingredients : [emptyIngredient("first")],
    steps: steps.length ? steps : [emptyStep("first")],
  };
}

export function RecipeEditor(props: Props) {
  // Next keeps visited routes alive; a fresh visit must start with a fresh form.
  const { bfcacheId } = useRouter();
  return <EditorForm key={`${bfcacheId}:${props.recipe?.updatedAt ?? "new"}`} {...props} />;
}

function EditorForm({ recipe, knownTags }: Props) {
  const [initial] = useState(() => toDraft(recipe));
  const [title, setTitle] = useState(initial.title);
  const [servings, setServings] = useState(initial.servings);
  const [ingredients, setIngredients] = useState(initial.ingredients);
  const [steps, setSteps] = useState(initial.steps);
  const [tags, setTags] = useState(initial.tags);
  const [tagText, setTagText] = useState("");
  const [notes, setNotes] = useState(initial.notes);
  const [showNotes, setShowNotes] = useState(Boolean(initial.notes));
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();
  const form = useRef<HTMLFormElement>(null);

  const draft: RecipeDraft = { title, servings, ingredients, steps, notes, tags };
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial) || tagText.trim() !== "";

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  /** Apply a state change, then move the cursor, inside the same tap so phones keep the keyboard. */
  const thenFocus = (selector: string, change: () => void) => {
    flushSync(change);
    form.current?.querySelector<HTMLElement>(selector)?.focus();
  };

  const save = () => {
    if (saving) return;
    if (!title.trim()) {
      setError("Give the recipe a name.");
      form.current?.querySelector<HTMLElement>("#title")?.focus();
      return;
    }
    setError("");
    startSaving(async () => {
      try {
        const failure = await saveRecipe(
          { ...draft, tags: withTag(tags, tagText) },
          recipe && { id: recipe.id, updatedAt: recipe.updatedAt },
        );
        setError(failure.error);
      } catch (e) {
        unstable_rethrow(e);
        setError("Couldn’t save. Check your connection and try again; your text is still here.");
      }
    });
  };

  const onFormKeyDown = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === "s" || e.key === "Enter")) {
      e.preventDefault();
      save();
    }
  };

  const suggestions = knownTags.filter((t) => !tags.some((own) => own.toLowerCase() === t.toLowerCase()));
  const addTag = (tag: string) => {
    setTags((current) => withTag(current, tag));
    setTagText("");
  };

  return (
    <form
      ref={form}
      className={styles.form}
      onSubmit={(e) => { e.preventDefault(); save(); }}
      onKeyDown={onFormKeyDown}
      noValidate
    >
      <h1 className="visually-hidden">{recipe ? `Edit ${recipe.title}` : "New recipe"}</h1>

      <div>
        <label className="label" htmlFor="title">Recipe name</label>
        <input
          id="title"
          className={styles.title}
          value={title}
          onChange={(e) => { setTitle(e.target.value); setError(""); }}
          maxLength={LIMITS.title}
          autoFocus={!recipe}
          autoComplete="off"
          enterKeyHint="next"
          placeholder="Tiramisu"
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            form.current?.querySelector<HTMLElement>("[data-ingredient]")?.focus();
          }}
        />
      </div>

      <section aria-labelledby="ingredients-heading">
        <div className={styles.sectionHead}>
          <h2 id="ingredients-heading">Ingredients</h2>
          <Servings value={servings} onChange={setServings} />
        </div>
        <p className={styles.hint}>
          One per line, as in “200 g flour” or “salt, to taste”. Amounts are for the servings shown.
        </p>
        <Rows
          kind="ingredient"
          rows={ingredients}
          setRows={setIngredients}
          create={emptyIngredient}
          field="line"
          thenFocus={thenFocus}
          addLabel="Add ingredient"
          render={(row, index, bind) => {
            const parsed = parseLine(row.line);
            const read = formatQuantity({ ...parsed, id: "", prep: "", substitute: "" }, 1) || parsed.qualifier;
            return (
              <>
                <input
                  {...bind}
                  className="field"
                  value={row.line}
                  maxLength={LIMITS.line}
                  aria-label={`Ingredient ${index + 1}`}
                  placeholder={index === 0 ? "200 g flour" : ""}
                  autoComplete="off"
                  autoCapitalize="none"
                  enterKeyHint="next"
                />
                {read && (
                  <p className={styles.read}>
                    <strong>{read}</strong> {parsed.name}
                  </p>
                )}
              </>
            );
          }}
          extra={(row, update) => (
            <>
              <label>
                <span className={styles.extraLabel}>Preparation</span>
                <input className="field" value={row.prep} maxLength={LIMITS.short} placeholder="finely chopped" onChange={(e) => update({ prep: e.target.value })} />
              </label>
              <label>
                <span className={styles.extraLabel}>Substitute</span>
                <input className="field" value={row.substitute} maxLength={LIMITS.short} onChange={(e) => update({ substitute: e.target.value })} />
              </label>
            </>
          )}
          hasExtra={(row) => Boolean(row.prep || row.substitute)}
        />
      </section>

      <section aria-labelledby="steps-heading">
        <div className={styles.sectionHead}>
          <h2 id="steps-heading">Steps</h2>
        </div>
        <p className={styles.hint}>Keep each one short. Longer guidance goes in the step’s details.</p>
        <Rows
          kind="step"
          rows={steps}
          setRows={setSteps}
          create={emptyStep}
          field="text"
          thenFocus={thenFocus}
          addLabel="Add step"
          render={(row, index, bind) => (
            <textarea
              {...bind}
              className="field"
              rows={1}
              value={row.text}
              maxLength={LIMITS.short}
              aria-label={`Step ${index + 1}`}
              placeholder={index === 0 ? "Whip cream and sugar." : ""}
              enterKeyHint="next"
            />
          )}
          extra={(row, update) => (
            <label>
              <span className={styles.extraLabel}>Details, shown in the detailed view</span>
              <textarea className="field" rows={3} value={row.detail} maxLength={LIMITS.long} placeholder="Technique, timing, what to watch for" onChange={(e) => update({ detail: e.target.value })} />
            </label>
          )}
          hasExtra={(row) => Boolean(row.detail)}
        />
      </section>

      <section aria-labelledby="tags-heading">
        <div className={styles.sectionHead}>
          <h2 id="tags-heading">Tags</h2>
        </div>
        {tags.length > 0 && (
          <ul className={styles.tags}>
            {tags.map((tag) => (
              <li key={tag}>
                <button type="button" className={styles.tag} onClick={() => setTags(tags.filter((t) => t !== tag))} aria-label={`Remove tag ${tag}`}>
                  {tag} <X size={16} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        <input
          className="field"
          value={tagText}
          maxLength={LIMITS.tag}
          aria-label="Add a tag"
          placeholder="Dessert, weeknight…"
          autoComplete="off"
          enterKeyHint="done"
          onChange={(e) => {
            const value = e.target.value;
            if (value.endsWith(",")) addTag(value.slice(0, -1));
            else setTagText(value);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            addTag(tagText);
          }}
        />
        {suggestions.length > 0 && (
          <div className={styles.suggestions} role="group" aria-label="Your tags">
            {suggestions.map((tag) => (
              <button key={tag} type="button" className={styles.suggestion} onMouseDown={(e) => e.preventDefault()} onClick={() => addTag(tag)}>
                <Plus size={16} aria-hidden /> {tag}
              </button>
            ))}
          </div>
        )}
      </section>

      {showNotes ? (
        <section aria-labelledby="notes-heading">
          <div className={styles.sectionHead}>
            <h2 id="notes-heading">Notes</h2>
          </div>
          <textarea className="field" id="notes" rows={3} value={notes} maxLength={LIMITS.notes} aria-labelledby="notes-heading" placeholder="Tips, variations, how it keeps" onChange={(e) => setNotes(e.target.value)} />
        </section>
      ) : (
        <button type="button" className={`button-quiet ${styles.add}`} onClick={() => thenFocus("#notes", () => setShowNotes(true))}>
          <Plus size={18} aria-hidden /> Add notes and tips
        </button>
      )}

      {recipe && <DeleteRecipe recipe={recipe} onError={setError} />}

      <div className={styles.bar}>
        {error && <p className={`error ${styles.barError}`} role="alert">{error}</p>}
        <Link href={recipe ? `/recipes/${recipe.id}` : "/"} className="button-quiet">Cancel</Link>
        <button type="submit" className="button" disabled={saving}>
          {saving ? "Saving…" : "Save recipe"}
        </button>
      </div>
    </form>
  );
}

function withTag(tags: string[], tag: string) {
  const clean = tag.trim().replace(/\s+/g, " ");
  if (!clean || tags.length >= LIMITS.tags || tags.some((t) => t.toLowerCase() === clean.toLowerCase())) return tags;
  return [...tags, clean];
}

type Bind = {
  "data-ingredient"?: string;
  "data-step"?: string;
  onChange: (e: { target: { value: string } }) => void;
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
  onPaste: (e: ClipboardEvent) => void;
};

type RowsProps<T extends { id: string }> = {
  kind: "ingredient" | "step";
  rows: T[];
  setRows: (update: (rows: T[]) => T[]) => void;
  create: () => T;
  field: keyof T & string;
  thenFocus: (selector: string, change: () => void) => void;
  addLabel: string;
  render: (row: T, index: number, bind: Bind) => ReactNode;
  extra: (row: T, update: (patch: Partial<T>) => void) => ReactNode;
  hasExtra: (row: T) => boolean;
};

/** An editable, reorderable list. Enter adds a line, Backspace on an empty one removes it. */
function Rows<T extends { id: string }>({ kind, rows, setRows, create, field, thenFocus, addLabel, render, extra, hasExtra }: RowsProps<T>) {
  const [open, setOpen] = useState<string | null>(null);
  const inputAt = (id: string) => `[data-${kind}="${CSS.escape(id)}"]`;

  const update = (id: string, patch: Partial<T>) =>
    setRows((current) => current.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const insert = (index: number, values: string[]) => {
    const added = values.map((value) => ({ ...create(), [field]: value }));
    const room = added.slice(0, Math.max(0, LIMITS.rows - rows.length));
    if (!room.length) return;
    thenFocus(inputAt(room[room.length - 1].id), () => setRows((current) => current.toSpliced(index, 0, ...room)));
  };

  const remove = (index: number) => {
    const neighbour = rows[index - 1] ?? rows[index + 1];
    // The last line is cleared, not removed, so there is always somewhere to type.
    if (!neighbour) {
      const blank = create();
      thenFocus(inputAt(blank.id), () => setRows(() => [blank]));
      return;
    }
    thenFocus(inputAt(neighbour.id), () => setRows((current) => current.toSpliced(index, 1)));
  };

  const move = (index: number, by: -1 | 1, button: HTMLButtonElement) => {
    flushSync(() =>
      setRows((current) => {
        const next = [...current];
        [next[index], next[index + by]] = [next[index + by], next[index]];
        return next;
      }),
    );
    button.focus();
  };

  return (
    <>
      <ol className={styles.rows}>
        {rows.map((row, index) => {
          const expanded = open === row.id;
          const bind: Bind = {
            [`data-${kind}`]: row.id,
            onChange: (e) => update(row.id, { [field]: e.target.value } as Partial<T>),
            onKeyDown: (e) => {
              if (e.nativeEvent.isComposing || e.ctrlKey || e.metaKey) return;
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                insert(index + 1, [""]);
              } else if (e.key === "Backspace" && !row[field] && !hasExtra(row) && rows.length > 1) {
                e.preventDefault();
                remove(index);
              }
            },
            // A pasted list becomes one row per line.
            onPaste: (e) => {
              const lines = e.clipboardData.getData("text").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
              if (lines.length < 2 || row[field]) return;
              e.preventDefault();
              update(row.id, { [field]: lines[0] } as Partial<T>);
              insert(index + 1, lines.slice(1));
            },
          };
          return (
            <li key={row.id} className={styles.row} data-kind={kind}>
              {kind === "step" && <span className={styles.number} aria-hidden>{index + 1}</span>}
              <div className={styles.main}>{render(row, index, bind)}</div>
              <button
                type="button"
                className={`icon-button ${styles.more}`}
                aria-expanded={expanded}
                aria-label={`More for ${kind} ${index + 1}`}
                onClick={() => setOpen(expanded ? null : row.id)}
              >
                <Ellipsis size={20} aria-hidden />
                {!expanded && hasExtra(row) && <span className={styles.dot} />}
              </button>
              {expanded && (
                <div className={styles.extra}>
                  {extra(row, (patch) => update(row.id, patch))}
                  <div className={styles.tools}>
                    <button type="button" className="icon-button" disabled={index === 0} onClick={(e) => move(index, -1, e.currentTarget)} aria-label={`Move ${kind} ${index + 1} up`}>
                      <ArrowUp size={20} aria-hidden />
                    </button>
                    <button type="button" className="icon-button" disabled={index === rows.length - 1} onClick={(e) => move(index, 1, e.currentTarget)} aria-label={`Move ${kind} ${index + 1} down`}>
                      <ArrowDown size={20} aria-hidden />
                    </button>
                    <button type="button" className="button-danger" onClick={() => remove(index)}>
                      <Trash2 size={18} aria-hidden /> Remove
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <button type="button" className={`button-quiet ${styles.add}`} disabled={rows.length >= LIMITS.rows} onClick={() => insert(rows.length, [""])}>
        <Plus size={18} aria-hidden /> {addLabel}
      </button>
    </>
  );
}

function DeleteRecipe({ recipe, onError }: { recipe: Recipe; onError: (message: string) => void }) {
  const [pending, startTransition] = useTransition();
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger asChild>
        <button type="button" className={`button-danger ${styles.add}`} disabled={pending}>
          <Trash2 size={18} aria-hidden /> {pending ? "Deleting…" : "Delete recipe"}
        </button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="overlay" />
        <AlertDialog.Content className="dialog">
          <AlertDialog.Title>Delete {recipe.title}?</AlertDialog.Title>
          <AlertDialog.Description>It will be removed from your cookbook for good.</AlertDialog.Description>
          <div className="dialog-actions">
            <AlertDialog.Cancel className="button-quiet">Keep recipe</AlertDialog.Cancel>
            <AlertDialog.Action
              className="button-danger"
              onClick={() =>
                startTransition(async () => {
                  try {
                    const failure = await deleteRecipe(recipe.id);
                    onError(failure.error);
                  } catch (e) {
                    unstable_rethrow(e);
                    onError("Couldn’t delete. Check your connection and try again.");
                  }
                })
              }
            >
              Delete recipe
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
