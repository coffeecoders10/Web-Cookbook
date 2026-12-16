"use client";

import { memo } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import styles from "./graph.module.css";

export type CardData = {
  kind: "ingredient" | "action" | "prep";
  title: string;
  detail: string;
  final: boolean;
  error: string;
  readOnly: boolean;
};

export type CardNode = Node<CardData, "card">;

/** Shape says what a thing is: a pill goes in, a solid block is done to it, a bowl comes out, a plate is served. */
export const Card = memo(function Card({ data, selected }: NodeProps<CardNode>) {
  const { kind, final, readOnly } = data;
  const shape = final ? styles.plate : styles[kind];
  return (
    <div className={`${styles.card} ${shape}`} data-selected={selected || undefined}>
      {kind !== "ingredient" && (
        <Handle type="target" position={Position.Top} isConnectable={!readOnly && kind === "action"} className={kind === "prep" ? styles.hidden : styles.handle} />
      )}
      <span className={styles.title}>{data.title}</span>
      {data.detail && <span className={styles.detail}>{data.detail}</span>}
      {data.error && <span className={styles.flag} role="img" aria-label={data.error} title={data.error}>!</span>}
      <Handle type="source" position={Position.Bottom} isConnectable={!readOnly && kind !== "action"} className={kind === "action" ? styles.hidden : styles.handle} />
    </div>
  );
});
