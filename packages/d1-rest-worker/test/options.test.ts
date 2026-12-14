import type { RestWorkerDb } from "core-rest-worker";
import type { RestWorkerConfig } from "rest-worker-types";
import { describe, expect, it, vi } from "vitest";
import { createD1RestApi } from "../src";
import { createApp, type D1RestApiOptions } from "../src/app";
import { makeFakeDb, okResult, type PrepareHandler } from "./helpers";

function listPrepareHandler(): PrepareHandler {
  return (sql) =>
    /COUNT/i.test(sql) ? okResult([{ total: 0 }]) : okResult([]);
}

function baseConfig(overrides?: Partial<RestWorkerConfig>): RestWorkerConfig {
  return {
    corsOrigins: "*",
    requireApiKey: false,
    resources: {
      posts: {
        tableName: "posts",
        idField: "id",
        selectableFields: ["id", "title"],
        filterableFields: ["id", "title"],
        sortableFields: ["id"],
        searchableFields: ["title"],
      },
    },
    ...overrides,
  };
}

function fakeAdapter(called: { count: number }): RestWorkerDb {
  return {
    execute: () => {
      called.count++;
      return Promise.resolve({ rows: [], changes: 0 });
    },
    executeMany: () => {
      called.count++;
      return Promise.resolve([
        { rows: [], changes: 0 },
        { rows: [{ total: 0 }], changes: 0 },
      ]);
    },
  };
}

describe("createApp / createD1RestApi — option resolution", () => {
  it("{ adapter } uses the injected adapter and ignores env", async () => {
    const called = { count: 0 };
    const opts: D1RestApiOptions = { adapter: fakeAdapter(called) };
    const app = createApp(baseConfig(), opts);
    // No env binding present at all — the adapter is env-independent.
    const res = await app.request("/api/posts");
    expect(res.status).toBe(200);
    expect(called.count).toBe(1);
  });

  it("{ dbBinding } resolves a custom-named binding from env", async () => {
    const { db } = makeFakeDb(listPrepareHandler());
    const app = createApp(baseConfig(), { dbBinding: "MY_DB" });
    const res = await app.request("/api/posts", {}, { MY_DB: db });
    expect(res.status).toBe(200);
  });

  it("default (no opts) resolves the 'DB' binding", async () => {
    const { db } = makeFakeDb(listPrepareHandler());
    const app = createApp(baseConfig());
    const res = await app.request("/api/posts", {}, { DB: db });
    expect(res.status).toBe(200);
  });

  it("returns 500 when the named binding is missing", async () => {
    const app = createApp(baseConfig(), { dbBinding: "MISSING" });
    const { db } = makeFakeDb(listPrepareHandler());
    const res = await app.request("/api/posts", {}, { DB: db });
    expect(res.status).toBe(500);
  });

  it("createD1RestApi({ adapter }) works end-to-end without a binding", async () => {
    const called = { count: 0 };
    const { fetch } = createD1RestApi(baseConfig(), {
      adapter: fakeAdapter(called),
    });
    const res = await fetch(new Request("http://localhost/api/posts"));
    expect(res.status).toBe(200);
    expect(called.count).toBe(1);
  });

  it("exports createD1Adapter for composition", async () => {
    const mod = await import("../src");
    expect(typeof mod.createD1Adapter).toBe("function");
  });
});

describe("createD1Adapter.executeMany", () => {
  it("returns [] for no statements without calling d1.batch", async () => {
    const { createD1Adapter } = await import("../src/adapter");
    const batch = vi.fn();
    const adapter = createD1Adapter({ batch } as never);
    await expect(adapter.executeMany([])).resolves.toEqual([]);
    expect(batch).not.toHaveBeenCalled();
  });
});

describe("createD1Adapter bound-parameter budget", () => {
  it("rejects statements over D1's 100 parameter limit with a 400-class error", async () => {
    const { createD1Adapter } = await import("../src/adapter");
    const prepare = vi.fn();
    const adapter = createD1Adapter({ prepare } as never);
    await expect(
      adapter.execute("SELECT 1", new Array<unknown>(101).fill(1)),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(prepare).not.toHaveBeenCalled();
  });
});
