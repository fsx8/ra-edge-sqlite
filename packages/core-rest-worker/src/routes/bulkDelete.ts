import type { Context } from "hono";
import type { RestWorkerConfig } from "rest-worker-types";
import type { RestAppEnv } from "../db.js";
import { ApiError } from "../middleware/errors.js";
import { softDeleteCondition } from "../sql/builder.js";
import { chunkBulkDelete } from "../sql/chunker.js";
import { quoteIdent, validateResource } from "../sql/validator.js";

export async function bulkDeleteRoute(
  c: Context<RestAppEnv>,
  config: RestWorkerConfig,
) {
  const resource = c.req.param("resource");
  const rc = validateResource(resource, config);
  const table = quoteIdent(rc.tableName, "table");
  const idCol = quoteIdent(rc.idField, "id field");
  const db = c.get("db");

  const body = await c.req
    .json<{ ids?: Array<string | number> }>()
    .catch(() => null);
  if (!body || !Array.isArray(body.ids)) {
    throw new ApiError("VALIDATION_ERROR", "Body must be { ids: [] }");
  }
  const ids = body.ids;
  if (ids.length === 0) return c.json({ data: [] });

  const chunks = chunkBulkDelete(ids);
  const softCond = softDeleteCondition(rc);
  const softSql = softCond ? ` AND ${softCond}` : "";
  const statements = chunks.map((chunk) => {
    const placeholders = chunk.map(() => "?").join(",");
    if (rc.softDelete) {
      const field = quoteIdent(rc.softDelete.field, "softDelete field");
      const valueExpr =
        rc.softDelete.type === "boolean" ? "1" : "CURRENT_TIMESTAMP";
      return {
        sql: `UPDATE ${table} SET ${field} = ${valueExpr} WHERE ${idCol} IN (${placeholders})${softSql}`,
        params: [...chunk],
      };
    }
    return {
      sql: `DELETE FROM ${table} WHERE ${idCol} IN (${placeholders})`,
      params: [...chunk],
    };
  });

  const results = await db.executeMany(statements);
  const affected = results.reduce((sum, r) => sum + r.changes, 0);
  if (affected === 0) {
    throw new ApiError("NOT_FOUND", `No records found to delete`, {
      resource,
      ids,
    });
  }
  return c.json({ data: ids });
}
