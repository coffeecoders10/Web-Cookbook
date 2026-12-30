"use client";

import { useEffect, useEffectEvent, useMemo, useReducer, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { unstable_rethrow, useRouter } from "next/navigation";
import { AlertDialog, Popover, ToggleGroup } from "radix-ui";
import { BookOpen, ChevronLeft, CircleCheck, CircleDot, Copy, LayoutGrid, Plus, Redo2, SlidersHorizontal, Trash2, Undo2, X } from "lucide-react";
import { addToLibrary } from "@/lib/actions/library";
import { saveRecipe, type Saved } from "@/lib/actions/recipes";
import { tiramisu } from "@/lib/graph/example";
import { history, startHistory } from "@/lib/graph/history";
import { autoLayout, placeNew, type Positions } from "@/lib/graph/layout";
import { addIngredient, applyAction, connect, connectionError, disconnect, duplicate, makeIngredient, removeNodes } from "@/lib/graph/ops";
import { indexGraph } from "@/lib/graph/traverse";
import type { Graph } from "@/lib/graph/types";
import { validate } from "@/lib/graph/validate";
import { writeRecipe } from "@/lib/graph/write";
import { actionDef } from "@/lib/library/actions";
import { INGREDIENT_BY_ID } from "@/lib/library/ingredients";
import { cleanName, isKnown, type Custom, type Kind } from "@/lib/library/custom";
import { LIMITS, type Original } from "@/lib/recipes/types";
import { Servings } from "../servings";
import { WrittenRecipe } from "../written-recipe";
import { Inspector, nodeName } from "./inspector";
import { ActionList, Library, SharedWords } from "./library";
import { SimpleEditor } from "./simple-editor";
import styles from "./builder.module.css";

const Canvas = dynamic(() => import("../graph/canvas"), {
  ssr: false,
  loading: () => <p className={`muted ${styles.loading}`} role="status">Setting out the board…</p>,
});

export type BuilderDoc = {
  title: string;
  servings: number;
  tags: string;
  notes: string;
  graph: Graph;
  positions: Positions;
  /** The cook has arranged nodes by hand, so stop arranging for them. */
  manual: boolean;
};

const blankDoc = (): BuilderDoc => ({ title: "", servings: 2, tags: "", notes: "", graph: { nodes: [], edges: [], order: [] }, positions: {}, manual: false });

const exampleDoc = (): BuilderDoc => {
  const graph = tiramisu();
  return { title: "Tiramisu", servings: 6, tags: "Dessert", notes: "", graph, positions: autoLayout(graph), manual: false };
};

type Props = {
  saved?: Saved;
  initial?: BuilderDoc;
  example?: boolean;
  custom: Custom;
  /** Not signed in: free to try the builder, not to save. */
  visitor?: boolean;
  /** Text of a recipe being rebuilt as a graph. */
  original?: Original | null;
};

export function Builder(props: Props) {
  // Next keeps visited routes alive; a fresh visit must start fresh.
  const { bfcacheId } = useRouter();
  return <Editor key={bfcacheId} {...props} />;
}

function Editor({ saved: savedProp, initial, example, custom, original, visitor }: Props) {
  const router = useRouter();
  const [state, dispatch] = useReducer(history<BuilderDoc>, undefined, () =>
    startHistory(initial ?? (example ? exampleDoc() : blankDoc())),
  );
  const doc = state.present;
  const { graph } = doc;

  const [saved, setSaved] = useState(savedProp);
  const [clean, setClean] = useState(doc);
  const dirty = doc !== clean && (saved !== undefined || graph.nodes.length > 0 || doc.title !== "");
  const [saving, startSaving] = useTransition();
  const [error, setError] = useState("");

  const [selection, setSelection] = useState<string[]>([]);
  const [edgeSelection, setEdge] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"add" | "edit" | "recipe" | null>(null);
  const [panel, setPanel] = useState<"selected" | "recipe">("selected");
  const [detailed, setDetailed] = useState(false);
  const [confirm, setConfirm] = useState<"replace" | "open" | "leave" | null>(null);
  const [picker, setPicker] = useState(false);
  const [leaveTo, setLeaveTo] = useState("/");
  const [fit, setFit] = useState(0);
  // The diagram is how a recipe is built; the plain form is there for those who prefer it.
  const [diagram, setDiagram] = useState(true);

  // Added words show at once; the server keeps them for everyone.
  const [words, setWords] = useState(custom);
  const addWord = async (kind: Kind, name: string) => {
    const clean = cleanName(kind, name);
    if (!clean || isKnown(kind, clean, words)) return;
    const key = kind === "action" ? "actions" : "ingredients";
    setWords((w) => ({ ...w, [key]: [...w[key], clean] }));
    if (visitor) {
      setError(`Sign in to add “${clean}” for everyone.`);
      return;
    }
    try {
      const failure = await addToLibrary(kind, clean);
      if (failure) setError(failure.error);
    } catch (e) {
      unstable_rethrow(e);
      setError(`Couldn’t save “${clean}” for everyone. Check your connection and try again.`);
    }
  };

  // Undo can remove what was selected.
  const index = useMemo(() => indexGraph(graph), [graph]);
  const selected = selection.filter((id) => index.byId.has(id));
  const edgeId = graph.edges.some((e) => e.id === edgeSelection) ? edgeSelection : null;
  const single = selected.length === 1 ? index.byId.get(selected[0])! : null;
  const materials = selected.filter((id) => index.byId.get(id)!.kind !== "action");
  const problems = useMemo(() => validate(graph), [graph]);
  const written = useMemo(() => writeRecipe(graph, { title: doc.title }), [graph, doc.title]);

  const patch = (change: Partial<BuilderDoc>, tag?: string) => {
    setError("");
    dispatch({ type: "change", change: (d) => ({ ...d, ...change }), tag });
  };

  /** Every graph edit comes through here so nodes always have a place. */
  const edit = (next: Graph, tag?: string) => {
    if (next === graph) return;
    const reshaped = next.nodes.length !== graph.nodes.length || next.edges.length !== graph.edges.length;
    patch({ graph: next, positions: !reshaped ? doc.positions : doc.manual ? placeNew(next, doc.positions) : autoLayout(next) }, tag);
  };

  const select = (ids: string[]) => {
    setSelection(ids);
    setEdge(null);
    setPanel("selected");
    if (!ids.length) setSheet((s) => (s === "edit" ? null : s));
  };

  /** Ingredients and preparations collect into a group; an action is picked alone. */
  const tap = (id: string) => {
    const material = index.byId.get(id)?.kind !== "action";
    const collecting = material && selected.every((s) => index.byId.get(s)!.kind !== "action");
    if (selected.includes(id)) select(selected.filter((s) => s !== id));
    else select(collecting ? [...selected, id] : [id]);
  };

  const addItem = (name: string, ref: string) => {
    const node = makeIngredient(name.slice(0, 80), ref);
    const into = single?.kind === "action" ? single.id : undefined;
    edit(addIngredient(graph, node, into));
    if (!into) select([node.id]);
  };

  const act = (actionId: string) => {
    // With an action picked, the next one carries on from its result.
    const inputs = single?.kind === "action"
      ? (index.from.get(single.id) ?? []).map((e) => e.to)
      : materials;
    const result = applyAction(graph, actionId, inputs);
    edit(result.graph);
    select([result.actionNodeId]);
    setPicker(false);
    setSheet(null);
  };

  const remove = () => {
    if (edgeId) { edit(disconnect(graph, edgeId)); setEdge(null); return; }
    if (!selected.length) return;
    edit(removeNodes(graph, selected));
    select([]);
  };

  const copy = () => {
    const result = duplicate(graph, selected);
    edit(result.graph);
    select(result.created);
  };

  const link = (from: string, to: string) => {
    const reason = connectionError(graph, from, to);
    if (reason) setError(reason);
    else edit(connect(graph, from, to));
  };

  const tidy = () => {
    patch({ positions: autoLayout(graph), manual: false });
    setFit((f) => f + 1);
  };

  const loadExample = () => {
    patch(exampleDoc());
    select([]);
    setFit((f) => f + 1);
  };
  const askExample = () => {
    if (saved) setConfirm("open");
    else if (graph.nodes.length) setConfirm("replace");
    else loadExample();
  };

  const save = () => {
    if (saving) return;
    if (visitor) {
      setError("Sign in to save recipes.");
      return;
    }
    if (!doc.title.trim()) {
      setError("Give the recipe a name.");
      document.getElementById("recipe-title")?.focus();
      return;
    }
    setError("");
    const snapshot = doc;
    startSaving(async () => {
      try {
        const result = await saveRecipe(
          { title: doc.title, servings: doc.servings, notes: doc.notes, tags: doc.tags.split(","), graph, positions: doc.manual ? doc.positions : {} },
          saved,
        );
        if ("error" in result) setError(result.error);
        else {
          setSaved(result);
          setClean(snapshot);
        }
      } catch (e) {
        unstable_rethrow(e);
        setError("Couldn’t save. Check your connection and try again; your work is still here.");
      }
    });
  };

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const typing = (e.target as HTMLElement).closest("input, textarea, select, [role=dialog], [role=alertdialog]");
    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (key === "s") { e.preventDefault(); save(); }
      else if (!typing && key === "z") { e.preventDefault(); dispatch({ type: e.shiftKey ? "redo" : "undo" }); }
      else if (!typing && key === "y") { e.preventDefault(); dispatch({ type: "redo" }); }
    } else if (!typing && (key === "delete" || key === "backspace")) { e.preventDefault(); remove(); }
    else if (!typing && key === "escape") { select([]); setSheet(null); }
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  const names = selected.map((id) => nodeName(index, index.byId.get(id)!));
  const target = {
    ingredient: single?.kind === "action" ? `Adding into “${actionDef(single.action).name}”` : "",
    action: single?.kind === "action"
      ? `Carries on after “${actionDef(single.action).name}”`
      : materials.length ? `Applies to ${names.join(", ")}` : "Pick ingredients first to connect them in one go",
  };
  const suggestions = suggest(graph, materials);
  const showInspector = single && panel === "selected";

  return (
    <SharedWords value={{ words, add: addWord }}>
    <div className={diagram ? styles.builder : `${styles.builder} ${styles.plain}`}>
      <header className={styles.bar}>
        <Link
          href="/"
          className="icon-button"
          aria-label="Back to all recipes"
          onNavigate={(e) => { if (dirty) { e.preventDefault(); setLeaveTo("/"); setConfirm("leave"); } }}
        >
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1 className="visually-hidden">Recipe builder</h1>
        <input
          id="recipe-title"
          className={styles.title}
          value={doc.title}
          onChange={(e) => patch({ title: e.target.value }, "title")}
          placeholder="Name this recipe"
          aria-label="Recipe name"
          maxLength={LIMITS.title}
          autoComplete="off"
        />
        <div className={styles.tools}>
          <button className="icon-button" onClick={() => dispatch({ type: "undo" })} disabled={!state.past.length} aria-label="Undo" title="Undo (Ctrl+Z)"><Undo2 size={20} aria-hidden /></button>
          <button className="icon-button" onClick={() => dispatch({ type: "redo" })} disabled={!state.future.length} aria-label="Redo" title="Redo (Ctrl+Y)"><Redo2 size={20} aria-hidden /></button>
          {diagram && <button className={`icon-button ${styles.wide}`} onClick={tidy} disabled={!graph.nodes.length} aria-label="Tidy up the graph" title="Tidy up"><LayoutGrid size={20} aria-hidden /></button>}
          <button className={`button-quiet ${styles.example}`} onClick={askExample}>Example</button>
          {diagram && <Checks problems={problems} empty={!graph.nodes.length} onPick={(id) => id && select([id])} />}
          {visitor ? (
            <Link
              href="/login"
              className={`button ${styles.save}`}
              onNavigate={(e) => { if (dirty) { e.preventDefault(); setLeaveTo("/login"); setConfirm("leave"); } }}
            >
              Sign in to save
            </Link>
          ) : saved && !dirty ? (
            <Link href={`/recipes/${saved.id}`} className={`button ${styles.save}`}>View recipe</Link>
          ) : (
            <button className={`button ${styles.save}`} onClick={save} disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </button>
          )}
        </div>
        <p className="visually-hidden" role="status">{saved && !dirty ? "Recipe saved" : ""}</p>
      </header>
      {error && (
        <p className={styles.alert} role="alert">
          {error}
          <button className="icon-button" onClick={() => setError("")} aria-label="Dismiss"><X size={18} aria-hidden /></button>
        </p>
      )}

      <div className={styles.mode}>
        <span>{diagram ? "Building as a diagram. You can save and finish later." : "Fill in what you know. You can save and finish later."}</span>
        <button type="button" className="button-quiet" onClick={() => { setDiagram(!diagram); select([]); setSheet(null); }}>
          {diagram ? "Use the simple form" : "Back to the diagram"}
        </button>
      </div>

      {!diagram && (
        <div className={styles.form}>
          <SimpleEditor graph={graph} edit={edit} />
          <details className={styles.extra}>
            <summary>Servings, labels and notes</summary>
            <div>
              <div className={styles.servings}><span>Amounts are for</span><Servings value={doc.servings} onChange={(servings) => patch({ servings }, "servings")} /></div>
              <label>Labels<input className="field" value={doc.tags} placeholder="Dessert, Italian" maxLength={400} onChange={(e) => patch({ tags: e.target.value }, "tags")} /></label>
              <label>Notes<textarea className="field" rows={3} value={doc.notes} maxLength={LIMITS.notes} onChange={(e) => patch({ notes: e.target.value }, "notes")} /></label>
            </div>
          </details>
          {original && original.steps.length > 0 && (
            <section className={styles.extra}>
              <h2>Your written steps</h2>
              <ol>{original.steps.map((s) => <li key={s.id}>{s.text}{s.detail && ` ${s.detail}`}</li>)}</ol>
            </section>
          )}
        </div>
      )}

      {diagram && (
      <>
      <div className={styles.work}>
        <aside className={`card ${styles.library} ${sheet === "add" ? styles.open : ""}`} aria-label="Add to recipe">
          <SheetHead title="Add" onClose={() => setSheet(null)} />
          <Library target={target} onIngredient={addItem} onAction={act} />
        </aside>

        <div className={`card ${styles.stage}`}>
          <Canvas
            graph={graph}
            positions={doc.positions}
            selected={selected}
            edgeId={edgeId}
            problems={problems}
            fitKey={`${fit}:${graph.nodes.length}`}
            onSelect={tap}
            onSelectEdge={(id) => {
              // A result belongs to its action; only inputs can be disconnected.
              const from = graph.edges.find((e) => e.id === id)?.from;
              if (from && index.byId.get(from)?.kind !== "action") { setSelection([]); setEdge(id); }
            }}
            onClear={() => select([])}
            onMove={(moved) => patch({ positions: { ...doc.positions, ...moved }, manual: true })}
            onConnect={link}
          />

          {!graph.nodes.length && (
            <div className={styles.empty}>
              <h2>What goes in?</h2>
              <ol>
                <li>Add your ingredients.</li>
                <li>Tap the ones that belong together.</li>
                <li>Choose what to do to them.</li>
              </ol>
              <p>The written recipe writes itself as you go.</p>
              <div>
                <button className={`button ${styles.narrow}`} onClick={() => setSheet("add")}><Plus size={18} aria-hidden /> Add an ingredient</button>
                <button className="button-quiet" onClick={askExample}>See the Tiramisu example</button>
              </div>
            </div>
          )}

          {(selected.length > 0 || edgeId) && (
            <div className={`card ${styles.selection}`} role="toolbar" aria-label="Selection">
              <span className={styles.what} role="status">{edgeId ? "Connection" : selected.length === 1 ? names[0] : `${selected.length} selected`}</span>
              {materials.length > 0 && (
                <>
                  {suggestions.map((id) => (
                    <button key={id} className={styles.verb} onClick={() => act(id)}>{actionDef(id).name}</button>
                  ))}
                  <Popover.Root open={picker} onOpenChange={setPicker}>
                    <Popover.Trigger className={styles.verb}>More…</Popover.Trigger>
                    <Popover.Portal>
                      <Popover.Content className={`menu card ${styles.picker}`} side="top" sideOffset={8} collisionPadding={8} aria-label="Choose an action">
                        <ActionList onPick={act} autoFocusSearch />
                      </Popover.Content>
                    </Popover.Portal>
                  </Popover.Root>
                </>
              )}
              {single && (
                <button className={`icon-button ${styles.narrow}`} onClick={() => { setPanel("selected"); setSheet("edit"); }} aria-label="Edit details"><SlidersHorizontal size={20} aria-hidden /></button>
              )}
              {!edgeId && <button className="icon-button" onClick={copy} aria-label="Duplicate"><Copy size={20} aria-hidden /></button>}
              <button className="icon-button" onClick={remove} aria-label={edgeId ? "Remove connection" : "Delete"}><Trash2 size={20} aria-hidden /></button>
              <button className="icon-button" onClick={() => select([])} aria-label="Clear selection"><X size={20} aria-hidden /></button>
            </div>
          )}
        </div>

        <aside className={`card ${styles.side} ${sheet === "edit" || sheet === "recipe" ? styles.open : ""}`} aria-label={showInspector ? "Details" : "Written recipe"}>
          <SheetHead title={sheet === "edit" ? "Details" : "Recipe"} onClose={() => setSheet(null)} />
          <div className={styles.scroll}>
            {single && sheet !== "recipe" && (
              <ToggleGroup.Root type="single" className={styles.switch} value={panel} onValueChange={(v) => v && setPanel(v as typeof panel)} aria-label="Side panel">
                <ToggleGroup.Item value="selected">Details</ToggleGroup.Item>
                <ToggleGroup.Item value="recipe">Recipe</ToggleGroup.Item>
              </ToggleGroup.Root>
            )}
            {showInspector && sheet !== "recipe" ? (
              <Inspector
                graph={graph}
                node={single}
                problems={problems}
                edit={edit}
                onContinue={() => { setPicker(true); setSheet(null); }}
                onDuplicate={copy}
                onDelete={remove}
              />
            ) : (
              <>
                <ToggleGroup.Root type="single" className={styles.switch} value={detailed ? "detailed" : "quick"} onValueChange={(v) => v && setDetailed(v === "detailed")} aria-label="Recipe view">
                  <ToggleGroup.Item value="quick">Quick</ToggleGroup.Item>
                  <ToggleGroup.Item value="detailed">Detailed</ToggleGroup.Item>
                </ToggleGroup.Root>
                <WrittenRecipe written={written} detailed={detailed} notes={doc.notes} />
                <details className={styles.about}>
                  <summary>Servings, tags and notes</summary>
                  <div>
                    <div className={styles.servings}><span>Amounts are for</span><Servings value={doc.servings} onChange={(servings) => patch({ servings }, "servings")} /></div>
                    <label>Tags<input className="field" value={doc.tags} placeholder="Dessert, Italian" maxLength={400} onChange={(e) => patch({ tags: e.target.value }, "tags")} /></label>
                    <label>Notes<textarea className="field" rows={3} value={doc.notes} maxLength={LIMITS.notes} onChange={(e) => patch({ notes: e.target.value }, "notes")} /></label>
                  </div>
                </details>
                {original && original.steps.length > 0 && (
                  <section className={styles.original}>
                    <h2>Your written steps</h2>
                    <p className="muted">Kept as they were. Rebuild them on the canvas.</p>
                    <ol>{original.steps.map((s) => <li key={s.id}>{s.text}{s.detail && ` ${s.detail}`}</li>)}</ol>
                  </section>
                )}
              </>
            )}
          </div>
        </aside>
      </div>

      <nav className={styles.dock} aria-label="Builder">
        <button className="button" onClick={() => setSheet(sheet === "add" ? null : "add")} aria-expanded={sheet === "add"}><Plus size={20} aria-hidden /> Add</button>
        <button className="button-quiet" onClick={() => { setPanel("recipe"); setSheet(sheet === "recipe" ? null : "recipe"); }} aria-expanded={sheet === "recipe"}><BookOpen size={20} aria-hidden /> Recipe</button>
        <button className="button-quiet" onClick={tidy} disabled={!graph.nodes.length}><LayoutGrid size={20} aria-hidden /> Tidy</button>
      </nav>
      </>
      )}

      <AlertDialog.Root open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="overlay" />
          <AlertDialog.Content className="dialog card">
            <AlertDialog.Title asChild>
              <h2>{confirm === "leave" ? "Leave without saving?" : confirm === "open" ? "Open the example?" : "Replace what’s on the canvas?"}</h2>
            </AlertDialog.Title>
            <AlertDialog.Description>
              {confirm === "leave"
                ? "Changes since your last save will be lost."
                : confirm === "open"
                  ? dirty
                    ? "It opens as a new recipe. Changes you haven’t saved here will be lost."
                    : "It opens as a new recipe. This one stays as it is."
                  : "The Tiramisu example takes its place. Undo brings your work back."}
            </AlertDialog.Description>
            <div className="dialog-actions">
              <AlertDialog.Cancel className="button-quiet">Keep editing</AlertDialog.Cancel>
              <AlertDialog.Action
                className="button"
                onClick={() => {
                  if (confirm === "leave") router.push(leaveTo);
                  else if (confirm === "open") router.push(`/recipes/new?example=${Date.now()}`);
                  else loadExample();
                }}
              >
                {confirm === "leave" ? "Leave" : confirm === "open" ? "Open example" : "Load example"}
              </AlertDialog.Action>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </div>
    </SharedWords>
  );
}

