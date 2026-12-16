/** Undo and redo over immutable snapshots. */
export type History<T> = { past: T[]; present: T; future: T[]; tag: string };

export type Move<T> =
  /** Edits sharing a `tag` (typing in one field) undo as one. */
  | { type: "change"; change: (present: T) => T; tag?: string }
  | { type: "undo" }
  | { type: "redo" };

export const startHistory = <T>(present: T): History<T> => ({ past: [], present, future: [], tag: "" });

export function history<T>(state: History<T>, move: Move<T>): History<T> {
  if (move.type === "undo") {
    const previous = state.past.at(-1);
    return previous === undefined ? state
      : { past: state.past.slice(0, -1), present: previous, future: [state.present, ...state.future], tag: "" };
  }
  if (move.type === "redo") {
    const [next, ...rest] = state.future;
    return next === undefined ? state
      : { past: [...state.past, state.present], present: next, future: rest, tag: "" };
  }
  const present = move.change(state.present);
  if (present === state.present) return state;
  const merge = Boolean(move.tag) && move.tag === state.tag;
  return {
    past: merge ? state.past : [...state.past.slice(-99), state.present],
    present,
    future: [],
    tag: move.tag ?? "",
  };
}
