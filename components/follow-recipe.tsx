"use client";

import { useEffect, useMemo, useRef } from "react";
import dynamic from "next/dynamic";
import { ArrowLeft, ArrowRight, Check, RotateCcw, X } from "lucide-react";
import { cardDiagram, finishedNodes, stages } from "@/lib/graph/follow";
import type { ActionNode, Graph } from "@/lib/graph/types";
import type { Written } from "@/lib/graph/write";
import { actionDef } from "@/lib/library/actions";
import type { Session } from "./follow-session";
import styles from "./follow-recipe.module.css";

const Canvas = dynamic(() => import("./graph/canvas"), { ssr: false });

type Card = { title: string; steps: { id: string; text: string; action?: ActionNode }[]; actions: ActionNode[] };

/** The screen stays on while someone is cooking from it, where the browser allows. */
function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let done = false;
    const request = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        lock = await navigator.wakeLock?.request("screen");
        if (done) await lock?.release();
      } catch {
        // Low battery or not supported: the screen dims as usual.
      }
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", request);
      lock?.release().catch(() => {});
    };
  }, []);
}

/** The part of the recipe's graph this card works on, greying out as steps are ticked. */
function CardGraph({ graph, actions, ticked, factor, shown }: {
  graph: Graph;
  actions: ActionNode[];
  ticked: string;
  factor: number;
  /** Cards far from the one in view keep their space but are not drawn. */
  shown: boolean;
}) {
  const drawing = useMemo(() => cardDiagram(graph, actions), [graph, actions]);
  const faded = useMemo(() => finishedNodes(graph, actions, new Set(ticked.split(" "))), [graph, actions, ticked]);
  return (
    <div className={styles.graph} style={{ aspectRatio: `${drawing.width + 24} / ${drawing.height + 24}`, maxWidth: drawing.width + 24 }} aria-hidden inert>
      {shown && <Canvas graph={graph} positions={drawing.positions} only={drawing.positions} faded={faded} factor={factor} inPage />}
    </div>
  );
}

/**
 * Cooking along: gather the ingredients, then one card for each stage of the
 * recipe. Swipe or use the buttons; looking ahead changes nothing.
 */
