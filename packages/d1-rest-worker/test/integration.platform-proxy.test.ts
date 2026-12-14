import type { D1Database } from "@cloudflare/workers-types";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import { createD1RestApi } from "../src";

// Opt-in: only runs when INTEGRATION=1 (set in CI). Skipped by default so the
// regular `pnpm test` run does not need to spin up workerd.
const runIntegration = process.env.INTEGRATION === "1";
const describeIntegration = runIntegration ? describe : describe.skip;

const app = createD1RestApi({
  apiKey: "test_key",
  corsOrigins: "*",
  resources: {
    posts: {
      tableName: "posts",
      idField: "id",
      selectableFields: ["id", "title"],
      filterableFields: ["id", "title"],
      sortableFields: ["id", "title"],
      searchableFields: ["title"],
    },
    notes: {
      tableName: "notes",
      idField: "note_id",
      selectableFields: [
        "note_id",
        "title",
        "order",
        "meta",
        "status",
        "created",
      ],
      filterableFields: ["note_id", "title", "order", "status"],
      sortableFields: ["note_id", "order"],
      searchableFields: ["title"],
      softDelete: { field: "deleted_at", type: "timestamp" },
      transforms: { json: ["meta"], dates: ["created"] },
      facets: { status: { column: "status" } },
    },
  },
});

describeIntegration("platform-proxy integration", () => {
  // Lazily created in beforeAll so workerd is never started when the suite is
  // skipped (keeps the default `pnpm test` fast and dependency-free).
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;

  beforeAll(async () => {
    proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: "./wrangler.jsonc",
    });
    const db = proxy.env.DB;
    await db.exec("DROP TABLE IF EXISTS posts;");
    await db.exec("CREATE TABLE posts (id INTEGER PRIMARY KEY, title TEXT);");
    await db.exec("INSERT INTO posts (title) VALUES ('Hello');");
    await db.exec("DROP TABLE IF EXISTS notes;");
    await db.exec(
      'CREATE TABLE notes (note_id INTEGER PRIMARY KEY, title TEXT, "order" INTEGER, meta TEXT, status TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP, deleted_at TEXT);',
    );
    await db.exec(
      "INSERT INTO notes (title, \"order\", status) VALUES ('a', 1, 'open'), ('b', 2, 'open'), ('c', 3, 'closed');",
    );
  });

  afterAll(async () => {
    await proxy?.dispose();
  });

  it("serves list endpoint", async () => {
    const url =
      "http://localhost/api/posts?sort=%5B%22id%22%2C%22ASC%22%5D&range=%5B0%2C9%5D&filter=%7B%7D";
    const res = await app.fetch(
      new Request(url, { headers: { Authorization: "Bearer test_key" } }),
      proxy.env,
      proxy.ctx,
    );
    expect(res.status).toBe(200);
    const json: unknown = await res.json();
    expect(Array.isArray(json)).toBe(true);
    expect((json as Array<{ title: string }>)[0]?.title).toBe("Hello");
  });

  const call = (path: string, init?: RequestInit) =>
    app.fetch(
      new Request(`http://localhost${path}`, {
        ...init,
        headers: {
          Authorization: "Bearer test_key",
          "content-type": "application/json",
        },
      }),
      proxy.env,
      proxy.ctx,
    );

  it("updates a custom-idField record with reserved columns and JSON", async () => {
    const res = await call("/api/notes/1", {
      method: "PUT",
      body: JSON.stringify({
        id: 1,
        title: "a2",
        order: 9,
        meta: { tags: ["x", "y"] },
      }),
    });
    expect(res.status).toBe(200);
    const row = (await res.json()) as {
      id: number;
      meta: unknown;
      created: string;
    };
    expect(row.id).toBe(1);
    expect(row.meta).toEqual({ tags: ["x", "y"] });
    // CURRENT_TIMESTAMP is UTC; must come back as the same wall-clock in UTC.
    expect(row.created).toMatch(/Z$/);
  });

  it("creates with a client id and sorts by a reserved-word column", async () => {
    const created = await call("/api/notes", {
      method: "POST",
      body: JSON.stringify({ id: 10, title: "d", order: 0 }),
    });
    expect(created.status).toBe(201);
    const list = await call(
      "/api/notes?sort=%5B%22order%22%2C%22ASC%22%5D&range=%5B0%2C9%5D&filter=%7B%7D",
    );
    const rows = (await list.json()) as Array<{ id: number }>;
    expect(rows[0]?.id).toBe(10);
  });

  it("serves column facets on a soft-delete resource", async () => {
    const res = await call("/api/notes/__facets/status");
    expect(res.status).toBe(200);
  });

  it("bulk updates and returns typed ids on delete", async () => {
    const bulk = await call("/api/notes/__bulkUpdate", {
      method: "POST",
      body: JSON.stringify({ ids: [1, 2], data: { id: 1, status: "done" } }),
    });
    expect(bulk.status).toBe(200);
    const del = await call("/api/notes/2", { method: "DELETE" });
    expect(await del.json()).toEqual({ id: 2 });
  });

  it("rejects filters over D1's parameter limit with 400 instead of 500", async () => {
    const ids = Array.from({ length: 120 }, (_, i) => i + 1);
    const res = await call(
      `/api/notes?range=%5B0%2C9%5D&filter=${encodeURIComponent(JSON.stringify({ id: ids }))}`,
    );
    expect(res.status).toBe(400);
  });
});
