"use client";

import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import {
  Background, Controls, MarkerType, Panel, ReactFlow, ReactFlowProvider, useNodesInitialized, useReactFlow,
  type Edge as FlowEdge, type OnNodesChange,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { autoLayout, NODE_SIZE, type Positions } from "@/lib/graph/layout";
import { formatAmount, measure, type Problem } from "@/lib/graph/measure";
import { indexGraph, simplify } from "@/lib/graph/traverse";
import type { Graph, GraphNode } from "@/lib/graph/types";
import type { Level, Spine } from "@/lib/graph/spine";
import { paramValue, prepName } from "@/lib/graph/write";
import { actionDef } from "@/lib/library/actions";
import { Card, type CardNode } from "./nodes";
import styles from "./graph.module.css";

const nodeTypes = { card: Card };

export type CanvasProps = {
  graph: Graph;
  positions: Positions;
  selected?: string[];
  edgeId?: string | null;
  problems?: Problem[];
  /** Scales the amounts written on nodes. */
  factor?: number;
  /** Shown large within a scrolling page: the wheel scrolls the page, and nodes may grow. */
  inPage?: boolean;
  /** The reading layout and how much to show. It replaces `positions` and the Simplify button. */
  reading?: Spine & { level: Level };
  /** Draw just these nodes, as a still picture placed by `positions`. */
  only?: Positions;
  /** Nodes to grey out, along with the lines into a greyed action. */
  faded?: string[];
  /** Refit the view when this changes. */
  fitKey?: string | number;
  onSelect?: (id: string) => void;
  onSelectEdge?: (id: string | null) => void;
  onClear?: () => void;
  onMove?: (positions: Positions) => void;
  onConnect?: (from: string, to: string) => void;
};

const NONE: string[] = [];
const NO_PROBLEMS: Problem[] = [];

function Flow(props: CanvasProps) {
  const { graph, positions, selected = NONE, edgeId = null, problems = NO_PROBLEMS, factor = 1, fitKey, inPage = false, reading, only, faded = NONE, onSelect, onSelectEdge, onClear, onMove, onConnect } = props;
  // Simplified: only what goes in and what is done, without the in-between results. A view only.
  const [simple, setSimple] = useState(false);
  const readOnly = !onSelect || simple;
  const level = reading?.level ?? 2;
  // A still picture: a swipe over it moves the page, not the diagram.
  const still = reading !== undefined || only !== undefined;
  // Zoomed in, the reading view can be dragged around; fitted, a drag scrolls the page instead.
  const [zoomed, setZoomed] = useState(false);
  // What the centre button returns to: the same fit the view opens with.
  const fit = useMemo(
    () => (only ? { padding: 0.02, maxZoom: 1, minZoom: 0.2 }
      : inPage ? { padding: 0.01, maxZoom: 1.6, minZoom: 0.2 } : { padding: 0.15, maxZoom: 1, minZoom: 0.35 }),
    [inPage, only],
  );
  const [drag, setDrag] = useState<Positions>({});
  const [sizes, setSizes] = useState<Record<string, { width: number; height: number }>>({});
  const { fitView } = useReactFlow();
  const ready = useNodesInitialized();

  useEffect(() => {
    if (ready) fitView({ ...fit, duration: 200 });
  }, [ready, fitKey, simple, level, fit, fitView]);

  const full = useMemo(() => {
    const index = indexGraph(graph);
    const { uses } = measure(graph, index);
    const amount = (a: number, unit: string) => formatAmount(unit === "%" || unit === "part" ? a : a * factor, unit);
    const describe = (node: GraphNode): Omit<CardNode["data"], "error" | "readOnly"> => {
      if (node.kind === "ingredient") {
        const q = node.quantity;
        const detail = [q.amount === null ? "" : amount(q.amount, q.unit), q.qualifier, level === 3 ? node.prep : ""].filter(Boolean).join(", ");
        return { kind: "ingredient", title: node.name, detail, final: false };
      }
      if (node.kind === "action") {
        const def = actionDef(node.action);
        const params = def.params.flatMap((p) => (node.params[p.id] ? paramValue(p.id, node.params[p.id]) : []));
        const detail = (level === 1 ? [] : [...params, level === 3 ? node.note : ""]).filter(Boolean).join(", ");
        return { kind: "action", title: def.name, detail, final: false };
      }
      const final = node.final;
      return { kind: "prep", title: prepName(index, node), detail: final ? "Finished dish" : "", final };
    };
    return {
      cards: graph.nodes.map((node) => ({ node, data: describe(node) })),
      edges: graph.edges.map((e): FlowEdge => {
        const use = uses.get(e.id);
        const label = [
          e.part ? `${e.part} part${e.part > 1 ? "s" : ""}` : "",
          use?.portion && (use.split || use.derived) ? amount(use.portion.amount, use.portion.unit) : "",
        ].filter(Boolean).join(", ");
        return {
          id: e.id, source: e.from, target: e.to, label: label || undefined,
          selected: e.id === edgeId,
          focusable: !readOnly,
          markerEnd: index.byId.get(e.to)?.kind === "action" ? { type: MarkerType.ArrowClosed, width: 16, height: 16 } : undefined,
        };
      }),
    };
  }, [graph, factor, edgeId, readOnly, level]);

  const { cards, edges, places } = useMemo(() => {
    if (reading) {
      const ids = new Set(reading.graph.nodes.map((n) => n.id));
      const labels = new Map(full.edges.map((e) => [e.id, e.label]));
      return {
        cards: full.cards
          .filter((c) => ids.has(c.node.id))
          .map((c) => ({ ...c, data: { ...c.data, side: reading.sides[c.node.id] } })),
        edges: reading.graph.edges.map((e): FlowEdge => {
          const side = reading.sides[e.from];
          // Into the side of the action it stands beside; anything else comes in from above.
          const beside = side && reading.positions[e.to] && (side === "left") === (reading.positions[e.from].x < reading.positions[e.to].x);
          return {
            id: e.id, source: e.from, target: e.to, focusable: false,
            sourceHandle: beside ? "side" : undefined, targetHandle: beside ? side : undefined,
            label: level === 1 ? undefined : labels.get(e.id),
            markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 },
          };
        }),
        places: reading.positions,
      };
    }
    if (only) {
      const grey = new Set(faded);
      return {
        cards: full.cards.filter((c) => only[c.node.id]),
        edges: full.edges
          .filter((e) => only[e.source] && only[e.target])
          .map((e) => ({ ...e, className: grey.has(e.source) && grey.has(e.target) ? styles.faded : undefined })),
        places: only,
      };
    }
    if (!simple) return { ...full, places: positions };
    const shown = simplify(graph);
    const ids = new Set(shown.nodes.map((n) => n.id));
    const arrow = { type: MarkerType.ArrowClosed, width: 16, height: 16 };
    return {
      cards: full.cards.filter((c) => ids.has(c.node.id)),
      edges: shown.edges.map((e): FlowEdge => ({ id: e.id, source: e.from, target: e.to, focusable: false, markerEnd: arrow })),
      places: autoLayout(shown),
    };
  }, [simple, full, graph, positions, reading, level, only, faded]);

  const nodes = useMemo(
    () => cards.map(({ node, data }): CardNode => ({
      id: node.id,
      type: "card",
      className: faded.includes(node.id) ? styles.faded : undefined,
      position: drag[node.id] ?? places[node.id] ?? { x: 0, y: 0 },
      ...NODE_SIZE[node.kind],
      measured: sizes[node.id],
      selected: selected.includes(node.id),
      ariaLabel: `${data.title}${data.detail ? `, ${data.detail}` : ""}`,
      data: { ...data, readOnly, error: problems.find((p) => p.level === "error" && p.nodeId === node.id)?.message ?? "" },
    })),
    [cards, places, drag, sizes, selected, problems, readOnly, faded],
  );

  const onNodesChange: OnNodesChange<CardNode> = (changes) => {
    for (const change of changes) {
      if (change.type === "dimensions" && change.dimensions) {
        const size = change.dimensions;
        setSizes((s) => ({ ...s, [change.id]: size }));
      }
      if (change.type === "position" && change.position) {
        const point = change.position;
        setDrag((d) => ({ ...d, [change.id]: point }));
      }
    }
  };

  // Keyboard: Enter or Space on a focused node picks it, as a tap would.
  const onKeyDown = (e: KeyboardEvent) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>(".react-flow__node")?.dataset.id;
    if (id && !readOnly && onSelect && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      onSelect(id);
    }
  };

  return (
    <div className={`${styles.canvas} ${still && !zoomed ? styles.reading : ""}`} onKeyDown={onKeyDown}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onNodeClick={(_, node) => !readOnly && onSelect?.(node.id)}
        onEdgeClick={(_, edge) => !readOnly && onSelectEdge?.(edge.id)}
        onPaneClick={() => onClear?.()}
        onNodeDragStop={(_, __, moved) => {
          onMove?.(Object.fromEntries(moved.map((n) => [n.id, { x: Math.round(n.position.x), y: Math.round(n.position.y) }])));
          setDrag({});
        }}
        onConnect={(c) => onConnect?.(c.source, c.target)}
        nodesDraggable={!readOnly}
        nodesConnectable={!readOnly}
        nodesFocusable={!readOnly}
        nodeDragThreshold={6}
        connectionRadius={36}
        deleteKeyCode={null}
        selectionKeyCode={null}
        multiSelectionKeyCode={null}
        zoomOnScroll={!inPage}
        // In the reading view a drag or swipe scrolls the panel instead of moving the diagram.
        panOnDrag={!still || zoomed}
        zoomOnPinch={!still}
        zoomOnDoubleClick={!still}
        preventScrolling={!inPage}
        minZoom={0.2}
        maxZoom={1.6}
        proOptions={{ hideAttribution: false }}
      >
        <Background gap={22} size={1.5} />
        {!only && <Controls
          showInteractive={false}
          position="top-right"
          fitViewOptions={{ ...fit, duration: 200 }}
          onZoomIn={() => setZoomed(true)}
          onFitView={() => setZoomed(false)}
        />}
        {!still && <Panel position="top-left">
          <button type="button" className={styles.simplify} aria-pressed={simple} onClick={() => { setSimple(!simple); onClear?.(); }}>
            {simple ? "Show everything" : "Simplify"}
          </button>
        </Panel>}
      </ReactFlow>
    </div>
  );
}

export default function Canvas(props: CanvasProps) {
  return (
    <ReactFlowProvider>
      <Flow {...props} />
    </ReactFlowProvider>
  );
}
