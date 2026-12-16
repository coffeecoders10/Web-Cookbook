"use client";

import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import {
  Background, Controls, MarkerType, ReactFlow, ReactFlowProvider, useNodesInitialized, useReactFlow,
  type Edge as FlowEdge, type OnNodesChange,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { NODE_SIZE, type Positions } from "@/lib/graph/layout";
import { formatAmount, measure, type Problem } from "@/lib/graph/measure";
import { indexGraph } from "@/lib/graph/traverse";
import type { Graph, GraphNode } from "@/lib/graph/types";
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
  const { graph, positions, selected = NONE, edgeId = null, problems = NO_PROBLEMS, factor = 1, fitKey, onSelect, onSelectEdge, onClear, onMove, onConnect } = props;
  const readOnly = !onSelect;
  const [drag, setDrag] = useState<Positions>({});
  const [sizes, setSizes] = useState<Record<string, { width: number; height: number }>>({});
  const { fitView } = useReactFlow();
  const ready = useNodesInitialized();

  useEffect(() => {
    if (ready) fitView({ padding: 0.15, maxZoom: 1, minZoom: 0.35, duration: 200 });
  }, [ready, fitKey, fitView]);

  const { cards, edges } = useMemo(() => {
    const index = indexGraph(graph);
    const { uses } = measure(graph, index);
    const amount = (a: number, unit: string) => formatAmount(unit === "%" || unit === "part" ? a : a * factor, unit);
    const describe = (node: GraphNode): Omit<CardNode["data"], "error" | "readOnly"> => {
      if (node.kind === "ingredient") {
        const q = node.quantity;
        const detail = [q.amount === null ? "" : amount(q.amount, q.unit), q.qualifier].filter(Boolean).join(", ");
        return { kind: "ingredient", title: node.name, detail, final: false };
      }
      if (node.kind === "action") {
        const def = actionDef(node.action);
        const detail = def.params.flatMap((p) => (node.params[p.id] ? paramValue(p.id, node.params[p.id]) : [])).join(", ");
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
  }, [graph, factor, edgeId, readOnly]);

  const nodes = useMemo(
    () => cards.map(({ node, data }): CardNode => ({
      id: node.id,
      type: "card",
      position: drag[node.id] ?? positions[node.id] ?? { x: 0, y: 0 },
      ...NODE_SIZE[node.kind],
      measured: sizes[node.id],
      selected: selected.includes(node.id),
      ariaLabel: `${data.title}${data.detail ? `, ${data.detail}` : ""}`,
      data: { ...data, readOnly, error: problems.find((p) => p.level === "error" && p.nodeId === node.id)?.message ?? "" },
    })),
    [cards, positions, drag, sizes, selected, problems, readOnly],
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
    if (id && onSelect && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      onSelect(id);
    }
  };

  return (
    <div className={styles.canvas} onKeyDown={onKeyDown}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onNodeClick={(_, node) => onSelect?.(node.id)}
        onEdgeClick={(_, edge) => onSelectEdge?.(edge.id)}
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
        minZoom={0.2}
        maxZoom={1.6}
        proOptions={{ hideAttribution: false }}
      >
        <Background gap={22} size={1.5} />
        <Controls showInteractive={false} position="top-right" />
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
