import type { Context } from "hono";
import type { RestWorkerConfig } from "rest-worker-types";
import type { RestAppEnv } from "../db.js";
import { ApiError } from "../middleware/errors.js";
import { toBindValue } from "../sql/bind.js";
import { softDeleteCondition } from "../sql/builder.js";
import { chunkBulkUpdate } from "../sql/chunker.js";
import {
  validateField,
  validateResource,
  quoteIdent,
} from "../sql/validator.js";

export async function bulkUpdateRoute(
  c: Context<RestAppEnv>,
  config: RestWorkerConfig,
) {
  const resource = c.req.param("resource");
  const rc = validateResource(resource, config);
  const table = quoteIdent(rc.tableName, "table");
  const idCol = quoteIdent(rc.idField, "id field");
  const db = c.get("db");

  const body = await c.req
    .json<{ ids?: Array<string | number>; data?: Record<string, unknown> }>()
    .catch(() => null);
  if (
    !body ||
    !Array.isArray(body.ids) ||
    !body.data ||
    typeof body.data !== "object"
  ) {
    throw new ApiError(
      "VALIDATION_ERROR",
      "Body must be { ids: [], data: {} }",
    );
  }

  const ids = body.ids;
  if (ids.length === 0) return c.json({ data: [] });
  const data = body.data;

  const keys = Object.keys(data).filter((k) => k !== rc.idField && k !== "id");
  if (keys.length === 0)
    throw new ApiError("VALIDATION_ERROR", "No fields to update");

  const columns = keys.map((k) =>
    validateField(k, rc.selectableFields, "selectable"),
  );
  const assigns = columns.map((col) => `${quoteIdent(col)} = ?`).join(", ");
  const values = keys.map((k) => toBindValue(data[k]));

  const chunks = chunkBulkUpdate(ids, columns.length);
  const softCond = softDeleteCondition(rc);
  const softSql = softCond ? ` AND ${softCond}` : "";
  const statements = chunks.map((chunk) => {
    const placeholders = chunk.map(() => "?").join(",");
    const sql = `UPDATE ${table} SET ${assigns} WHERE ${idCol} IN (${placeholders})${softSql}`;
    return { sql, params: [...values, ...chunk] };
  });

  // Errors propagate to handleError so constraint violations map to 409 and
  // unexpected failures surface as a generic 500 without leaking driver text.
  const results = await db.executeMany(statements);
  const affected = results.reduce((sum, r) => sum + r.changes, 0);
  if (affected === 0) {
    throw new ApiError("NOT_FOUND", `No records found to update`, {
      resource,
      ids,
    });
  }
  return c.json({ data: ids });
}
