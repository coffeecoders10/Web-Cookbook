"use client";

import { useContext, useId, useState } from "react";
import { ArrowDown, ArrowUp, Check, Pencil, Plus, ShoppingBasket, Trash2, Wand2, X } from "lucide-react";
import { addStep, canSwap, itemName, itemsOf, makesIngredient, materials, outline, removePart, removeStep, renamePart, swapSteps, updateStep, type Material, type StepDraft } from "@/lib/graph/form";
import { UNIT_OPTIONS } from "@/lib/graph/measure";
import { addIngredient, makeIngredient, removeNodes, updateNode } from "@/lib/graph/ops";
import { readIngredient, readStep } from "@/lib/graph/typed";
import { indexGraph } from "@/lib/graph/traverse";
import type { ActionNode, Graph, IngredientNode } from "@/lib/graph/types";
import { writeRecipe } from "@/lib/graph/write";
import { actionDef } from "@/lib/library/actions";
import { cleanName } from "@/lib/library/custom";
import { searchIngredients } from "@/lib/library/ingredients";
import { ActionList, SharedWords } from "./library";
import styles from "./recipe-form.module.css";

const PREP_VERBS = ["wash", "peel", "chop", "slice", "dice", "mince", "grate", "whisk", "mix", "soak", "marinate"];
const COOK_VERBS = ["heat", "add", "mix", "whisk", "saute", "fry", "boil", "simmer", "bake", "rest", "serve"];

type Edit = (next: Graph, tag?: string) => void;

/** Where the open step card is: a new step somewhere, or one being changed. */
type Open = { kind: "new"; part: string | null; after?: string | null } | { kind: "change"; step: string };

/**
 * The everyday way to write a recipe: fill the basket, then write steps as cards.
 * It edits the same graph as the diagram, so nothing has to be converted.
 */
