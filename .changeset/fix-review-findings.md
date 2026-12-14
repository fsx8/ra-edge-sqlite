---
"core-rest-worker": patch
"d1-rest-worker": patch
"turso-rest-worker": patch
"ra-cloudflare-d1": patch
"ra-turso": patch
"create-d1-rest-worker": minor
"create-turso-rest-worker": minor
---

Fix bugs found in a codebase review:

- core: column facets on soft-delete resources no longer emit `WHERE WHERE`; `jsonEach` facet counts are distinct rows; custom `idField` resources can be created/updated through react-admin (`id` key is mapped/ignored); object/array values (e.g. `transforms.json` columns) are serialized on write; non-primitive filter values return 400; `q`/`_includeDeleted` inside `$or`/`$and` return 400; `_includeDeleted: "false"` is honoured; bulk update/delete map constraint violations to 409 and no longer leak driver errors; unexpected errors are logged; rate limiting is keyed on the client IP instead of the unauthenticated bearer token; resource and facet lookups ignore `Object.prototype` keys; bearer scheme is case-insensitive; SQLite `CURRENT_TIMESTAMP` values are parsed as UTC.
- turso: rows are read by position, so a column named `length` is no longer clobbered.
- d1: `executeMany([])` returns `[]` instead of throwing.
- ra-cloudflare-d1: `getMany` is chunked (D1's 100 bound-parameter limit / page cap); dates parsed as UTC; `ra-turso` re-exports the facet types.
- create-\*: scaffolded `src/index.ts`, `wrangler.jsonc`, `.gitignore` and README were corrupted by the formatter and are restored; `.env` is now actually git-ignored; dependency range fixed to `^1.2.0`; secrets are no longer HTML-escaped; empty API keys are rejected; D1 auto-discovery skips internal `_cf_*` tables.

Also:

- core: all SQL identifiers (table, id, columns, soft-delete field) are now double-quoted, so reserved-word column names (`order`, `group`, …) work; `DELETE` returns the id with its stored type; `GET /__schema` only lists selectable columns; `q` without `searchableFields` returns 400 instead of silently matching everything.
- d1: statements over D1's 100 bound-parameter limit return a 400 `VALIDATION_ERROR` instead of a 500.
- create-\*: the scaffolds now generate a `cf` project (`cloudflare.config.ts`, `cf dev` / `cf deploy --secrets-file .env`) by default. Pass `--wrangler` to keep generating a `wrangler.jsonc` project.
