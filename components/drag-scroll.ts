import type { PointerEvent } from "react";

/**
 * Drag a scrolling panel with the mouse, as if picking the drawing up. Touch is
 * left alone: a finger already scrolls it. Whatever the panel cannot take
 * vertically moves the page.
 */
export function dragScroll(e: PointerEvent<HTMLElement>) {
  const panel = e.currentTarget;
  const target = e.target as Element;
  // Buttons stay buttons, and a zoomed diagram pans itself.
  if (e.pointerType !== "mouse" || e.button !== 0 || target.closest("button, .react-flow__pane.draggable")) return;
  e.preventDefault();
  panel.setPointerCapture(e.pointerId);
  panel.dataset.dragging = "";

  let { clientX: x, clientY: y } = e;
  const move = (next: globalThis.PointerEvent) => {
    const before = panel.scrollTop;
    panel.scrollLeft -= next.clientX - x;
    panel.scrollTop -= next.clientY - y;
    const rest = y - next.clientY - (panel.scrollTop - before);
    if (rest) window.scrollBy(0, rest);
    x = next.clientX;
    y = next.clientY;
  };
  const stop = () => {
    delete panel.dataset.dragging;
    panel.removeEventListener("pointermove", move);
    panel.removeEventListener("lostpointercapture", stop);
  };
  panel.addEventListener("pointermove", move);
  panel.addEventListener("lostpointercapture", stop);
}