export function FollowRecipe({ graph, factor, written, session, update, onClose }: {
  graph: Graph | null;
  /** Scales the amounts written in the graph. */
  factor: number;
  written: Written;
  session: Session;
  update: (change: Partial<Session>) => void;
  onClose: () => void;
}) {
  useAwake();
  const track = useRef<HTMLDivElement>(null);

  const cards = useMemo<Card[]>(() => {
    // A recipe kept as plain text has no order to work out: one step to a card.
    if (!graph) return written.detailed.map((s, i) => ({ title: `Step ${i + 1}`, steps: [s], actions: [] }));
    const text = new Map(written.detailed.map((s) => [s.id, s.text]));
    const all = stages(graph);
    const cooking = all.filter((s) => !s.ready).length;
    return all.map((stage, i) => ({
      title: stage.ready ? "Get ready" : `Cook ${i + 1 - (all.length - cooking)} of ${cooking}`,
      actions: stage.steps,
      steps: stage.steps.map((a) => ({ id: a.id, text: text.get(a.id) ?? actionDef(a.action).name, action: a })),
    }));
  }, [graph, written]);

  const ticks = new Set(session.ticks);
  const have = (id: string) => ticks.has(`i:${id}`);
  const missing = written.ingredients.filter((i) => !have(i.id));
  const total = cards.length + 1;
  const current = Math.min(session.card, total - 1);
  const steps = cards.flatMap((c) => c.steps);
  const finished = steps.length > 0 && steps.every((s) => ticks.has(s.id));

  const go = (card: number) => {
    const el = track.current;
    el?.scrollTo({ left: card * el.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    update({ card });
  };
  // Back where the cook was after a reload.
  const start = useRef(current);
  useEffect(() => {
    const el = track.current;
    if (el) el.scrollLeft = start.current * el.clientWidth;
  }, []);

  const tick = (key: string, on: boolean) =>
    update({ ticks: on ? [...session.ticks, key] : session.ticks.filter((t) => t !== key) });

  /** Tick everything on the card and move to the next. */
  const complete = (card: Card, at: number) => {
    update({ ticks: [...new Set([...session.ticks, ...card.steps.map((s) => s.id)])] });
    const el = track.current;
    const next = Math.min(at + 1, total - 1);
    el?.scrollTo({ left: next * el.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  const check = (key: string, on: boolean, children: React.ReactNode) => (
    <label className={styles.check}>
      <input type="checkbox" checked={on} onChange={(e) => tick(key, e.target.checked)} />
      <span>{children}</span>
    </label>
  );

  return (
    <div className={styles.follow}>
      <div className={styles.bar}>
        <button type="button" className="button-quiet" onClick={onClose}><X size={20} aria-hidden /> Stop following</button>
        <button type="button" className="button-quiet" onClick={() => { update({ ticks: [], card: 0 }); track.current?.scrollTo({ left: 0 }); }}>
          <RotateCcw size={18} aria-hidden /> Start over
        </button>
      </div>
      <progress className={styles.progress} max={steps.length || 1} value={steps.filter((s) => ticks.has(s.id)).length} aria-label="Steps done" />

      <div
        className={styles.track}
        ref={track}
        onScroll={(e) => {
          const el = e.currentTarget;
          const card = Math.round(el.scrollLeft / el.clientWidth);
          // Only once it has come to rest on a card.
          if (card !== current && Math.abs(el.scrollLeft - card * el.clientWidth) < 2) update({ card });
        }}
      >
        <section className={styles.slide} inert={current !== 0} aria-label="Ingredients">
          <h2>What you need</h2>
          <ul>
            {written.ingredients.map((line) => (
              <li key={line.id}>
                {check(`i:${line.id}`, have(line.id), <><strong>{line.quantity}</strong> {line.name}{line.prep && `, ${line.prep}`}</>)}
              </li>
            ))}
          </ul>
          {missing.length > 0 && written.ingredients.length > missing.length && (
            <p className={styles.missing}>Still need: {missing.map((m) => m.name).join(", ")}</p>
          )}
          <div className={styles.foot}>
            {missing.length > 0 && (
              <button type="button" className="button-quiet" onClick={() => update({ ticks: [...new Set([...session.ticks, ...written.ingredients.map((i) => `i:${i.id}`)])] })}>
                I have everything
              </button>
            )}
            <button type="button" className="button" disabled={!cards.length} onClick={() => go(1)}>Start cooking <ArrowRight size={18} aria-hidden /></button>
          </div>
        </section>

        {cards.map((card, i) => {
          const at = i + 1;
          const done = card.steps.every((s) => ticks.has(s.id));
          const earlier = cards.slice(0, i).flatMap((c) => c.steps).filter((s) => !ticks.has(s.id)).length;
          return (
            <section key={card.steps[0].id} className={styles.slide} inert={current !== at} aria-label={card.title}>
              <h2>{card.title} {done && <Check size={24} aria-label="done" />}</h2>
              {!done && earlier > 0 && <p className={styles.missing}>Looking ahead: {earlier} earlier {earlier === 1 ? "step is" : "steps are"} not ticked.</p>}
              {card.steps.length > 1 && !card.title.startsWith("Get") && <p className="muted">These can be done at the same time.</p>}
              <div className={graph ? styles.split : undefined}>
                <ul className={styles.list}>
                  {card.steps.map((step) => (
                    <li key={step.id} className={styles.step} data-done={ticks.has(step.id) || undefined}>
                      {step.action?.section && <h3>{step.action.section}</h3>}
                      {check(step.id, ticks.has(step.id), step.text)}
                    </li>
                  ))}
                </ul>
                {graph && (
                  <CardGraph
                    graph={graph}
                    actions={card.actions}
                    ticked={card.steps.filter((s) => ticks.has(s.id)).map((s) => s.id).join(" ")}
                    factor={factor}
                    shown={Math.abs(current - at) <= 1}
                  />
                )}
              </div>
              {at === total - 1 && finished && <p className={styles.finished} role="status">All done. Enjoy your food!</p>}
              <div className={styles.foot}>
                <button type="button" className="button-quiet" onClick={() => go(at - 1)}><ArrowLeft size={18} aria-hidden /> Back</button>
                <button type="button" className="button" disabled={done && at === total - 1} onClick={() => complete(card, at)}>
                  <Check size={18} aria-hidden /> {at === total - 1 ? "Finish" : "Done, next"}
                </button>
              </div>
            </section>
          );
        })}
      </div>
      <p className="muted" role="status">Card {current + 1} of {total}. Swipe to look ahead.</p>
    </div>
  );
}
