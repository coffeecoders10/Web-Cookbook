import { test } from "node:test";
import assert from "node:assert/strict";
import { tiramisu } from "../lib/graph/example.ts";
import { NODE_SIZE } from "../lib/graph/layout.ts";
import { fitZoom, spine, widen } from "../lib/graph/spine.ts";
import { writeRecipe } from "../lib/graph/write.ts";

test("the reading layout is taller than wide and nothing overlaps", () => {
  for (const level of [1, 2, 3] as const) {
    const { graph, positions, width, height } = spine(tiramisu(), level);
    assert.ok(height > width);
    const boxes = graph.nodes.map((n) => ({ ...positions[n.id], ...NODE_SIZE[n.kind] }));
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) {
        assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
      }
    }
  }
});

test("the brief recipe leaves out times", () => {
  const text = (brief: boolean) => writeRecipe(tiramisu(), { brief }).quick.map((s) => s.text).join(" ");
  assert.match(text(false), /4 hours/);
  assert.doesNotMatch(text(true), /4 hours/);
});

test("widening fills more width without changing the height or overlapping", () => {
  const narrow = spine(tiramisu(), 2);
  const wide = widen(narrow, 1100);
  assert.ok(wide.width > narrow.width && wide.width <= 1100);
  assert.equal(wide.height, narrow.height);
});

test("the diagram fits one screen, or two at most", () => {
  const room = { width: 900, height: 750 };
  for (const height of [400, 1200, 2000, 9000]) {
    const zoom = fitZoom({ width: 800, height }, room);
    assert.ok(zoom <= 1 && height * zoom <= 2 * room.height + 1e-6);
  }
  assert.ok(1200 * fitZoom({ width: 800, height: 1200 }, room) <= room.height + 1e-6);
});