export function RecipeForm({ graph, edit }: { graph: Graph; edit: Edit }) {
  const index = indexGraph(graph);
  const { prep, parts } = outline(graph);
  // Get ready says how much of each thing to prepare.
  const prepared = new Set(prep.map((s) => s.id));
  const measured = writeRecipe(graph, { group: false, amounts: true }).quick.filter((s) => prepared.has(s.id));
  const sentences = new Map([...writeRecipe(graph, { group: false }).quick, ...measured].map((s) => [s.id, s.text]));
  const [open, setOpen] = useState<Open | null>(null);
  // Parts that have a name but no step yet are not in the graph.
  const [started, setStarted] = useState<string[]>([]);
  const id = useId();

  const named = parts.filter((p) => p.name).map((p) => p.name);
  // The unnamed card steps aside once there are named ones and nothing is in it.
  const filled = parts.filter((p) => p.steps.length).map((p) => p.name);
  const empty = started.filter((n) => !named.includes(n));
  const all = filled.length || empty.length ? [...filled, ...empty] : [""];
  /** The other cards a card takes in, by name. */
  const uses = (name: string) => {
    const steps = parts.find((p) => p.name === name)?.steps ?? [];
    const inputs = new Set(steps.flatMap((s) => (index.into.get(s.id) ?? []).map((e) => e.from)));
    return parts.filter((p) => p.name !== name && p.steps.some((s) => inputs.has(index.from.get(s.id)?.[0]?.to ?? ""))).map((p) => p.name || "Main dish");
  };
  const taken = (name: string) => all.some((n) => n.toLowerCase() === name.toLowerCase()) || name.toLowerCase() === "main dish";

  const startPart = () => {
    let n = all.length + 1;
    while (taken(`Card ${n}`)) n++;
    const name = `Card ${n}`;
    setStarted([...started, name]);
    setOpen({ kind: "new", part: name });
  };

  const rename = (from: string, to: string) => {
    if (!to || to === from || taken(to)) return false;
    setStarted(started.map((n) => (n === from ? to : n)));
    if (open?.kind === "new" && open.part === from) setOpen({ ...open, part: to });
    edit(renamePart(graph, from, to));
    return true;
  };

  const dropPart = (name: string) => {
    setStarted(started.filter((n) => n !== name));
    setOpen(null);
    edit(removePart(graph, name));
  };

  /** The steps of one block, with a card opening wherever one is being written. */
  const steps = (part: string | null, list: ActionNode[]) => {
    const here = open?.kind === "new" && open.part === part ? open : null;
    const composer = (after?: string | null) => (
      <StepCard
        key={`new-${after}`}
        graph={graph}
        edit={edit}
        part={part}
        onClose={() => setOpen(null)}
        onSave={(draft) => {
          const next = addStep(graph, part ?? "", draft, after);
          edit(next);
          // Stay ready for the step that follows this one.
          const added = next.nodes.find((n) => n.kind === "action" && !index.byId.has(n.id))!;
          // A new ingredient lands under "Get ready", so this card stays where it is.
          const elsewhere = part !== null && makesIngredient(graph, draft);
          setOpen({ kind: "new", part, after: after === undefined || elsewhere ? after : added.id });
        }}
      />
    );
    return (
      <>
        <ol className={styles.steps}>
          {here && here.after === null && <li>{composer(null)}</li>}
          {list.map((step, i) => {
            const before = list[i - 1];
            const after = list[i + 1];
            return (
              <li key={step.id}>
                {part !== null && !here && (
                  <button type="button" className={styles.between} onClick={() => setOpen({ kind: "new", part, after: before?.id ?? null })}>
                    <Plus size={16} aria-hidden /> <span>Add a step before step {i + 1}</span>
                  </button>
                )}
                {open?.kind === "change" && open.step === step.id ? (
                  <StepCard
                    graph={graph}
                    edit={edit}
                    part={part}
                    step={step}
                    onClose={() => setOpen(null)}
                    onSave={(draft) => { edit(updateStep(graph, step.id, draft)); setOpen(null); }}
                  />
                ) : (
                  <div className={styles.step}>
                    <span className={styles.number} aria-hidden>{i + 1}</span>
                    <p>{sentences.get(step.id) ?? `${actionDef(step.action).name}: nothing added yet.`}</p>
                    <div className={styles.tools}>
                      {part !== null && (
                        <>
                          <button type="button" className="icon-button" disabled={!before || !canSwap(graph, before.id, step.id)} onClick={() => edit(swapSteps(graph, before.id, step.id))} aria-label={`Move step ${i + 1} earlier`}><ArrowUp size={18} aria-hidden /></button>
                          <button type="button" className="icon-button" disabled={!after || !canSwap(graph, step.id, after.id)} onClick={() => edit(swapSteps(graph, step.id, after.id))} aria-label={`Move step ${i + 1} later`}><ArrowDown size={18} aria-hidden /></button>
                        </>
                      )}
                      <button type="button" className="icon-button" onClick={() => setOpen({ kind: "change", step: step.id })} aria-label={`Change step ${i + 1}`}><Pencil size={18} aria-hidden /></button>
                      <button type="button" className="icon-button" onClick={() => { setOpen(null); edit(removeStep(graph, step.id)); }} aria-label={`Remove step ${i + 1}`}><Trash2 size={18} aria-hidden /></button>
                    </div>
                  </div>
                )}
                {here && here.after === step.id && composer(step.id)}
              </li>
            );
          })}
        </ol>
        {here && here.after === undefined ? composer(undefined) : (
          <button type="button" className="button-quiet" onClick={() => setOpen({ kind: "new", part })}>
            <Plus size={18} aria-hidden /> {part === null ? "Add prep work" : list.length ? "Next step" : "Add the first step"}
          </button>
        )}
      </>
    );
  };

  return (
    <div className={styles.form}>
      <Basket graph={graph} edit={edit} />

      <section className={`card ${styles.block}`} aria-labelledby={`${id}-prep`}>
        <h2 id={`${id}-prep`}>Get ready</h2>
        <p className="muted">Washing, chopping, soaking. Skip this if there is none.</p>
        {steps(null, prep)}
      </section>

      {all.map((name, position) => {
        const list = parts.find((p) => p.name === name)?.steps ?? [];
        const last = list.at(-1);
        const result = last && index.from.get(last.id)?.[0]?.to;
        const unused = position < all.length - 1 && result && !index.from.get(result)?.length;
        const taking = uses(name);
        return (
          <section key={name} className={`card ${styles.block}`} aria-label={name || "Cook"}>
            <div className={styles.partHead}>
              <input
                className={styles.partName}
                key={name}
                defaultValue={name}
                placeholder="Cook (name it, like Steamed rice)"
                maxLength={60}
                aria-label="Name of this cook card"
                onFocus={(e) => e.target.select()}
                onBlur={(e) => { if (!rename(name, e.target.value.trim())) e.target.value = name; }}
                onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
              />
              {(name !== "" || list.length > 0) && (
                <button type="button" className="icon-button" onClick={() => dropPart(name)} aria-label={`Remove ${name || "this card"}`}><Trash2 size={18} aria-hidden /></button>
              )}
            </div>
            {taking.length > 0 && <p className="muted">Uses {taking.join(", ")}</p>}
            {steps(name, list)}
            {unused && <p className={styles.hint}>Not used yet. In another card, tap “{name || "Main dish"}” to add it.</p>}
          </section>
        );
      })}

      <div className={styles.newPart}>
        <button type="button" className="button" onClick={startPart}><Plus size={18} aria-hidden /> New cook card</button>
        <p className="muted">For anything made on its own, like steamed rice or a sauce. Name it, then tap it in another card.</p>
      </div>
    </div>
  );
}

