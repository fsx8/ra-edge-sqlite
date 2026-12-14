import type { RestWorkerConfig } from "rest-worker-types";
import { describe, expect, it } from "vitest";
import { createRestApp } from "../src/app";
import type { DbStatement, RestWorkerDb } from "../src/db";
import { buildWhereClause } from "../src/sql/builder";
import { buildFacetQuery } from "../src/sql/facets";

interface Captured {
  sql: string;
  params: unknown[];
}

function capturingDb(captured: Captured[], row?: Record<string, unknown>) {
  const db: RestWorkerDb = {
    execute: (sql, params) => {
      captured.push({ sql, params });
      return Promise.resolve({ rows: row ? [row] : [], changes: 1 });
    },
    executeMany: (statements: DbStatement[]) => {
      statements.forEach((s) => captured.push(s));
      return Promise.resolve(statements.map(() => ({ rows: [], changes: 1 })));
    },
  };
  return db;
}

const config: RestWorkerConfig = {
  corsOrigins: "*",
  requireApiKey: false,
  resources: {
    posts: {
      tableName: "posts",
      idField: "post_id",
      selectableFields: ["post_id", "title", "meta"],
      filterableFields: ["post_id", "title"],
      sortableFields: ["post_id"],
      searchableFields: ["title"],
      transforms: { json: ["meta"] },
    },
  },
};

function app(captured: Captured[], row?: Record<string, unknown>) {
  return createRestApp(config, { adapter: () => capturingDb(captured, row) });
}

const json = (body: unknown, method = "PUT") => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

describe("custom idField round-trip", () => {
  it("update tolerates the `id` key react-admin sends", async () => {
    const captured: Captured[] = [];
    const res = await app(captured, { id: 1, title: "x", meta: null }).request(
      "/api/posts/1",
      json({ id: 1, title: "x" }),
    );
    expect(res.status).toBe(200);
    expect(captured[0]?.sql).toContain('SET "title" = ?');
    expect(captured[0]?.sql).not.toContain('"id" = ?');
  });

  it("updateMany tolerates the `id` key", async () => {
    const captured: Captured[] = [];
    const res = await app(captured).request(
      "/api/posts/__bulkUpdate",
      json({ ids: [1, 2], data: { id: 1, title: "y" } }, "POST"),
    );
    expect(res.status).toBe(200);
  });

  it("create maps `id` to the real id column", async () => {
    const captured: Captured[] = [];
    const res = await app(captured, { id: 7, title: "t", meta: null }).request(
      "/api/posts",
      json({ id: 7, title: "t" }, "POST"),
    );
    expect(res.status).toBe(201);
    expect(captured[0]?.sql).toContain('("post_id", "title")');
  });
});

describe("JSON column writes", () => {
  it("serializes objects and arrays before binding", async () => {
    const captured: Captured[] = [];
    await app(captured, { id: 1, title: "x", meta: null }).request(
      "/api/posts/1",
      json({ meta: { a: [1, 2] } }),
    );
    expect(captured[0]?.params[0]).toBe('{"a":[1,2]}');
  });
});

describe("bulk routes error mapping", () => {
  it("maps constraint violations to 409 without 500 leakage", async () => {
    const db: RestWorkerDb = {
      execute: () => Promise.resolve({ rows: [], changes: 0 }),
      executeMany: () =>
        Promise.reject(new Error("UNIQUE constraint failed: posts.title")),
    };
    const a = createRestApp(config, { adapter: () => db });
    const res = await a.request(
      "/api/posts/__bulkUpdate",
      json({ ids: [1], data: { title: "dup" } }, "POST"),
    );
    expect(res.status).toBe(409);
  });

  it("hides unexpected driver errors", async () => {
    const db: RestWorkerDb = {
      execute: () => Promise.resolve({ rows: [], changes: 0 }),
      executeMany: () => Promise.reject(new Error("secret internals")),
    };
    const a = createRestApp(config, { adapter: () => db });
    const res = await a.request(
      "/api/posts/__bulkDelete",
      json({ ids: [1] }, "POST"),
    );
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("secret internals");
  });
});

