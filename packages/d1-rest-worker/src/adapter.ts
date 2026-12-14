import { ApiError } from "core-rest-worker";
import type { DbStatement, ExecResult, RestWorkerDb } from "core-rest-worker";
import type { D1Database } from "./types.js";

/** D1 rejects statements with more than 100 bound parameters. */
const D1_MAX_BOUND_PARAMS = 100;

function assertParamBudget(params: unknown[]): void {
  if (params.length > D1_MAX_BOUND_PARAMS) {
    throw new ApiError(
      "VALIDATION_ERROR",
      `D1 supports at most ${D1_MAX_BOUND_PARAMS} bound parameters per statement (got ${params.length}); reduce the number of ids/filter values or split the request`,
      { params: params.length },
    );
  }
}

export function createD1Adapter(d1: D1Database): RestWorkerDb {
  return {
    async execute(sql, params) {
      assertParamBudget(params);
      const res = await d1
        .prepare(sql)
        .bind(...params)
        .all();
      return {
        rows: res.results ?? [],
        changes: res.meta?.changes ?? 0,
      };
    },
    async executeMany(statements: DbStatement[]): Promise<ExecResult[]> {
      if (statements.length === 0) return [];
      statements.forEach((s) => assertParamBudget(s.params));
      const prepared = statements.map((s) =>
        d1.prepare(s.sql).bind(...s.params),
      );
      const results = await d1.batch(prepared);
      return results.map((r) => ({
        rows: r.results ?? [],
        changes: r.meta?.changes ?? 0,
      }));
    },
  };
}
