# Design

**Enamelware.** Cool white with cobalt, like enamel cookware by day; navy iron by night.
The home screen is the index at the back of a cookbook: A to Z, letters in the margin.

## Color (tokens in `app/globals.css`, each a `light-dark()` pair)

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--paper` | `#fbfcfe` | `#131828` | page |
| `--raised` | `#ffffff` | `#1b2134` | fields, menus, dialog |
| `--wash` | `#eef1f9` | `#20273d` | hover, grouped controls |
| `--ink` / `--ink-soft` | `#151b2d` / `#4f5872` | `#e6e9f3` / `#a9b1c9` | text |
| `--cobalt` | `#1d3da8` | `#a3b6ff` | actions, step numbers, index letters |
| `--caution` | `#8a5300` | `#f2c14e` | unfinished-work checks |
| `--mark` | `#d98e04` | `#ffc94a` | selection outline on the canvas |
| `--danger` | `#a4251c` | `#ff9e93` | delete, errors |

## Type

- **Young Serif:** recipe names, headings, step numbers.
- **Atkinson Hyperlegible Next:** everything read at a glance. Steps are 1.31rem.

## Graph nodes

Shape and fill say what a thing is, so colour is never the only cue.

| Node | Shape | Reads as |
| --- | --- | --- |
| Ingredient | white pill | something that goes in |
| Action | solid cobalt block, serif verb | something done |
| Preparation | bowl: flat thick rim, round belly | what comes out |
| Finished dish | plate with a double blue rim | the dish |

The graph runs top to bottom, ingredients to plate.

## Layout and components

- No cards. Space and hairlines separate; a 2px ink rule marks where reading starts.
- Builder: library, canvas, details or written recipe. Below 62rem the canvas fills the
  screen and panels rise from the bottom.
- Ingredients are two columns: quantity (right aligned, bold), then name.
- Touch targets are at least 44px, except canvas zoom controls and connection dots
  (dots carry a larger invisible hit area).
- Radix primitives for menus, tabs, toggles, popovers and dialogs.
- Motion is limited to 150ms hover colour changes and the canvas easing into view.