describe("resource and facet lookup", () => {
  it("rejects Object.prototype keys as resources", async () => {
    const res = await app([]).request("/api/toString");
    expect(res.status).toBe(403);
  });
});

describe("filters", () => {
  const rc = config.resources.posts;

  it("rejects non-primitive filter values with a 400", () => {
    expect(() => buildWhereClause(rc, { title: { a: 1 } })).toThrow(
      /requires string, number, boolean or null/,
    );
    expect(() => buildWhereClause(rc, { id: [1, { a: 1 }] as never })).toThrow(
      /requires string/,
    );
  });

  it("rejects q inside logical groups instead of silently dropping it", () => {
    expect(() =>
      buildWhereClause(rc, { $or: [{ q: "x" }, { title: "y" }] }),
    ).toThrow(/only supported at the top level/);
  });

  it('treats _includeDeleted "false" as false', () => {
    const soft = {
      ...rc,
      softDelete: { field: "deleted_at", type: "timestamp" as const },
    };
    expect(
      buildWhereClause(soft, { _includeDeleted: "false" as never }).sql,
    ).toContain("deleted_at");
  });
});

describe("facets", () => {
  it("jsonEach counts distinct rows", () => {
    const rc = {
      ...config.resources.posts,
      selectableFields: ["post_id", "a", "b"],
      facets: { t: { jsonEach: ["a", "b"] } },
    };
    const q = buildFacetQuery(rc, "t", rc.facets.t);
    expect(q.sql).toContain("COUNT(DISTINCT e.__row_id)");
  });
});

describe("identifier quoting", () => {
  it("quotes reserved-word columns everywhere", async () => {
    const reserved: RestWorkerConfig = {
      corsOrigins: "*",
      requireApiKey: false,
      resources: {
        items: {
          tableName: "items",
          idField: "id",
          selectableFields: ["id", "order", "group"],
          filterableFields: ["id", "order"],
          sortableFields: ["order"],
          searchableFields: [],
        },
      },
    };
    const captured: Captured[] = [];
    const a = createRestApp(reserved, {
      adapter: () => capturingDb(captured, { id: 1, order: 2, group: 3 }),
    });
    const res = await a.request("/api/items/1", json({ order: 5 }));
    expect(res.status).toBe(200);
    expect(captured[0]?.sql).toContain('SET "order" = ?');
    const where = buildWhereClause(reserved.resources.items, { order: 1 });
    expect(where.sql).toBe('WHERE "order" = ?');
  });
});

describe("delete", () => {
  it("returns the id with the stored type", async () => {
    const captured: Captured[] = [];
    const res = await app(captured, { id: 42 }).request("/api/posts/42", {
      method: "DELETE",
    });
    expect(await res.json()).toEqual({ id: 42 });
    expect(captured[0]?.sql).toContain('RETURNING "post_id" AS id');
  });
});

describe("q search", () => {
  it("rejects q when the resource has no searchableFields", () => {
    const rc = { ...config.resources.posts, searchableFields: [] };
    expect(() => buildWhereClause(rc, { q: "x" })).toThrow(/not enabled/);
  });
});

describe("__schema", () => {
  it("only lists selectable columns", async () => {
    const db: RestWorkerDb = {
      execute: () =>
        Promise.resolve({
          rows: [
            {
              name: "post_id",
              type: "INTEGER",
              notnull: 1,
              pk: 1,
              dflt_value: null,
            },
            { name: "title", type: "TEXT", notnull: 0, pk: 0, dflt_value: 5 },
            {
              name: "password_hash",
              type: "TEXT",
              notnull: 0,
              pk: 0,
              dflt_value: null,
            },
          ],
          changes: 0,
        }),
      executeMany: () => Promise.resolve([]),
    };
    const a = createRestApp(config, { adapter: () => db });
    const body = (await (await a.request("/api/__schema")).json()) as {
      resources: {
        posts: { fields: { name: string; defaultValue: unknown }[] };
      };
    };
    const names = body.resources.posts.fields.map((f) => f.name);
    expect(names).toEqual(["post_id", "title"]);
    expect(body.resources.posts.fields[1]?.defaultValue).toBe("5");
  });
});
