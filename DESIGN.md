---
name: Cookbook
description: Stoneware. A calm, soft place to cook from.
colors:
  ground: "#cdbfae"
  ground-night: "#1a1512"
  surface: "#efe9e0"
  surface-night: "#29221d"
  inset: "#e3dacd"
  ink: "#2e2620"
  ink-soft: "#63564b"
  line: "#d5c9b9"
  brown-glaze: "#7a4a2b"
  brown-glaze-night: "#d99a70"
  sage: "#7d9184"
typography:
  display:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "3.5rem"
    fontWeight: 650
    lineHeight: 1.1
  body:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "1.125rem"
    lineHeight: 1.5
  step:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "1.3125rem"
    lineHeight: 1.45
rounded:
  field: "14px"
  surface: "24px"
  pill: "999px"
components:
  button-primary:
    backgroundColor: "{colors.brown-glaze}"
    textColor: "{colors.surface}"
    rounded: "{rounded.pill}"
    height: "2.75rem"
  surface:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.surface}"
---

# Design System: Cookbook

## Overview

**Creative North Star: "Stoneware"**

Handmade ceramics on a kitchen table: a clay ground, oat-glazed surfaces that hold
everything read, brown and grey-sage glazes, and soft rounded shapes. Minimal and warm.

## Colors

Tokens are `light-dark()` pairs in `app/globals.css`; the theme follows the device.

- **Ground** clay with ink text; **surface** oat for reading and controls.
- **Brown glaze**: primary actions, the chosen tab, step numbers, headings.
- **Sage**: the short stroke under panel titles, chosen chips.
- **Tag glazes** (`[data-tone]`): muted terracotta, sage, ochre, sand, moss and blush,
  one per tag, always with dark ink.

## Typography

Bricolage Grotesque for titles, step numbers and node verbs. Figtree for everything
read. Steps are 1.31rem; quantities are bold with tabular figures.

## Layout

- Home: search pill, filter pills, then recipes A to Z in a responsive grid.
- Recipe: view pills above one large surface; ingredients sit beside the method
  when the container is 44rem or wider. No ruled lines: spacing separates rows.
- Side by side (64rem and up) takes the full width: written column, then diagram.
- Phones: navigation takes its own row; "New recipe" floats on the index.

## Elevation & Depth

One soft warm shadow lifts surfaces off the ground. A recipe rises 6px on hover or focus.

## Shapes

Surfaces 24px, fields 14px, buttons, filters and segmented controls are pills.

## Components

- **Pills** (`.tab`, `.segmented`): filters, view switch, detail level.
- **Recipe tile** (`components/recipe-card.tsx`): name, drawing, ingredients, tags.
- **Drawings** (`components/card-art.tsx`): flat SVG on an uneven dab of tag glaze.
- **Graph nodes**: ingredient is a light tile, action a brown pill, preparation a sage
  block with a rounded base, finished dish an ochre pill with a rim.

## Do's and Don'ts

### Do:
- **Do** put anything that is read at length on a surface.
- **Do** keep touch targets at 2.75rem or more.
- **Do** keep the reading diagram at 0.7 zoom or larger and let it scroll.

### Don't:
- **Don't** use ruled lines, red head rules or tab-shaped dividers.
- **Don't** add tick-offs or progress to the reading page; they belong to "Follow recipe".
- **Don't** add photos or uploads.
