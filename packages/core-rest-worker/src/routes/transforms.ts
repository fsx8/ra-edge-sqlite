import type { ResourceConfig } from "rest-worker-types";

function toBoolean(value: unknown): unknown {
  if (value === 1) return true;
  if (value === 0) return false;
  return value;
}

// SQLite's CURRENT_TIMESTAMP yields "YYYY-MM-DD HH:MM:SS" (UTC, no zone).
// Date.parse would treat that as local time, so pin it to UTC explicitly.
const SQLITE_TS = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)$/;
function normalizeSqliteTimestamp(value: string): string {
  const m = SQLITE_TS.exec(value);
  return m ? `${m[1]}T${m[2]}Z` : value;
}

function toDate(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const t = Date.parse(normalizeSqliteTimestamp(value));
  if (Number.isNaN(t)) return value;
  return new Date(t).toISOString();
}

function parseJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

export function transformRecord(
  config: ResourceConfig,
  row: Record<string, unknown>,
) {
  const out: Record<string, unknown> = { ...row };
  const transforms = config.transforms;

  for (const field of transforms?.booleans ?? []) {
    if (field in out) out[field] = toBoolean(out[field]);
  }
  for (const field of transforms?.dates ?? []) {
    if (field in out) out[field] = toDate(out[field]);
  }
  for (const field of transforms?.json ?? []) {
    if (field in out) out[field] = parseJson(out[field]);
  }
  return out;
}
