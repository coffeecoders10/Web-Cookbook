# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One person keeping their own recipes. They add recipes at leisure and read them while
cooking, often glancing at a phone on the counter.

## Product Purpose

A private cookbook where recipes are built as graphs: ingredients, the actions done to
them, and what comes out. Success is that building a recipe needs no graph-editor
experience, and finding the next instruction is instant.

## Positioning

The graph is the recipe. Written instructions are generated from it: a minimalist view
for someone who knows it, a detailed view for the first attempt.

## Operating Context

Phones in the kitchen first, desktop for writing. Light and dark, following the device.

## Capabilities and Constraints

- Text only: no images, video, nutrition, or social features.
- Accounts and storage come from the Backbone API (`docs/backend-arch-docs`).
- Next.js App Router, no Tailwind.

## Product Principles

- The cookbook is the home screen. No dashboard.
- Only a name is required; unfinished graphs save as drafts.
- Written text is never edited by hand and never says what the graph does not.
- Pick things, then say what to do to them. Dragging is optional.
- Calm and readable over decorative.

## Accessibility & Inclusion

Readable at a glance, large touch targets, keyboard usable, reduced motion respected.
