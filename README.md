# Cookbook

A personal, text-only cookbook. Every recipe reads two ways, **Quick** (default) and
**Detailed**, from the same data, and scales to any number of servings.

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
app/          routes: (auth) sign in and sign up, (cookbook) index, recipe, editor
components/   UI; client components only where there is interaction
lib/actions/  server actions (each authenticates and validates for itself)
lib/auth/     signed, httpOnly session cookie
lib/backbone/ the only code that talks to Backbone
lib/recipes/  types, quantity parsing and scaling, search, persistence
proxy.ts      redirects visitors without a session cookie
```

- **Accounts** use Backbone `/auth`. Backbone issues no session, so the app signs its own.
- **Storage** is one document per user in `db_query_dynamic`, keyed by `user_id`:
  `{ "version": 1, "recipes": [...] }`. The id only ever comes from the verified session.
- **Quantities** are stored per single serving and multiplied for display.

## Limits

- Backbone has no locking. Writes are queued per user inside one server instance, and a
  stale edit is rejected, but several instances could still overwrite each other.
- Every read loads the user's whole cookbook. That is fine for hundreds of recipes.
- Login throttling is in memory, so it is per instance and resets on restart.
- No password reset: `sop-password-reset.md` requires verifying the user out of band
  first, and this app has no email or SMS channel.
