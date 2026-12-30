"use client";

import { useContext, useId, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { addIngredient, applyAction, dropStep, makeIngredient, removeNodes, updateNode } from "@/lib/graph/ops";
import { UNIT_OPTIONS } from "@/lib/graph/measure";
import { indexGraph, reorder, schedule } from "@/lib/graph/traverse";
import type { ActionNode, Graph, IngredientNode } from "@/lib/graph/types";
import { prepName, writeRecipe } from "@/lib/graph/write";
import { actionDef } from "@/lib/library/actions";
import { cleanName } from "@/lib/library/custom";
import { searchIngredients } from "@/lib/library/ingredients";
import { ActionList, SharedWords } from "./library";
import styles from "./simple-editor.module.css";

/** The words most recipes need; the rest are one tap away. */
const COMMON = ["chop", "slice", "mix", "whisk", "fry", "boil", "simmer", "bake", "rest", "refrigerate", "layer", "serve"];

/**
 * The everyday way to write a recipe: ingredients, then steps. It edits the same
 * graph as the diagram, so nothing has to be converted between the two.
 */
export function SimpleEditor({ graph, edit }: {
  graph: Graph;
  edit: (next: Graph, tag?: string) => void;
}) {
  const { words, add: share } = useContext(SharedWords);
  const custom = words.ingredients;
  const index = indexGraph(graph);
  const ingredients = graph.nodes.filter((n): n is IngredientNode => n.kind === "ingredient");
  const actions = schedule(graph, index);
  const sentences = new Map(writeRecipe(graph, { group: false }).quick.map((s) => [s.id, s.text]));

  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const listId = useId();

  const typed = query.trim();
  const found = typed ? searchIngredients(typed).slice(0, 8) : [];
  const own = custom.filter((n) => typed && n.toLowerCase().includes(typed.toLowerCase()));
  const exact = [...found.map((i) => i.name), ...own].some((n) => n.toLowerCase() === typed.toLowerCase());

  const add = (name: string, ref = "") => {
    edit(addIngredient(graph, makeIngredient(name.slice(0, 80), ref)));
    setQuery("");
  };

  /** A word nobody has yet: use it here, and keep it for everyone. */
  const create = () => {
    share("ingredient", typed);
    add(cleanName("ingredient", typed) ?? typed);
  };

  // Results not yet used come first: they are usually what the next step is about.
  const made = graph.nodes.flatMap((n) =>
    n.kind === "prep" && !index.from.get(n.id)?.length ? [{ id: n.id, name: prepName(index, n) }] : [],
  );
  const materials = [...made, ...ingredients];
  const chosen = picked.filter((id) => materials.some((m) => m.id === id));

  const addStep = (action: string) => {
    edit(applyAction(graph, action, chosen).graph);
    setPicked([]);
    setAll(false);
  };

  const move = (id: string, by: -1 | 1) => {
    const order = reorder(graph, id, by);
    if (order) edit({ ...graph, order });
  };

  const setParam = (node: ActionNode, param: string, value: string) =>
    edit(updateNode<ActionNode>(graph, node.id, { params: { ...node.params, [param]: value } }), `${node.id}.${param}`);

  return (
    <div className={`card ${styles.column}`}>
      <section aria-labelledby={`${listId}-ingredients`}>
        <h2 id={`${listId}-ingredients`}>Ingredients</h2>
        <ul>
          {ingredients.map((item) => (
            <li key={item.id} className={styles.ingredient}>
              <span className={styles.name}>{item.name}</span>
              <input
                className={`field ${styles.amount}`}
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={item.quantity.amount ?? ""}
                placeholder="Amount"
                aria-label={`Amount of ${item.name}`}
                onChange={(e) =>
                  edit(updateNode<IngredientNode>(graph, item.id, {
                    quantity: { ...item.quantity, amount: e.target.value === "" ? null : Number(e.target.value) },
                  }), `${item.id}.amount`)
                }
              />
              <select
                className={`field ${styles.unit}`}
                value={item.quantity.unit}
                aria-label={`Unit for ${item.name}`}
                onChange={(e) => edit(updateNode<IngredientNode>(graph, item.id, { quantity: { ...item.quantity, unit: e.target.value } }))}
              >
                {[...new Set([item.quantity.unit, ...UNIT_OPTIONS])].map((u) => <option key={u} value={u}>{u || "whole"}</option>)}
              </select>
              <button type="button" className="icon-button" onClick={() => edit(removeNodes(graph, [item.id]))} aria-label={`Remove ${item.name}`}>
                <Trash2 size={20} aria-hidden />
              </button>
            </li>
          ))}
        </ul>

        <label className="label" htmlFor={`${listId}-add`}>Add an ingredient</label>
        <input
          id={`${listId}-add`}
          className="field"
          value={query}
          placeholder="Type a name, like onion"
          autoComplete="off"
          enterKeyHint="done"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || !typed || e.nativeEvent.isComposing) return;
            e.preventDefault();
            if (own[0]) add(own[0]);
            else if (found[0]) add(found[0].name, found[0].id);
            else create();
          }}
        />
        {typed && (
          <div className={styles.chips}>
            {own.map((n) => <button type="button" key={n} className={styles.chip} onClick={() => add(n)}>{n}</button>)}
            {found.map((i) => <button type="button" key={i.id} className={styles.chip} onClick={() => add(i.name, i.id)}>{i.name}</button>)}
            {!exact && (
              <button type="button" className={styles.chip} onClick={create}>
                <Plus size={18} aria-hidden /> Add “{typed}” for everyone
              </button>
            )}
          </div>
        )}
      </section>

      <section aria-labelledby={`${listId}-steps`}>
        <h2 id={`${listId}-steps`}>Steps</h2>
        <ol>
          {actions.map((node, i) => (
            <li key={node.id} className={styles.step}>
              <span className={styles.number} aria-hidden>{i + 1}</span>
              <div>
                <p>{sentences.get(node.id) ?? `${actionDef(node.action).name}: nothing added yet.`}</p>
                {actionDef(node.action).params.filter((p) => p.id === "duration" || p.id === "temperature").map((p) => (
                  <label key={p.id} className={styles.param}>
                    {p.id === "duration" ? "How long?" : "How hot? (°C)"}
                    <input className="field" value={node.params[p.id] ?? ""} placeholder={p.placeholder} maxLength={120} onChange={(e) => setParam(node, p.id, e.target.value)} />
                  </label>
                ))}
                <div className={styles.tools}>
                  <button type="button" className="button-quiet" disabled={!reorder(graph, node.id, -1)} onClick={() => move(node.id, -1)}><ArrowUp size={18} aria-hidden /> Earlier</button>
                  <button type="button" className="button-quiet" disabled={!reorder(graph, node.id, 1)} onClick={() => move(node.id, 1)}><ArrowDown size={18} aria-hidden /> Later</button>
                  <button type="button" className="button-danger" onClick={() => edit(dropStep(graph, node.id))}><Trash2 size={18} aria-hidden /> Remove</button>
                </div>
              </div>
            </li>
          ))}
        </ol>

        <div className={styles.builder}>
          <h3>Add a step</h3>
          {materials.length === 0 ? (
            <p className="muted">Add an ingredient first.</p>
          ) : (
            <>
              <p id={`${listId}-what`} className="label">1. Tap what goes in</p>
              <div className={styles.chips} role="group" aria-labelledby={`${listId}-what`}>
                {materials.map((m) => (
                  <button
                    type="button"
                    key={m.id}
                    className={styles.chip}
                    aria-pressed={chosen.includes(m.id)}
                    onClick={() => setPicked(chosen.includes(m.id) ? chosen.filter((id) => id !== m.id) : [...chosen, m.id])}
                  >
                    {m.name}
                  </button>
                ))}
              </div>
              <p id={`${listId}-how`} className="label">2. Tap what to do</p>
              <div className={styles.chips} role="group" aria-labelledby={`${listId}-how`}>
                {COMMON.map((id) => (
                  <button type="button" key={id} className={styles.verb} disabled={!chosen.length} onClick={() => addStep(id)}>{actionDef(id).name}</button>
                ))}
                <button type="button" className="button-quiet" disabled={!chosen.length} aria-expanded={all} onClick={() => setAll(!all)}>
                  {all ? "Fewer words" : "More words, or add your own"}
                </button>
              </div>
              {all && chosen.length > 0 && <div className={styles.all}><ActionList onPick={addStep} /></div>}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