/** Type a name, with or without an amount, and it drops into the basket. */
function AddIngredient({ graph, edit, onAdded, label }: { graph: Graph; edit: Edit; onAdded?: (id: string) => void; label: string }) {
  const { words, add: share } = useContext(SharedWords);
  const [query, setQuery] = useState("");
  const id = useId();
  const { name, amount, unit } = readIngredient(query);
  const search = (q: string) => (q ? searchIngredients(q) : []);
  // "eggs" finds the egg.
  const results = search(name).length ? search(name) : search(name.replace(/(es|s)$/i, ""));
  const found = results.slice(0, 6);
  const own = words.ingredients.filter((n) => name && n.toLowerCase().includes(name.toLowerCase())).slice(0, 4);
  const exact = [...found.map((i) => i.name), ...own].some((n) => n.toLowerCase() === name.toLowerCase());

  const put = (chosen: string, ref = "") => {
    const node = { ...makeIngredient(chosen.slice(0, 80), ref), quantity: { amount, unit, qualifier: "" } };
    edit(addIngredient(graph, node));
    onAdded?.(node.id);
    setQuery("");
  };
  /** A word nobody has yet: use it here, and keep it for everyone. */
  const create = () => {
    share("ingredient", name);
    put(cleanName("ingredient", name) ?? name);
  };

  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <input
        id={id}
        className="field"
        value={query}
        placeholder="Like “2 cups rice” or “onion”"
        autoComplete="off"
        enterKeyHint="done"
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || !name || e.nativeEvent.isComposing) return;
          e.preventDefault();
          if (own[0]) put(own[0]);
          else if (found[0]) put(found[0].name, found[0].id);
          else create();
        }}
      />
      {name && (
        <div className={styles.chips}>
          {own.map((n) => <button type="button" key={n} className={styles.chip} onClick={() => put(n)}>{n}</button>)}
          {found.map((i) => <button type="button" key={i.id} className={styles.chip} onClick={() => put(i.name, i.id)}>{i.name}</button>)}
          {!exact && (
            <button type="button" className={styles.chip} onClick={create}>
              <Plus size={18} aria-hidden /> Add “{name}” for everyone
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Basket({ graph, edit }: { graph: Graph; edit: Edit }) {
  const ingredients = graph.nodes.filter((n): n is IngredientNode => n.kind === "ingredient");
  const used = new Set(graph.edges.map((e) => e.from));
  return (
    <section className={`card ${styles.block}`} aria-label="Ingredient basket">
      <h2><ShoppingBasket size={24} aria-hidden /> Basket {ingredients.length > 0 && <span className={styles.count}>{ingredients.length}</span>}</h2>
      <AddIngredient graph={graph} edit={edit} label="What do you need?" />
      <ul>
        {ingredients.map((item) => (
          <li key={item.id} className={styles.ingredient}>
            <span className={styles.name}>
              {item.name}
              {!used.has(item.id) && <span className={styles.unused}>not used yet</span>}
            </span>
            <input
              className="field"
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
              className="field"
              value={item.quantity.unit}
              aria-label={`Unit for ${item.name}`}
              onChange={(e) => edit(updateNode<IngredientNode>(graph, item.id, { quantity: { ...item.quantity, unit: e.target.value } }))}
            >
              {[...new Set([item.quantity.unit, ...UNIT_OPTIONS])].map((u) => <option key={u} value={u}>{u || "whole"}</option>)}
            </select>
            <button type="button" className="icon-button" onClick={() => edit(removeNodes(graph, [item.id]))} aria-label={`Remove ${item.name}`}>
              <X size={20} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

const resultName = (graph: Graph, stepId: string) => {
  const result = graph.edges.find((e) => e.from === stepId)?.to;
  const node = graph.nodes.find((n) => n.id === result);
  return node?.kind === "prep" ? node.name : "";
};

/** One step: say it in a sentence, or tap what goes in and what to do. */
function StepCard({ graph, edit, part, step, onSave, onClose }: {
  graph: Graph;
  edit: Edit;
  /** `null` is prep work. */
  part: string | null;
  step?: ActionNode;
  onSave: (draft: StepDraft) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<StepDraft>(() =>
    step
      ? { action: step.action, items: itemsOf(graph, step.id), params: step.params, name: resultName(graph, step.id) }
      : { action: "", items: [], params: {} },
  );
  const [sentence, setSentence] = useState("");
  const [more, setMore] = useState(false);
  const id = useId();
  const index = indexGraph(graph);

  const offered = materials(graph, part);
  // What a step being changed already holds stays on the card.
  const choices: Material[] = [
    ...offered,
    ...draft.items.filter((i) => index.byId.has(i) && !offered.some((m) => m.id === i)).map((i) => ({ id: i, name: itemName(index, i), part: false })),
  ];
  const items = draft.items.filter((i) => index.byId.has(i));
  const verbs = part === null ? PREP_VERBS : COOK_VERBS;
  const def = draft.action ? actionDef(draft.action) : null;
  // Heating or resting can happen to what is already in the pan; the first step needs something.
  const inPan = part !== null && (step ? itemsOf(graph, step.id).length < (index.into.get(step.id)?.length ?? 0)
    : Boolean(outline(graph).parts.find((p) => p.name === part)?.steps.length));
  const ready = def !== null && (items.length > 0 || (inPan && draft.action !== "add"));

  const toggle = (item: string) =>
    setDraft((d) => ({ ...d, items: d.items.includes(item) ? d.items.filter((i) => i !== item) : [...d.items, item] }));

  const fill = () => {
    const read = readStep(sentence, choices);
    setDraft((d) => ({ action: read.action || d.action, items: read.items.length ? read.items : d.items, params: { ...d.params, ...read.params } }));
  };

  const save = () => {
    if (!ready) return;
    onSave({ ...draft, items, name: draft.name?.trim() });
    setDraft({ action: "", items: [], params: {} });
    setSentence("");
    setMore(false);
  };

  return (
    <div className={styles.card} role="group" aria-label={step ? "Change step" : "New step"}>
      <div className={styles.say}>
        <input
          className="field"
          value={sentence}
          maxLength={200}
          placeholder={part === null ? "Say it: “chop the onion”" : "Say it: “add onion and cook till soft”"}
          aria-label="Describe the step in a sentence"
          onChange={(e) => setSentence(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); fill(); } }}
        />
        <button type="button" className="button-quiet" disabled={!sentence.trim()} onClick={fill}><Wand2 size={18} aria-hidden /> Fill in</button>
      </div>

      <p id={`${id}-how`} className="label">Do what?</p>
      <div className={styles.chips} role="group" aria-labelledby={`${id}-how`}>
        {[...new Set([...verbs, ...(draft.action ? [draft.action] : [])])].map((verb) => (
          <button type="button" key={verb} className={styles.chip} aria-pressed={draft.action === verb} onClick={() => setDraft({ ...draft, action: verb })}>
            {actionDef(verb).name}
          </button>
        ))}
        {/* A step keeps its kind once written, so changing it offers the short list only. */}
        {!step && <button type="button" className="button-quiet" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Fewer" : "More"}</button>}
      </div>
      {more && <div className={styles.all}><ActionList onPick={(verb) => { setDraft({ ...draft, action: verb }); setMore(false); }} /></div>}

      <p id={`${id}-what`} className="label">With what?</p>
      <div className={styles.chips} role="group" aria-labelledby={`${id}-what`}>
        {choices.map((m) => (
          <button type="button" key={m.id} className={m.part ? `${styles.chip} ${styles.partChip}` : styles.chip} aria-pressed={items.includes(m.id)} onClick={() => toggle(m.id)}>
            {items.includes(m.id) && <Check size={16} aria-hidden />} {m.name}
          </button>
        ))}
        {!choices.length && <span className="muted">The basket is empty.</span>}
      </div>
      <details className={styles.missing}>
        <summary>Forgot an ingredient?</summary>
        <AddIngredient graph={graph} edit={edit} onAdded={toggle} label="Put it in the basket" />
      </details>

      {def && def.params.length > 0 && (
        <div className={styles.params}>
          {def.params.map((p) => (
            <label key={p.id}>
              {p.label}
              {p.type === "select" ? (
                <select className="field" value={draft.params[p.id] ?? ""} onChange={(e) => setDraft({ ...draft, params: { ...draft.params, [p.id]: e.target.value } })}>
                  <option value="">Any</option>
                  {p.options!.map((o) => <option key={o}>{o}</option>)}
                </select>
              ) : (
                <input className="field" value={draft.params[p.id] ?? ""} placeholder={p.placeholder} maxLength={120} onChange={(e) => setDraft({ ...draft, params: { ...draft.params, [p.id]: e.target.value } })} />
              )}
            </label>
          ))}
        </div>
      )}

      {def && (step ? part === null : makesIngredient(graph, { ...draft, items })) && (
        <label className={styles.note}>
          {part === null ? "Name what this makes (optional)" : "This goes under “Get ready”. Name what it makes (optional)"}
          <input className="field" value={draft.name ?? ""} maxLength={60} placeholder="Like Masala paste" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </label>
      )}

      <div className={styles.done}>
        <button type="button" className="button" disabled={!ready} onClick={save}>{step ? "Save step" : "Add step"}</button>
        <button type="button" className="button-quiet" onClick={onClose}>{step ? "Cancel" : "Done"}</button>
      </div>
    </div>
  );
}
