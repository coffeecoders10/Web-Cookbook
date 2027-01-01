# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

An open audience: anyone can browse and read, and signed-in cooks add their own.
Readers are often strangers to whoever wrote the recipe, and use it while cooking,
glancing at a phone on the counter. Cooks write recipes at leisure.

## Product Purpose

A shared cookbook people want to open and refer to while cooking. Recipes are built
as graphs: ingredients, the actions done to them, and what comes out. Success is that
people come back to cook from it, finding the next instruction is instant, and
building a recipe needs no graph-editor experience.

## Positioning

The graph is the recipe. The written recipe is generated from it, so the diagram and
the text are two views of the same thing and never disagree.

## Operating Context

Phones in the kitchen first, desktop for writing. Light and dark, following the device.

- **Finding:** mostly looking up a dish by name. Also searching by ingredient,
  narrowing with filters, and a random feed for people with nothing in mind.
- **Cooking:** the written recipe and the diagram are equals, and the reader switches
  between them.
- **Writing:** a form is the primary way to write a recipe: an ingredient basket,
  then step cards grouped into named parts. It becomes the graph as it is filled
  in. The diagram is there for fine-tuning.

## Capabilities and Constraints

- Recipes are text only. No photos, video or uploads of any kind.
- No nutrition or social features.
- Accounts and storage come from the Backbone API (`docs/backend-arch-docs`).
- Next.js App Router, no Tailwind.
- The existing logic (graph model, written text, scaling, search, storage, accounts)
  stays. A redesign replaces presentation.
- A random feed, ingredient search, and amounts inside written steps.
- "Follow recipe" walks a cook through it: an ingredient checklist, then one card
  per stage of work that can be done together. Progress stays in the browser tab
  and is never stored or shared.

## Brand Commitments

- Name: Cookbook.
- It should feel like looking at a real recipe book that helps you cook, while
  staying minimal.
- Illustration is simple drawn SVG made for the product.
- The design before this redesign is retired: its layout, colours and themes are not
  to be reused.

## Evidence on Hand

- One real example recipe, Tiramisu (`lib/graph/example.ts`).
- Ingredient and action libraries (`lib/library/`).
- No photos, testimonials, ratings or usage figures. Do not invent any.

## Product Principles

- The cookbook is the home screen. No dashboard.
- Reading needs no account. Writing does.
- A recipe reads the same to everyone. Following it is optional and private; the
  page is still something to refer to.
- Only a name is required; unfinished graphs save as drafts.
- Written text is never edited by hand and never says what the graph does not.
- Pick things, then say what to do to them. Dragging is optional.
- Readable at the counter comes before decoration.

## Accessibility & Inclusion

Readable at a glance, large touch targets, keyboard usable, reduced motion respected.