function SheetHead({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className={styles.sheetHead}>
      <strong>{title}</strong>
      <button className="icon-button" onClick={onClose} aria-label={`Close ${title}`}><X size={20} aria-hidden /></button>
    </div>
  );
}

/** Quiet until asked: a count in the top bar, the detail in a popover. */
function Checks({ problems, empty, onPick }: { problems: ReturnType<typeof validate>; empty: boolean; onPick: (id: string) => void }) {
  if (empty) return null;
  const errors = problems.filter((p) => p.level === "error").length;
  return (
    <Popover.Root>
      <Popover.Trigger className={`icon-button ${styles.checks}`} data-state-kind={errors ? "error" : problems.length ? "warn" : "ok"} aria-label={problems.length ? `${problems.length} things to check` : "Nothing to fix"}>
        {problems.length ? <><CircleDot size={20} aria-hidden /><span aria-hidden>{problems.length}</span></> : <CircleCheck size={20} aria-hidden />}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className={`menu card ${styles.problems}`} align="end" sideOffset={6} collisionPadding={8}>
          {problems.length === 0 ? (
            <p>Every ingredient finds its way into the dish. This checks the structure only, not taste or food safety.</p>
          ) : (
            <ul>
              {problems.map((p) => (
                <li key={p.nodeId + p.message}>
                  <Popover.Close className="menu-item" onClick={() => onPick(p.nodeId)}>
                    <span className={p.level === "error" ? "error" : undefined}>{p.message}</span>
                  </Popover.Close>
                </li>
              ))}
            </ul>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Three likely next moves for what is selected. */
function suggest(graph: Graph, ids: string[]): string[] {
  const nodes = graph.nodes.filter((n) => ids.includes(n.id));
  const categories = nodes.map((n) => (n.kind === "ingredient" ? (INGREDIENT_BY_ID.get(n.ref)?.category ?? "") : "made"));
  if (categories.every((c) => c === "Vegetables" || c === "Fruits" || c === "Herbs")) return ["chop", "slice", nodes.length > 1 ? "mix" : "wash"];
  if (categories.every((c) => c === "made")) return nodes.length > 1 ? ["layer", "mix", "fold"] : ["rest", "bake", "refrigerate"];
  if (categories.includes("Oils and fats")) return ["saute", "fry", "mix"];
  if (nodes.length === 1) return ["chop", "whip", "boil"];
  return ["mix", "whisk", "simmer"];
}
