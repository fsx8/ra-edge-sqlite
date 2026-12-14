import { bindings, defineConfig } from "cf/config";

// Plain worker entrypoint, no Vite build in this package. Wrangler stays
// installed only as `cf deploy`'s build delegate; this file is the config
// source of truth. No `accountId` is set (add one if you use several accounts).
export default defineConfig({
  worker: {
    name: "d1-rest-worker-template",
    compatibilityDate: "2026-11-19",
    entrypoint: "src/index.ts",
    env: {
      DB: bindings.d1({
        // Replace with your real D1 database id from `cf d1 create`.
        id: "REPLACE_ME",
      }),
      CORS_ORIGINS: bindings.text("*"),
      RESOURCE_CONFIG: bindings.text("{}"),

      // Required Worker secret. Locally the value comes from `.env` (see
      // `.env.example`); in production upload it with
      // `cf deploy --secrets-file .env` or `cf workers secrets update API_KEY`.
      // Without this declaration the dev Worker gets no plain env vars. Keep in
      // sync with the worker Env type and `.env.example`.
      API_KEY: bindings.secret(),
    },
  },
});
