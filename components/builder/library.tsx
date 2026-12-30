"use client";

import { createContext, useContext, useDeferredValue, useState } from "react";
import { Tabs } from "radix-ui";
import { Plus, Search } from "lucide-react";
import { ACTION_CATEGORIES, actionDef, searchActions } from "@/lib/library/actions";
import { actionId, cleanName, isKnown, type Custom, type Kind } from "@/lib/library/custom";
import { INGREDIENT_CATEGORIES, searchIngredients } from "@/lib/library/ingredients";
import styles from "./library.module.css";

/** The words cooks have added, and how to add another. */
export const SharedWords = createContext<{ words: Custom; add: (kind: Kind, name: string) => void }>({
  words: { ingredients: [], actions: [] },
  add: () => {},
});

function SearchBox({ value, onChange, onEnter, label }: { value: string; onChange: (v: string) => void; onEnter: () => void; label: string }) {
  return (
    <div className={styles.search}>
      <Search size={18} aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || !value.trim() || e.nativeEvent.isComposing) return;
          e.preventDefault();
          onEnter();
        }}
        placeholder={label}
        aria-label={label}
        autoComplete="off"
        enterKeyHint="done"
      />
    </div>
  );
}

export function ActionList({ onPick, autoFocusSearch }: { onPick: (id: string) => void; autoFocusSearch?: boolean }) {
  const [query, setQuery] = useState("");
  const { words, add } = useContext(SharedWords);
  const typed = query.trim();
  const added = words.actions
    .filter((name) => name.toLowerCase().includes(typed.toLowerCase()))
    .map((name) => actionDef(actionId(name)));
  const found = [...searchActions(query), ...added];
  const fresh = cleanName("action", typed);
  const canAdd = fresh !== null && !isKnown("action", fresh, words);
  const pick = (id: string) => { onPick(id); setQuery(""); };
  const create = (name: string) => { add("action", name); pick(actionId(name)); };
  const items = (list: typeof found) => (
    <ul className={styles.chips}>
      {list.map((a) => (
        <li key={a.id}>
          <button type="button" className={styles.action} title={a.description} onClick={() => pick(a.id)}>{a.name}</button>
        </li>
      ))}
    </ul>
  );
  return (
    <div className={styles.list} ref={autoFocusSearch ? (el) => el?.querySelector("input")?.focus() : undefined}>
      <SearchBox
        label="Search or add an action"
        value={query}
        onChange={setQuery}
        onEnter={() => (found[0] ? pick(found[0].id) : canAdd && create(fresh))}
      />
      <div className={styles.scroll}>
        {typed ? (
          <>
            {found.length ? items(found) : !canAdd && <p className="muted">Use 2 to 40 letters for a new action.</p>}
            {canAdd && (
              <button type="button" className={`button-quiet ${styles.custom}`} onClick={() => create(fresh)}>
                <Plus size={18} aria-hidden /> Add “{fresh}” for everyone
              </button>
            )}
          </>
        ) : (
          [...ACTION_CATEGORIES, ...(added.length ? ["Other"] : [])].map((category) => (
            <section key={category}>
              <h3 className={styles.category}>{category === "Other" ? "Added by cooks" : category}</h3>
              {items(found.filter((a) => a.category === category))}
            </section>
          ))
        )}
      </div>
    </div>
  );
}

function IngredientList({ onPick }: { onPick: (name: string, ref: string) => void }) {
  const { words, add } = useContext(SharedWords);
  const custom = words.ingredients;
  const [query, setQuery] = useState("");
  const typed = query.trim();
  const deferred = useDeferredValue(typed);
  const found = searchIngredients(deferred);
  const mine = custom.filter((name) => name.toLowerCase().includes(deferred.toLowerCase()));
  const exact = found.some((i) => i.name.toLowerCase() === typed.toLowerCase())
    || custom.some((n) => n.toLowerCase() === typed.toLowerCase());
  const pick = (name: string, ref: string) => { onPick(name, ref); setQuery(""); };
  const create = () => { add("ingredient", typed); pick(cleanName("ingredient", typed) ?? typed, ""); };
  const enter = () => {
    // Search again with what is typed now: the list on screen may lag a keystroke.
    const [first] = searchIngredients(typed);
    const own = custom.find((n) => n.toLowerCase() === typed.toLowerCase());
    if (own) pick(own, "");
    else if (first) pick(first.name, first.id);
    else create();
  };
  const chip = (name: string, ref: string) => (
    <li key={ref || name}>
      <button type="button" className={styles.ingredient} onClick={() => pick(name, ref)}>{name}</button>
    </li>
  );

  return (
    <div className={styles.list}>
      <SearchBox label="Search ingredients" value={query} onChange={setQuery} onEnter={enter} />
      <div className={styles.scroll}>
        {typed ? (
          <>
            <ul className={styles.chips}>{mine.map((n) => chip(n, ""))}{found.slice(0, 40).map((i) => chip(i.name, i.id))}</ul>
            {!exact && (
              <button type="button" className={`button-quiet ${styles.custom}`} onClick={create}>
                <Plus size={18} aria-hidden /> Add “{typed}” for everyone
              </button>
            )}
          </>
        ) : (
          <>
            {custom.length > 0 && (
              <details className={styles.group} open>
                <summary>Added by cooks</summary>
                <ul className={styles.chips}>{custom.map((n) => chip(n, ""))}</ul>
              </details>
            )}
            {INGREDIENT_CATEGORIES.map((category, i) => (
              <details key={category} className={styles.group} open={i === 0 && !custom.length}>
                <summary>{category}</summary>
                <ul className={styles.chips}>{found.filter((f) => f.category === category).map((f) => chip(f.name, f.id))}</ul>
              </details>
            ))}
          </>
        )}
      </div>
    </div>
  );
}

export function Library({ target, onIngredient, onAction }: {
  /** What a picked item will attach to, in words. */
  target: { ingredient: string; action: string };
  onIngredient: (name: string, ref: string) => void;
  onAction: (id: string) => void;
}) {
  return (
    <Tabs.Root defaultValue="ingredients" className={styles.root}>
      <Tabs.List className={styles.tabs} aria-label="Library">
        <Tabs.Trigger value="ingredients" className={styles.tab}>Ingredients</Tabs.Trigger>
        <Tabs.Trigger value="actions" className={styles.tab}>Actions</Tabs.Trigger>
      </Tabs.List>
      <Tabs.Content value="ingredients" className={styles.content}>
        {target.ingredient && <p className={styles.target}>{target.ingredient}</p>}
        <IngredientList onPick={onIngredient} />
      </Tabs.Content>
      <Tabs.Content value="actions" className={styles.content}>
        {target.action && <p className={styles.target}>{target.action}</p>}
        <ActionList onPick={onAction} />
      </Tabs.Content>
    </Tabs.Root>
  );
}
