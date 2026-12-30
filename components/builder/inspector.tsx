"use client";

import { useContext, useState } from "react";
import { ArrowDown, ArrowUp, Copy, Trash2, X } from "lucide-react";
import { formatAmount, measure, QUALIFIERS, UNIT_OPTIONS, type Problem } from "@/lib/graph/measure";
import { connect, connectionError, disconnect, setFinal, updateEdge, updateNode } from "@/lib/graph/ops";
import { finalPrep, indexGraph, reorder, schedule, type Index } from "@/lib/graph/traverse";
import type { ActionNode, Edge, Graph, GraphNode, IngredientNode, PrepNode, RatioBasis } from "@/lib/graph/types";
import { prepName } from "@/lib/graph/write";
import { ACTION_CATEGORIES, actionDef, ACTIONS } from "@/lib/library/actions";
import { actionId } from "@/lib/library/custom";
import { SharedWords } from "./library";
import { parseLine } from "@/lib/recipes/quantity";
import styles from "./inspector.module.css";

export type EditGraph = (graph: Graph, tag?: string) => void;

export const nodeName = (index: Index, node: GraphNode) =>
  node.kind === "ingredient" ? node.name : node.kind === "action" ? actionDef(node.action).name : prepName(index, node);

/** A number field that accepts "1/2" and "1 ½". */
function AmountInput({ value, onChange, ...rest }: { value: number | null; onChange: (v: number | null) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const [text, setText] = useState("");
  const read = (s: string) => (s.trim() ? parseLine(`${s.trim()} x`).amount : null);
  const shown = read(text) === value ? text : value === null ? "" : String(Number(value.toFixed(3)));
  return (
    <input
      {...rest}
      className="field"
      inputMode="decimal"
      autoComplete="off"
      value={shown}
      onChange={(e) => { setText(e.target.value); onChange(read(e.target.value)); }}
    />
  );
}

function UnitSelect({ value, onChange, share, label }: { value: string; onChange: (v: string) => void; share?: boolean; label: string }) {
  const units = share ? ["%", ...UNIT_OPTIONS] : UNIT_OPTIONS;
  return (
    <select className="field" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      {(units.includes(value) ? units : [value, ...units]).map((u) => (
        <option key={u} value={u}>{u === "" ? "whole" : u === "%" ? "% of it" : u}</option>
      ))}
    </select>
  );
}

/** How much of `source` one action takes. */
function PortionField({ graph, index, edge, edit, label }: { graph: Graph; index: Index; edge: Edge; edit: EditGraph; label: string }) {
  const [open, setOpen] = useState(false);
  const source = index.byId.get(edge.from)!;
  const use = measure(graph, index).uses.get(edge.id);
  const split = (index.from.get(edge.from)?.length ?? 0) > 1;
  if (!edge.portion && !split && !open) {
    return (
      <button type="button" className={styles.link} onClick={() => setOpen(true)}>
        Use only part
      </button>
    );
  }
  const fallback = source.kind === "ingredient" && source.quantity.amount !== null ? source.quantity.unit : "%";
  const unit = edge.portion?.unit ?? fallback;
  const set = (amount: number | null, u: string) =>
    edit(updateEdge(graph, edge.id, { portion: amount === null ? null : { amount, unit: u } }), `portion:${edge.id}`);
  return (
    <div className={styles.row}>
      <AmountInput
        aria-label={`${label}: amount`}
        value={edge.portion?.amount ?? null}
        placeholder={use?.portion && !edge.portion ? formatAmount(use.portion.amount, use.portion.unit) : "how much"}
        onChange={(amount) => set(amount, unit)}
      />
      <UnitSelect share label={`${label}: unit`} value={unit} onChange={(u) => edge.portion && set(edge.portion.amount, u)} />
    </div>
  );
}

function UsedIn({ graph, index, node, edit }: { graph: Graph; index: Index; node: GraphNode; edit: EditGraph }) {
  const out = index.from.get(node.id) ?? [];
  if (!out.length) return null;
  return (
    <fieldset className={styles.set}>
      <legend>Used in</legend>
      {out.map((edge) => {
        const action = nodeName(index, index.byId.get(edge.to)!);
        return (
          <div key={edge.id} className={styles.item}>
            <span>{action}</span>
            <PortionField graph={graph} index={index} edge={edge} edit={edit} label={action} />
          </div>
        );
      })}
    </fieldset>
  );
}

function IngredientFields({ graph, index, node, edit }: { graph: Graph; index: Index; node: IngredientNode; edit: EditGraph }) {
  const set = (patch: Partial<IngredientNode>, key: string) => edit(updateNode<IngredientNode>(graph, node.id, patch), `${key}:${node.id}`);
  const quantity = (patch: Partial<IngredientNode["quantity"]>, key: string) => set({ quantity: { ...node.quantity, ...patch } }, key);
  return (
    <>
      <label>Name<input className="field" value={node.name} maxLength={80} onChange={(e) => set({ name: e.target.value, ref: "" }, "name")} onBlur={(e) => !e.target.value.trim() && set({ name: "Ingredient" }, "name")} /></label>
      <fieldset className={styles.set}>
        <legend>Total in the recipe</legend>
        <div className={styles.row}>
          <AmountInput aria-label="Amount" placeholder="amount" value={node.quantity.amount} onChange={(amount) => quantity({ amount }, "amount")} />
          <UnitSelect label="Unit" value={node.quantity.unit} onChange={(unit) => quantity({ unit }, "unit")} />
        </div>
        <input className="field" list="qualifiers" aria-label="Or in words" placeholder="or “to taste”, “as needed”" maxLength={40} value={node.quantity.qualifier} onChange={(e) => quantity({ qualifier: e.target.value }, "qualifier")} />
        <datalist id="qualifiers">{QUALIFIERS.map((q) => <option key={q} value={q} />)}</datalist>
      </fieldset>
      <label>Preparation<input className="field" value={node.prep} maxLength={200} placeholder="cold, at room temperature" onChange={(e) => set({ prep: e.target.value }, "prep")} /></label>
      <UsedIn graph={graph} index={index} node={node} edit={edit} />
    </>
  );
}

function ActionFields({ graph, index, node, edit }: { graph: Graph; index: Index; node: ActionNode; edit: EditGraph }) {
  const { words } = useContext(SharedWords);
  const def = actionDef(node.action);
  const inputs = index.into.get(node.id) ?? [];
  const ratio = inputs.some((e) => e.part !== null);
  const order = schedule(graph, index);
  const step = order.findIndex((a) => a.id === node.id);
  const set = (patch: Partial<ActionNode>, key: string) => edit(updateNode<ActionNode>(graph, node.id, patch), `${key}:${node.id}`);
  const addable = graph.nodes.filter((n) => n.kind !== "action" && !connectionError(graph, n.id, node.id));
  const move = (by: -1 | 1) => { const next = reorder(graph, node.id, by); if (next) edit({ ...graph, order: next }); };
  const toggleRatio = (on: boolean) =>
    edit({ ...graph, edges: graph.edges.map((e) => (e.to === node.id ? { ...e, part: on ? 1 : null } : e)) });

  return (
    <>
      <label>
        Action
        <select className="field" value={node.action} onChange={(e) => set({ action: e.target.value, params: {} }, "action")}>
          {ACTION_CATEGORIES.map((c) => (
            <optgroup key={c} label={c}>
              {ACTIONS.filter((a) => a.category === c).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </optgroup>
          ))}
          {words.actions.length > 0 && (
            <optgroup label="Added by cooks">
              {words.actions.map((name) => <option key={actionId(name)} value={actionId(name)}>{name}</option>)}
            </optgroup>
          )}
          {/* A word this list has not loaded still shows as itself. */}
          {!ACTIONS.some((x) => x.id === node.action) && !words.actions.some((x) => actionId(x) === node.action) && (
            <option value={node.action}>{def.name}</option>
          )}
        </select>
      </label>
      {def.params.map((p) => (
        <label key={p.id}>
          {p.label}
          {p.type === "select" ? (
            <select className="field" value={node.params[p.id] ?? ""} onChange={(e) => set({ params: { ...node.params, [p.id]: e.target.value } }, p.id)}>
              <option value="">Not specified</option>
              {p.options!.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          ) : (
            <input className="field" inputMode={p.type === "number" ? "numeric" : undefined} maxLength={120} placeholder={p.placeholder} value={node.params[p.id] ?? ""} onChange={(e) => set({ params: { ...node.params, [p.id]: e.target.value } }, p.id)} />
          )}
        </label>
      ))}

      <fieldset className={styles.set}>
        <legend>Goes in</legend>
        {inputs.map((edge) => {
          const name = nodeName(index, index.byId.get(edge.from)!);
          return (
            <div key={edge.id} className={styles.item}>
              <span className={styles.itemHead}>
                {name}
                <button type="button" className="icon-button" aria-label={`Take ${name} out`} onClick={() => edit(disconnect(graph, edge.id))}><X size={18} aria-hidden /></button>
              </span>
              <PortionField graph={graph} index={index} edge={edge} edit={edit} label={name} />
              {ratio && (
                <label className={styles.parts}>
                  Parts
                  <AmountInput value={edge.part} onChange={(part) => edit(updateEdge(graph, edge.id, { part }), `part:${edge.id}`)} />
                </label>
              )}
            </div>
          );
        })}
        {addable.length > 0 && (
          <select className="field" value="" aria-label="Add an input" onChange={(e) => edit(connect(graph, e.target.value, node.id))}>
            <option value="">Add something already on the canvas…</option>
            {addable.map((n) => <option key={n.id} value={n.id}>{nodeName(index, n)}</option>)}
          </select>
        )}
        {inputs.length > 1 && (
          <label className={styles.check}>
            <input type="checkbox" checked={ratio} onChange={(e) => toggleRatio(e.target.checked)} /> Set a ratio
          </label>
        )}
        {ratio && (
          <label>
            Ratio measured by
            <select className="field" value={node.ratioBasis} onChange={(e) => set({ ratioBasis: e.target.value as RatioBasis }, "basis")}>
              <option value="weight">weight</option>
              <option value="volume">volume</option>
              <option value="count">count</option>
            </select>
          </label>
        )}
      </fieldset>

      {order.length > 1 && step >= 0 && (
        <div className={styles.order}>
          <span>Step {step + 1} of {order.length}</span>
          <button type="button" className="icon-button" aria-label="Do this earlier" disabled={!reorder(graph, node.id, -1)} onClick={() => move(-1)}><ArrowUp size={18} aria-hidden /></button>
          <button type="button" className="icon-button" aria-label="Do this later" disabled={!reorder(graph, node.id, 1)} onClick={() => move(1)}><ArrowDown size={18} aria-hidden /></button>
        </div>
      )}
    </>
  );
}

function PrepFields({ graph, index, node, edit }: { graph: Graph; index: Index; node: PrepNode; edit: EditGraph }) {
  const isFinal = finalPrep(graph, index)?.id === node.id;
  return (
    <>
      <label>Name<input className="field" value={node.name} maxLength={80} placeholder={prepName(index, { ...node, name: "" })} onChange={(e) => edit(updateNode<PrepNode>(graph, node.id, { name: e.target.value }), `name:${node.id}`)} /></label>
      <label className={styles.check}>
        <input type="checkbox" checked={isFinal} disabled={isFinal && !node.final} onChange={(e) => edit(setFinal(graph, node.id, e.target.checked))} /> This is the finished dish
      </label>
      <UsedIn graph={graph} index={index} node={node} edit={edit} />
    </>
  );
}

export function Inspector({ graph, node, problems, edit, onContinue, onDuplicate, onDelete }: {
  graph: Graph;
  node: GraphNode;
  problems: Problem[];
  edit: EditGraph;
  onContinue: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const index = indexGraph(graph);
  const own = problems.filter((p) => p.nodeId === node.id);
  const props = { graph, index, edit };
  return (
    <div key={node.id} className={styles.inspector}>
      <h2>{nodeName(index, node)}</h2>
      {node.kind === "action" && <p className="muted">{actionDef(node.action).description}</p>}
      {own.map((p) => <p key={p.message} className={p.level === "error" ? "error" : styles.warn}>{p.message}</p>)}
      {node.kind === "ingredient" && <IngredientFields {...props} node={node} />}
      {node.kind === "action" && <ActionFields {...props} node={node} />}
      {node.kind === "prep" && (
        <>
          <PrepFields {...props} node={node} />
          <button type="button" className="button" onClick={onContinue}>Choose what to do next</button>
        </>
      )}
      <label>
        Note
        <textarea className="field" rows={2} maxLength={2000} value={node.note} placeholder="Shown in the detailed recipe" onChange={(e) => edit(updateNode(graph, node.id, { note: e.target.value }), `note:${node.id}`)} />
      </label>
      <div className={styles.foot}>
        <button type="button" className="button-quiet" onClick={onDuplicate}><Copy size={18} aria-hidden /> Duplicate</button>
        <button type="button" className="button-danger" onClick={onDelete}><Trash2 size={18} aria-hidden /> Delete</button>
      </div>
    </div>
  );
}
