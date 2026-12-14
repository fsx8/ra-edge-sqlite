# Deployment Options

## Option A: CLI scaffolding (recommended)

```bash
npx create-d1-rest-worker
```

Then (inside the generated project):

```bash
pnpm install
pnpm run deploy   # cf deploy --secrets-file .env (uploads API_KEY)
```

Use `npx create-d1-rest-worker --wrangler` if you prefer a `wrangler.jsonc`
project; in that case set the secret with `pnpm exec wrangler secret put API_KEY`.

## Option B: GitHub/Cloudflare template

Use `templates/worker-template` as a starting point. Configure:

- `DB` (D1 binding)
- `API_KEY` (Bearer token, a Worker secret: `.env` locally, `cf deploy --secrets-file .env` or `cf workers secrets update API_KEY` in production)
- `CORS_ORIGINS`
- `RESOURCE_CONFIG` JSON
- Optional: add an `API_RATE_LIMITER: bindings.rateLimit({ ... })` binding in `cloudflare.config.ts` (or a `ratelimits` entry in `wrangler.jsonc`) to enable rate limiting

## Option C: Manual Worker setup

```ts
import { createD1RestApi } from "d1-rest-worker";

export default {
  fetch(request, env, ctx) {
    return createD1RestApi({
      apiKey: env.API_KEY,
      corsOrigins: ["https://admin.example.com"],
      resources: {
        posts: {
          tableName: "posts",
          idField: "id",
          selectableFields: ["id", "title"],
          filterableFields: ["id", "title"],
          sortableFields: ["id", "title"],
          searchableFields: ["title"],
        },
      },
    }).fetch(request, env, ctx);
  },
};
```
