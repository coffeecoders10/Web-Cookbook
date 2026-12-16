# Cookbook

A personal cookbook where **the graph is the recipe**. Ingredients go into actions,
actions make preparations, and preparations lead to the dish. The written recipe,
**Quick** or **Detailed**, is generated from that graph and scales to any number of
servings.

## Setup

```bash
npm install
cp .env.example .env.local   # then fill it in
npm run dev
```

| Variable | Purpose |
| --- | --- |
| `BACKBONE_URL` | Backbone base URL (see [docs/backend-arch-docs](docs/backend-arch-docs/README.md)) |
| `BACKBONE_DB_QUERY_API_KEY` | Key for the db routes. Server only. |
| `BACKBONE_DYNAMIC_TABLE` | `db_query_dynamic` table holding one cookbook per user, default `user_recipe` |
| `SESSION_SECRET` | 32+ random characters that sign session cookies |

`npm test`, `npm run lint` and `npm run build` check the project.

## How it fits together

```
app/                 routes: (auth), cookbook index, reader, builder
components/builder/  the graph editor: library, inspector, toolbar
components/graph/    React Flow canvas (the only place that knows about it)
lib/graph/           the model and logic, pure TypeScript
  types, ops           the recipe graph and every change to it
  traverse             dependencies and cooking order
  measure              units, ratios, splitting, scaling
  validate             structural checks
  write                graph to written recipe
  layout               node positions (presentation only)
lib/library/         ingredient and action libraries (data)
lib/recipes/         stored shape, parsing, search, persistence
lib/actions/         server actions (each authenticates and validates for itself)
lib/auth/            signed, httpOnly session cookie
lib/backbone/        the only code that talks to Backbone
proxy.ts             redirects visitors without a session cookie
```

- **Accounts** use Backbone `/auth`. Backbone issues no session, so the app signs its own.
- **Storage** is one document per user in `db_query_dynamic`, keyed by `user_id`:
  `{ "version": 2, "recipes": [...] }`. Each recipe holds a `graph` and, separately,
  node `positions`. The id only ever comes from the verified session.
- **Older text recipes** stay as stored and readable. "Rebuild it as a graph" carries the
  ingredients over; the original ingredients and steps are kept beside the new graph.

## Extending

- **An ingredient:** add a name to its category in `lib/library/ingredients.ts`
  (`Name|alias`, `~` for liquids).
- **An action:** add a row in `lib/library/actions.ts`: wording pattern, name of the
  result, optional parameters. Nothing else changes.

## Limits

- Validation checks structure only. It cannot know whether a dish tastes good or is safe.
- Weight and volume are never converted into each other; ratios must match the measured kind.
- Backbone has no locking. Writes are queued per user inside one server instance, and a
  stale edit is rejected, but several instances could still overwrite each other.
- Every read loads the user's whole cookbook. That is fine for hundreds of recipes.
- Login throttling is in memory, so it is per instance and resets on restart.
- No password reset: `sop-password-reset.md` requires verifying the user out of band
  first, and this app has no email or SMS channel.
