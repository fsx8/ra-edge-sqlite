import type { Context } from "hono";
import type { RestWorkerConfig } from "rest-worker-types";
import type { RestAppEnv } from "../db.js";
import { ApiError } from "../middleware/errors.js";
import { softDeleteCondition } from "../sql/builder.js";
import { quoteIdent, validateResource } from "../sql/validator.js";

export async function deleteRoute(
  c: Context<RestAppEnv>,
  config: RestWorkerConfig,
) {
  const resource = c.req.param("resource");
  const id = c.req.param("id");
  const rc = validateResource(resource, config);
  const table = quoteIdent(rc.tableName, "table");
  const idCol = quoteIdent(rc.idField, "id field");
  const db = c.get("db");

  if (rc.softDelete) {
    const field = quoteIdent(rc.softDelete.field, "softDelete field");
    const softCond = softDeleteCondition(rc);
    const softSql = softCond ? ` AND ${softCond}` : "";
    const valueExpr =
      rc.softDelete.type === "boolean" ? "1" : "CURRENT_TIMESTAMP";
    const sql = `UPDATE ${table} SET ${field} = ${valueExpr} WHERE ${idCol} = ?${softSql} RETURNING ${idCol} AS id`;

    const res = await db.execute(sql, [id]);
    if (res.changes === 0) {
      throw new ApiError("NOT_FOUND", `Record not found`, { resource, id });
    }
    return c.json({ id: res.rows[0]?.id ?? id });
  }

  const res = await db.execute(
    `DELETE FROM ${table} WHERE ${idCol} = ? RETURNING ${idCol} AS id`,
    [id],
  );
  if (res.changes === 0) {
    throw new ApiError("NOT_FOUND", `Record not found`, { resource, id });
  }
  return c.json({ id: res.rows[0]?.id ?? id });
}
