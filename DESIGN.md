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
| `--danger` | `#a4251c` | `#ff9e93` | delete, errors |

## Type

- **Young Serif:** recipe names, headings, step numbers.
- **Atkinson Hyperlegible Next:** everything read at a glance. Steps are 1.31rem.

## Layout and components

- No cards. Space and hairlines separate; a 2px ink rule marks where reading starts.
- Ingredients are two columns: quantity (right aligned, bold), then name.
- Recipe page: one column on phones; sticky ingredients beside steps from 52rem.
- Touch targets are at least 44px. Radius 6px. One accent.
- Radix primitives for the menu, view toggle and delete dialog.
- Motion is limited to 150ms hover colour changes.
