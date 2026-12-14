import type { Client, InValue, Row } from "@libsql/client/web";
import type {
  DbRow,
  DbStatement,
  ExecResult,
  RestWorkerDb,
} from "core-rest-worker";

function rowToObject(columns: string[], row: Row): DbRow {
  const obj: Record<string, unknown> = {};
  // Read by position: `Row` is array-like and defines `length`, so a column
  // named `length` would otherwise be shadowed by the column count.
  columns.forEach((col, i) => {
    obj[col] = row[i];
  });
  return obj;
}

export function createTursoAdapter(client: Client): RestWorkerDb {
  return {
    async execute(sql, params) {
      const res = await client.execute({ sql, args: params as InValue[] });
      return {
        rows: res.rows.map((row) => rowToObject(res.columns, row)),
        changes: res.rowsAffected,
      };
    },
    async executeMany(statements: DbStatement[]): Promise<ExecResult[]> {
      const batch = statements.map((s) => ({
        sql: s.sql,
        args: s.params as InValue[],
      }));
      const results = await client.batch(batch);
      return results.map((res) => ({
        rows: res.rows.map((row) => rowToObject(res.columns, row)),
        changes: res.rowsAffected,
      }));
    },
  };
}
